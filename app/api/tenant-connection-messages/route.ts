import {NextRequest,NextResponse} from 'next/server';
import {FieldPath,FieldValue,type Transaction} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {limitedBody,BodyTooLarge} from '@/lib/limited-body';
import {connectionSide} from '@/lib/tenant-connection';
import {validTenantId,validConnectionId,connectionAccess,activeConnectionPair} from '@/lib/tenant-connection-server';
import {validateChatMessage} from '@/lib/tenant-chat';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function allowed(tx:Transaction,tenantId:string,id:string,uid:string,write:boolean){
 if(!await connectionAccess(tx,tenantId,uid,'connections.read')||(write&&!await connectionAccess(tx,tenantId,uid,'connections.message')))return false;
 const d=await tx.get(adminDb().collection('tenantConnections').doc(id));if(!d.exists)return false;
 const data=d.data()!;return data.status==='accepted'&&!!connectionSide(data,tenantId)&&validTenantId(data.sourceTenantId)&&validTenantId(data.targetTenantId)&&await activeConnectionPair(tx,data.sourceTenantId,data.targetTenantId);
}
export async function GET(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  const tenantId=req.nextUrl.searchParams.get('tenantId'),id=req.nextUrl.searchParams.get('id'),cursor=req.nextUrl.searchParams.get('cursor');
  if(!validTenantId(tenantId)||!validConnectionId(id)||(cursor!==null&&!/^[A-Za-z0-9_-]{1,150}$/.test(cursor)))return reply({error:'Parâmetros inválidos'},400);
  const messages=adminDb().collection('tenantConnections').doc(id).collection('messages');
  const result=await adminDb().runTransaction(async tx=>{
   if(!await allowed(tx,tenantId,id,actor.uid,false))return null;
   let query=messages.orderBy('createdAt','desc').orderBy(FieldPath.documentId(),'desc').limit(51);
   if(cursor){const d=await tx.get(messages.doc(cursor));if(!d.exists||!d.get('createdAt'))return null;query=query.startAfter(d);}
   const snap=await tx.get(query),page=snap.docs.slice(0,50);
   return {items:page.map(d=>({id:d.id,fromTenantId:d.get('fromTenantId'),text:d.get('text'),createdAt:d.get('createdAt')?.toDate().toISOString()})),nextCursor:snap.size>50?page[page.length-1].id:null};
  },{readOnly:true});
  return result?reply(result):reply({error:'Conversa não autorizada'},403);
 }catch{return reply({error:'Consulta indisponível'},503);}
}
export async function POST(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  if(Number(req.headers.get('content-length')??0)>4096)return reply({error:'Dados excedem limite'},413);
  let raw:string;try{raw=new TextDecoder().decode(await limitedBody(req,4096));}
  catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);throw e;}
  let p:unknown;try{p=JSON.parse(raw);}catch{return reply({error:'JSON inválido'},400);}
  if(!p||typeof p!=='object'||Array.isArray(p))return reply({error:'Dados inválidos'},400);
  const {tenantId,id,text}=p as Record<string,unknown>,message=validateChatMessage(text);
  if(!validTenantId(tenantId)||!validConnectionId(id)||!message)return reply({error:'Dados inválidos'},400);
  const db=adminDb(),connection=db.collection('tenantConnections').doc(id),ref=connection.collection('messages').doc(),rate=connection.collection('rateLimits').doc(actor.uid);
  const result=await db.runTransaction(async tx=>{
   if(!await allowed(tx,tenantId,id,actor.uid,true))return 'DENIED';
   const previous=await tx.get(rate),last=previous.get('lastSentAt') as {toMillis?:()=>number}|undefined;
   if(last?.toMillis&&Date.now()-last.toMillis()<2000)return 'RATE';
   tx.create(ref,{fromTenantId:tenantId,text:message,createdAt:FieldValue.serverTimestamp()});
   tx.set(rate,{lastSentAt:FieldValue.serverTimestamp()});
   tx.create(db.collection('tenants').doc(tenantId).collection('auditLogs').doc(),{actorUid:actor.uid,action:'connection.message_sent',resourceId:id,createdAt:FieldValue.serverTimestamp()});
   return 'OK';
  });
  if(result==='DENIED')return reply({error:'Conversa não autorizada'},403);
  if(result==='RATE')return reply({error:'Aguarde antes de enviar outra mensagem'},429);
  return reply({ok:true,id:ref.id},201);
 }catch{return reply({error:'Falha ao enviar mensagem'},503);}
}
