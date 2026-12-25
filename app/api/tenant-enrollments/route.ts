import {NextRequest,NextResponse} from 'next/server';
import {FieldValue,type Transaction} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {tenantProfileApproved} from '@/lib/tenant-profile';
import {limitedBody,BodyTooLarge} from '@/lib/limited-body';
import {canAccessTenantResource,type Membership} from '@/lib/tenant-permissions';
import {businessDate} from '@/lib/business-date';
import {enrollmentCounts,planEnrollment,planCancellation} from '@/lib/tenant-enrollment';
import {accountProfileUsable} from '@/lib/account-access';

export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const valid=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
async function allowed(tx:Transaction,tenantId:string,uid:string){
 if(!await tenantProfileApproved(tx,uid))return false;
 const tenant=adminDb().collection('tenants').doc(tenantId);
 const [t,m]=await Promise.all([tx.get(tenant),tx.get(tenant.collection('members').doc(uid))]);
 return t.exists&&t.get('status')==='active'&&m.exists&&canAccessTenantResource({actorUid:uid,tenantId,permission:'activities.read',membership:m.data() as Membership});
}
export async function GET(req:NextRequest){
 try{
  const actor=await requireMember(req),tenantId=req.nextUrl.searchParams.get('tenantId');
  if(!actor)return reply({error:'Autenticação necessária'},401);
  const ids=(req.nextUrl.searchParams.get('ids')??'').split(',');
  if(!valid(tenantId)||ids.length>50||!ids.every(valid))return reply({error:'Parâmetros inválidos'},400);
  const db=adminDb(),tenant=db.collection('tenants').doc(tenantId);
  const result=await db.runTransaction(async tx=>{
   if(!await allowed(tx,tenantId,actor.uid))return null;
   const docs=await tx.getAll(...ids.map(id=>tenant.collection('activities').doc(id).collection('tenantActivityEnrollments').doc(actor.uid)));
   return docs.flatMap((d,i)=>d.exists&&d.get('uid')===actor.uid&&d.get('tenantId')===tenantId?[{activityId:ids[i],status:d.get('status')}]:[]);
  });
  return result?reply({items:result}):reply({error:'Acesso negado'},403);
 }catch{return reply({error:'Consulta indisponível'},503);}
}
async function change(req:NextRequest,cancel:boolean){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  if(Number(req.headers.get('content-length')??0)>1024)return reply({error:'Dados excedem limite'},413);
  let raw:string;try{raw=new TextDecoder().decode(await limitedBody(req,1024));}
  catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);throw e;}
  let p:unknown;try{p=JSON.parse(raw);}catch{return reply({error:'JSON inválido'},400);}
  if(!p||typeof p!=='object'||Array.isArray(p))return reply({error:'Dados inválidos'},400);
  const {tenantId,activityId}=p as Record<string,unknown>;
  if(!valid(tenantId)||!valid(activityId))return reply({error:'Dados inválidos'},400);
  const db=adminDb(),tenant=db.collection('tenants').doc(tenantId),activity=tenant.collection('activities').doc(activityId);
  const enrollments=activity.collection('tenantActivityEnrollments'),ref=enrollments.doc(actor.uid);
  const result=await db.runTransaction(async tx=>{
   if(!await allowed(tx,tenantId,actor.uid))return {code:'DENIED'};
   const [a,e]=await Promise.all([tx.get(activity),tx.get(ref)]);
   if(!a.exists||a.get('tenantId')!==tenantId||a.get('kind')==='opportunity')return {code:'MISSING'};
   if(e.exists&&(e.get('uid')!==actor.uid||e.get('tenantId')!==tenantId||e.get('activityId')!==activityId))return {code:'CONFLICT'};
   const counts=enrollmentCounts(a.data()!);if(!counts)return {code:'CONFLICT'};
   const end=a.get('endDate'),open=a.get('status')==='published'&&typeof end==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(end)&&end>=businessDate();
   const audit=(action:string,uid:string)=>tx.create(tenant.collection('auditLogs').doc(),{actorUid:actor.uid,action,targetUid:uid,resourceId:activityId,createdAt:FieldValue.serverTimestamp()});
   const updateCounts=(c:NonNullable<ReturnType<typeof enrollmentCounts>>)=>tx.update(activity,{registeredCount:c.registeredCount,waitlistCount:c.waitlistCount,nextWaitlistSequence:c.nextWaitlistSequence,updatedAt:FieldValue.serverTimestamp()});
   if(!cancel){
    if(!open)return {code:'CLOSED'};
    const plan=planEnrollment(counts,e.exists?e.get('status'):undefined);if(!plan)return {code:'CONFLICT'};
    tx.set(ref,{uid:actor.uid,tenantId,activityId,status:plan.status,sequence:plan.sequence,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
    updateCounts(plan.counts);audit('enrollment.'+plan.status,actor.uid);return {code:'OK',status:plan.status};
   }
   if(!e.exists||!['registered','waitlisted'].includes(e.get('status')))return {code:'CONFLICT'};
   const shouldPromote=e.get('status')==='registered'&&counts.waitlistCount>0&&open;
   let promoted:FirebaseFirestore.QueryDocumentSnapshot|undefined;
   const expired:FirebaseFirestore.QueryDocumentSnapshot[]=[];
   if(shouldPromote){
    const waiting=await tx.get(enrollments.where('status','==','waitlisted').orderBy('sequence','asc').limit(51));
    if(!waiting.size)return {code:'CONFLICT'};
    const candidates=waiting.docs.slice(0,50);
    if(candidates.some(d=>!valid(d.id)||d.get('tenantId')!==tenantId||d.get('activityId')!==activityId||d.get('uid')!==d.id||d.id===actor.uid))return {code:'CONFLICT'};
    const [members,profiles]=await Promise.all([
     tx.getAll(...candidates.map(d=>tenant.collection('members').doc(d.id))),
     tx.getAll(...candidates.map(d=>db.collection('users').doc(d.id)))
    ]);
    for(let i=0;i<candidates.length;i++){
     const m=members[i],d=candidates[i];
     if(m.exists&&accountProfileUsable(profiles[i].data())&&canAccessTenantResource({actorUid:d.id,tenantId,permission:'activities.read',membership:m.data() as Membership})){promoted=d;break;}
     expired.push(d);
    }
    if(!promoted&&waiting.size>50)return {code:'CONFLICT'};
   }
   if(expired.length+(promoted?1:0)>counts.waitlistCount)return {code:'CONFLICT'};
   const adjusted={...counts,waitlistCount:counts.waitlistCount-expired.length};
   const next=planCancellation(adjusted,e.get('status'),!!promoted);if(!next)return {code:'CONFLICT'};
   tx.update(ref,{status:'cancelled',updatedAt:FieldValue.serverTimestamp()});
   for(const d of expired){tx.update(d.ref,{status:'cancelled',updatedAt:FieldValue.serverTimestamp()});audit('enrollment.expired_membership',d.id);}
   if(promoted){tx.update(promoted.ref,{status:'registered',sequence:null,updatedAt:FieldValue.serverTimestamp()});audit('enrollment.promoted',promoted.id);}
   updateCounts(next);audit('enrollment.cancelled',actor.uid);return {code:'OK',status:'cancelled'};
  });
  if(result.code==='DENIED')return reply({error:'Acesso negado'},403);
  if(result.code==='MISSING')return reply({error:'Atividade indisponível'},404);
  if(result.code==='CLOSED')return reply({error:'Inscrições encerradas'},409);
  if(result.code!=='OK')return reply({error:'Inscrição existente ou estado inconsistente'},409);
  return reply({ok:true,status:result.status},cancel?200:201);
 }catch{return reply({error:'Não foi possível processar a inscrição'},503);}
}
export async function POST(req:NextRequest){return change(req,false);}
export async function DELETE(req:NextRequest){return change(req,true);}
