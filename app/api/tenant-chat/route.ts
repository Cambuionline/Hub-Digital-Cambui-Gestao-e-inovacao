import {NextRequest,NextResponse} from 'next/server';
import {FieldPath,FieldValue,type Transaction} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {tenantProfileApproved} from '@/lib/tenant-profile';
import {limitedBody,BodyTooLarge} from '@/lib/limited-body';
import {canAccessTenantResource,type Membership} from '@/lib/tenant-permissions';
import {businessDate} from '@/lib/business-date';
import {chatAllowed,validateChatMessage} from '@/lib/tenant-chat';

export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const valid=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
async function access(tx:Transaction,tenantId:string,activityId:string,uid:string,write:boolean){
 if(!await tenantProfileApproved(tx,uid))return false;
 const tenant=adminDb().collection('tenants').doc(tenantId),activity=tenant.collection('activities').doc(activityId);
 const [t,m,a,e]=await Promise.all([tx.get(tenant),tx.get(tenant.collection('members').doc(uid)),tx.get(activity),tx.get(activity.collection('tenantActivityEnrollments').doc(uid))]);
 if(!t.exists||t.get('status')!=='active'||!m.exists||!a.exists||a.get('tenantId')!==tenantId||a.get('kind')==='opportunity')return false;
 const membership=m.data() as Membership;
 const activeMember=canAccessTenantResource({actorUid:uid,tenantId,permission:'activities.read',membership});
 const manage=canAccessTenantResource({actorUid:uid,tenantId,permission:'activities.manage',membership});
 const registered=e.exists&&e.get('uid')===uid&&e.get('tenantId')===tenantId&&e.get('activityId')===activityId&&e.get('status')==='registered';
 return chatAllowed({activeMember,manage,registered,activityStatus:a.get('status'),endDate:a.get('endDate'),today:businessDate(),write});
}
export async function GET(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  const tenantId=req.nextUrl.searchParams.get('tenantId'),activityId=req.nextUrl.searchParams.get('activityId'),cursor=req.nextUrl.searchParams.get('cursor');
  if(!valid(tenantId)||!valid(activityId)||(cursor!==null&&!valid(cursor)))return reply({error:'Parâmetros inválidos'},400);
  const messages=adminDb().collection('tenants').doc(tenantId).collection('activities').doc(activityId).collection('tenantMessages');
  const result=await adminDb().runTransaction(async tx=>{
   if(!await access(tx,tenantId,activityId,actor.uid,false))return null;
   let query=messages.orderBy('createdAt','desc').orderBy(FieldPath.documentId(),'desc').limit(51);
   if(cursor){const doc=await tx.get(messages.doc(cursor));if(!doc.exists||!doc.get('createdAt'))return null;query=query.startAfter(doc);}
   const snap=await tx.get(query),page=snap.docs.slice(0,50);
   return {items:page.map(d=>({id:d.id,uid:d.get('uid'),text:d.get('text'),createdAt:d.get('createdAt')?.toDate().toISOString()})),nextCursor:snap.size>50?page[page.length-1].id:null};
  },{readOnly:true});
  return result?reply(result):reply({error:'Acesso negado ou cursor inválido'},403);
 }catch{return reply({error:'Consulta indisponível'},503);}
}
export async function POST(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  if(Number(req.headers.get('content-length')??0)>4096)return reply({error:'Mensagem excede limite'},413);
  let raw:string;try{raw=new TextDecoder().decode(await limitedBody(req,4096));}
  catch(e){if(e instanceof BodyTooLarge)return reply({error:'Mensagem excede limite'},413);throw e;}
  let data:unknown;try{data=JSON.parse(raw);}catch{return reply({error:'JSON inválido'},400);}
  if(!data||typeof data!=='object'||Array.isArray(data))return reply({error:'Dados inválidos'},400);
  const {tenantId,activityId,text}=data as Record<string,unknown>,message=validateChatMessage(text);
  if(!valid(tenantId)||!valid(activityId)||!message)return reply({error:'Dados inválidos'},400);
  const activity=adminDb().collection('tenants').doc(tenantId).collection('activities').doc(activityId);
  const ref=activity.collection('tenantMessages').doc(),rate=activity.collection('messageRateLimits').doc(actor.uid);
  const result=await adminDb().runTransaction(async tx=>{
   if(!await access(tx,tenantId,activityId,actor.uid,true))return 'DENIED';
   const previous=await tx.get(rate),last=previous.get('lastSentAt') as {toMillis?:()=>number}|undefined;
   if(last?.toMillis&&Date.now()-last.toMillis()<2000)return 'RATE';
   tx.create(ref,{uid:actor.uid,text:message,createdAt:FieldValue.serverTimestamp()});
   tx.set(rate,{lastSentAt:FieldValue.serverTimestamp()});
   tx.create(activity.parent.parent!.collection('auditLogs').doc(),{actorUid:actor.uid,action:'activity.message_sent',resourceId:activityId,createdAt:FieldValue.serverTimestamp()});
   return 'OK';
  });
  if(result==='DENIED')return reply({error:'Acesso negado'},403);
  if(result==='RATE')return reply({error:'Aguarde antes de enviar outra mensagem'},429);
  return reply({ok:true,id:ref.id},201);
 }catch{return reply({error:'Falha ao enviar mensagem'},503);}
}
