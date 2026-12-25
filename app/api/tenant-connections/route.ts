import {NextRequest,NextResponse} from 'next/server';
import {FieldPath,FieldValue} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {limitedBody,BodyTooLarge} from '@/lib/limited-body';
import {connectionSide,connectionTransition} from '@/lib/tenant-connection';
import {validTenantId,validConnectionId,connectionId,connectionAccess,activeConnectionPair} from '@/lib/tenant-connection-server';
import {businessDate} from '@/lib/business-date';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function body(req:NextRequest){const raw=new TextDecoder().decode(await limitedBody(req,1024));try{const p:unknown=JSON.parse(raw);return p&&typeof p==='object'&&!Array.isArray(p)?p as Record<string,unknown>:null;}catch{return null;}}
export async function GET(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  const tenantId=req.nextUrl.searchParams.get('tenantId'),cursor=req.nextUrl.searchParams.get('cursor');
  if(!validTenantId(tenantId)||(cursor!==null&&!validConnectionId(cursor)))return reply({error:'Parâmetros inválidos'},400);
  const collection=adminDb().collection('tenantConnections');
  const result=await adminDb().runTransaction(async tx=>{
   if(!await connectionAccess(tx,tenantId,actor.uid,'connections.read'))return null;
   let query=collection.where('tenantIds','array-contains',tenantId).orderBy(FieldPath.documentId()).limit(51);
   if(cursor){const d=await tx.get(collection.doc(cursor));if(!d.exists||!connectionSide(d.data()!,tenantId))return null;query=query.startAfter(d);}
   const snap=await tx.get(query),page=snap.docs.slice(0,50);
   return {items:page.flatMap(d=>{const data=d.data(),side=connectionSide(data,tenantId);if(!side)return [];return [{id:d.id,side,status:data.status,otherTenantId:side==='source'?data.targetTenantId:data.sourceTenantId,otherName:side==='source'?data.targetName:data.sourceName}];}),nextCursor:snap.size>50?page[page.length-1].id:null};
  },{readOnly:true});
  return result?reply(result):reply({error:'Acesso negado ou cursor inválido'},403);
 }catch{return reply({error:'Consulta indisponível'},503);}
}
export async function POST(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  const p=await body(req),source=p?.tenantId,target=p?.targetTenantId;
  if(!validTenantId(source)||!validTenantId(target)||source===target)return reply({error:'Organizações inválidas'},400);
  const db=adminDb(),ref=db.collection('tenantConnections').doc(connectionId(source,target));
  const result=await db.runTransaction(async tx=>{
   if(!await connectionAccess(tx,source,actor.uid,'connections.manage')||!await activeConnectionPair(tx,source,target))return 'DENIED';
   const limit=db.collection('tenants').doc(source).collection('connectionRateLimits').doc(businessDate());
   const [existing,rate,sourceOrg,targetOrg]=await Promise.all([tx.get(ref),tx.get(limit),tx.get(db.collection('organizations').doc(source)),tx.get(db.collection('organizations').doc(target))]);
   if(existing.exists)return 'EXISTS';
   const count=rate.exists?rate.get('count'):0;if(!Number.isSafeInteger(count)||count<0||count>=20)return 'LIMIT';
   tx.create(ref,{sourceTenantId:source,targetTenantId:target,tenantIds:[source,target],sourceName:String(sourceOrg.get('name')??'').slice(0,160),targetName:String(targetOrg.get('name')??'').slice(0,160),status:'pending',createdAt:FieldValue.serverTimestamp()});
   tx.set(limit,{count:count+1});
   tx.create(db.collection('tenants').doc(source).collection('auditLogs').doc(),{actorUid:actor.uid,action:'connection.requested',resourceId:ref.id,createdAt:FieldValue.serverTimestamp()});
   return 'OK';
  });
  if(result==='DENIED')return reply({error:'Acesso negado ou organização indisponível'},403);
  if(result==='LIMIT')return reply({error:'Limite diário de solicitações atingido'},429);
  if(result==='EXISTS')return reply({error:'Já existe uma conexão registrada para estas organizações'},409);
  return reply({ok:true,id:ref.id,status:'pending'},201);
 }catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);return reply({error:'Falha ao solicitar conexão'},503);}
}
export async function PATCH(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  const p=await body(req),tenantId=p?.tenantId,id=p?.id,decision=p?.decision;
  if(!validTenantId(tenantId)||!validConnectionId(id))return reply({error:'Dados inválidos'},400);
  const db=adminDb(),ref=db.collection('tenantConnections').doc(id);
  const result=await db.runTransaction(async tx=>{
   if(!await connectionAccess(tx,tenantId,actor.uid,'connections.manage'))return 'DENIED';
   const d=await tx.get(ref);if(!d.exists)return 'DENIED';const data=d.data()!,side=connectionSide(data,tenantId);
   if(!side||!validTenantId(data.sourceTenantId)||!validTenantId(data.targetTenantId)||!await activeConnectionPair(tx,data.sourceTenantId,data.targetTenantId))return 'DENIED';
   const next=connectionTransition(data.status,side,decision);if(!next)return 'CONFLICT';
   tx.update(ref,{status:next,updatedAt:FieldValue.serverTimestamp()});
   tx.create(db.collection('tenants').doc(tenantId).collection('auditLogs').doc(),{actorUid:actor.uid,action:'connection.'+next,resourceId:id,createdAt:FieldValue.serverTimestamp()});
   return 'OK';
  });
  if(result==='DENIED')return reply({error:'Acesso negado'},403);
  if(result==='CONFLICT')return reply({error:'Transição não permitida'},409);
  return reply({ok:true});
 }catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);return reply({error:'Falha ao atualizar conexão'},503);}
}
