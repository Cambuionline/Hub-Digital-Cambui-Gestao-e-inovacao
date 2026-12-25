import {NextRequest,NextResponse} from 'next/server';
import {FieldPath,FieldValue,type Transaction} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {tenantProfileApproved} from '@/lib/tenant-profile';
import {limitedBody,BodyTooLarge} from '@/lib/limited-body';
import {canAccessTenantResource,type Membership,type TenantPermission} from '@/lib/tenant-permissions';
import {scheduleWindow,overlaps,validRoomSlots} from '@/lib/tenant-room-scheduling';

export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const valid=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
async function access(tx:Transaction,tenantId:string,activityId:string,uid:string,permission:TenantPermission){
 if(!await tenantProfileApproved(tx,uid))return null;
 const tenant=adminDb().collection('tenants').doc(tenantId),activity=tenant.collection('activities').doc(activityId);
 const [t,m,a,e]=await Promise.all([tx.get(tenant),tx.get(tenant.collection('members').doc(uid)),tx.get(activity),tx.get(activity.collection('tenantActivityEnrollments').doc(uid))]);
 if(!t.exists||t.get('status')!=='active'||!m.exists||!a.exists||a.get('tenantId')!==tenantId||a.get('kind')==='opportunity')return null;
 const membership=m.data() as Membership;
 const permitted=canAccessTenantResource({actorUid:uid,tenantId,permission,membership});
 const manage=canAccessTenantResource({actorUid:uid,tenantId,permission:'sessions.manage',membership});
 const registered=e.exists&&e.get('uid')===uid&&e.get('tenantId')===tenantId&&e.get('activityId')===activityId&&e.get('status')==='registered';
 if(!permitted||(!manage&&!registered))return null;
 return a;
}
export async function GET(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  const tenantId=req.nextUrl.searchParams.get('tenantId'),activityId=req.nextUrl.searchParams.get('activityId'),cursor=req.nextUrl.searchParams.get('cursor');
  if(!valid(tenantId)||!valid(activityId)||(cursor!==null&&!valid(cursor)))return reply({error:'Parâmetros inválidos'},400);
  const sessions=adminDb().collection('tenants').doc(tenantId).collection('activities').doc(activityId).collection('sessions');
  const result=await adminDb().runTransaction(async tx=>{
   if(!await access(tx,tenantId,activityId,actor.uid,'sessions.read'))return null;
   let query=sessions.orderBy('startMs','desc').orderBy(FieldPath.documentId(),'desc').limit(51);
   if(cursor){const doc=await tx.get(sessions.doc(cursor));if(!doc.exists)return null;query=query.startAfter(doc);}
   const snap=await tx.get(query),page=snap.docs.slice(0,50);
   return {items:page.map(d=>({id:d.id,room:d.get('room'),startMs:d.get('startMs'),endMs:d.get('endMs'),status:d.get('status')})),nextCursor:snap.size>50?page[page.length-1].id:null};
  },{readOnly:true});
  return result?reply(result):reply({error:'Acesso negado'},403);
 }catch{return reply({error:'Consulta indisponível'},503);}
}
async function change(req:NextRequest,cancel:boolean){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  if(Number(req.headers.get('content-length')??0)>2048)return reply({error:'Dados excedem limite'},413);
  let raw:string;try{raw=new TextDecoder().decode(await limitedBody(req,2048));}
  catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);throw e;}
  let p:unknown;try{p=JSON.parse(raw);}catch{return reply({error:'JSON inválido'},400);}
  if(!p||typeof p!=='object'||Array.isArray(p))return reply({error:'Dados inválidos'},400);
  const {tenantId,activityId,sessionId,room,start,end}=p as Record<string,unknown>;
  if(!valid(tenantId)||!valid(activityId)||(cancel?!valid(sessionId):typeof room!=='string'||!['sala-1','sala-2','sala-3','sala-4'].includes(room)))return reply({error:'Dados inválidos'},400);
  const db=adminDb(),tenant=db.collection('tenants').doc(tenantId),activity=tenant.collection('activities').doc(activityId);
  const sessions=activity.collection('sessions'),ref=cancel?sessions.doc(String(sessionId)):sessions.doc();
  const result=await db.runTransaction(async tx=>{
   const a=await access(tx,tenantId,activityId,actor.uid,'sessions.manage');if(!a)return 'DENIED';
   let slot:{sessionId:string;activityId:string;startMs:number;endMs:number},lockId:string;
   if(cancel){
    const s=await tx.get(ref);if(!s.exists||s.get('status')!=='scheduled'||s.get('activityId')!==activityId||s.get('tenantId')!==tenantId||s.get('startMs')<=Date.now())return 'CONFLICT';
    const r=s.get('room'),day=s.get('day');if(!['sala-1','sala-2','sala-3','sala-4'].includes(r)||typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return 'CONFLICT';
    lockId=r+'_'+day;slot={sessionId:ref.id,activityId,startMs:s.get('startMs'),endMs:s.get('endMs')};
   }else{
    if(a.get('status')!=='published')return 'CONFLICT';
    const window=scheduleWindow(start,end,Date.now(),a.get('startDate'),a.get('endDate'));if(!window)return 'WINDOW';
    lockId=String(room)+'_'+window.day;slot={sessionId:ref.id,activityId,startMs:window.startMs,endMs:window.endMs};
   }
   const lock=tenant.collection('roomDays').doc(lockId),doc=await tx.get(lock),slots=doc.exists?doc.get('slots'):[];
   if(!validRoomSlots(slots))return 'CONFLICT';
   if(cancel){
    if(!slots.some(s=>s.sessionId===ref.id&&s.activityId===activityId&&s.startMs===slot.startMs&&s.endMs===slot.endMs))return 'CONFLICT';
    tx.update(ref,{status:'cancelled',updatedAt:FieldValue.serverTimestamp()});
    tx.set(lock,{slots:slots.filter(s=>s.sessionId!==ref.id||s.activityId!==activityId)});
   }else{
    if(slots.length>=100||slots.some(s=>overlaps(s,slot)))return 'BUSY';
    const day=lockId.slice(7);
    tx.create(ref,{tenantId,activityId,room,day,startMs:slot.startMs,endMs:slot.endMs,status:'scheduled',createdBy:actor.uid,createdAt:FieldValue.serverTimestamp()});
    tx.set(lock,{slots:[...slots,slot]});
   }
   tx.create(tenant.collection('auditLogs').doc(),{actorUid:actor.uid,action:cancel?'session.cancelled':'session.scheduled',resourceId:ref.id,createdAt:FieldValue.serverTimestamp()});
   return 'OK';
  });
  if(result==='DENIED')return reply({error:'Acesso negado'},403);
  if(result==='WINDOW')return reply({error:'Horário inválido ou fora do período da atividade'},400);
  if(result!=='OK')return reply({error:result==='BUSY'?'Sala indisponível nesse horário':'Reserva inconsistente ou indisponível'},409);
  return reply({ok:true,id:ref.id},cancel?200:201);
 }catch{return reply({error:'Não foi possível processar a reserva'},503);}
}
export async function POST(req:NextRequest){return change(req,false);}
export async function DELETE(req:NextRequest){return change(req,true);}
