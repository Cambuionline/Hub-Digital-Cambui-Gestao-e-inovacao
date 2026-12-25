import {NextRequest,NextResponse} from 'next/server';
import {FieldPath,FieldValue,type Transaction,type Query} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {tenantProfileApproved} from '@/lib/tenant-profile';
import {limitedBody,BodyTooLarge} from '@/lib/limited-body';
import {canAccessTenantResource,type Membership,type TenantPermission} from '@/lib/tenant-permissions';
import {validateTenantActivity,canTransitionActivity} from '@/lib/tenant-activity';

export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(x);

async function allowed(tx:Transaction,tenantId:string,uid:string,permission:TenantPermission){
 if(!await tenantProfileApproved(tx,uid))return false;
 const tenantRef=adminDb().collection('tenants').doc(tenantId);
 const [tenant,member]=await Promise.all([tx.get(tenantRef),tx.get(tenantRef.collection('members').doc(uid))]);
 if(!tenant.exists||tenant.get('status')!=='active'||!member.exists)return false;
 const membership=member.data() as Membership|undefined;
 return canAccessTenantResource({actorUid:uid,tenantId,permission,membership});
}
async function body(req:NextRequest):Promise<Record<string,unknown>|null>{
 if(Number(req.headers.get('content-length')??0)>4096)return null;
 const raw=new TextDecoder().decode(await limitedBody(req,4096));
 try{const value:unknown=JSON.parse(raw);return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;}catch{return null;}
}
export async function GET(req:NextRequest){
 try{
  const actor=await requireMember(req),tenantId=req.nextUrl.searchParams.get('tenantId'),cursor=req.nextUrl.searchParams.get('cursor');
  if(!actor)return reply({error:'Autenticação necessária'},401);
  if(!validId(tenantId)||(cursor!==null&&!validId(cursor)))return reply({error:'Parâmetros inválidos'},400);
  const db=adminDb(),tenantRef=db.collection('tenants').doc(tenantId);
  const access=await db.runTransaction(async tx=>({read:await allowed(tx,tenantId,actor.uid,'activities.read'),manage:await allowed(tx,tenantId,actor.uid,'activities.manage')}));
  if(!access.read)return reply({error:'Acesso negado'},403);
  let base:Query=tenantRef.collection('activities');
  if(!access.manage)base=base.where('status','==','published');
  let query=base.orderBy(FieldPath.documentId()).limit(51);
  if(cursor){const after=await tenantRef.collection('activities').doc(cursor).get();if(!after.exists||after.get('tenantId')!==tenantId||(!access.manage&&after.get('status')!=='published'))return reply({error:'Cursor inválido'},400);query=query.startAfter(after);}
  const snap=await query.get(),page=snap.docs.slice(0,50);
  const items=page.filter(d=>d.get('tenantId')===tenantId&&(access.manage||d.get('status')==='published')).map(d=>({
   id:d.id,kind:d.get('kind'),title:d.get('title'),description:d.get('description'),status:d.get('status'),
   startDate:d.get('startDate')??null,endDate:d.get('endDate')??null,deadline:d.get('deadline')??null,
   capacity:d.get('capacity')??null,registeredCount:d.get('registeredCount')??0,waitlistCount:d.get('waitlistCount')??0
  }));
  return reply({items,nextCursor:snap.size>50?page[page.length-1].id:null});
 }catch{return reply({error:'Consulta indisponível'},503);}
}
export async function POST(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  const p=await body(req);if(!p||!validId(p.tenantId))return reply({error:'Dados inválidos'},400);
  const tenantId=p.tenantId,validation=validateTenantActivity(p);
  if(!validation.fields)return reply({error:validation.error??'Dados inválidos'},400);
  const db=adminDb(),tenant=db.collection('tenants').doc(tenantId),ref=tenant.collection('activities').doc();
  const created=await db.runTransaction(async tx=>{
   if(!await allowed(tx,tenantId,actor.uid,'activities.manage'))return false;
   tx.create(ref,{...validation.fields,tenantId,status:'draft',registeredCount:0,waitlistCount:0,nextWaitlistSequence:0,createdBy:actor.uid,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
   tx.create(tenant.collection('auditLogs').doc(),{actorUid:actor.uid,action:'activity.created',resourceId:ref.id,createdAt:FieldValue.serverTimestamp()});
   return true;
  });
  return created?reply({ok:true,id:ref.id,status:'draft'},201):reply({error:'Acesso negado'},403);
 }catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);return reply({error:'Não foi possível criar a atividade'},503);}
}
export async function PATCH(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  const p=await body(req);if(!p||!validId(p.tenantId)||!validId(p.id)||!['edit','publish','cancel'].includes(String(p.action))||typeof p.action!=='string')
   return reply({error:'Dados inválidos'},400);
  const tenantId=p.tenantId,id=p.id,action=p.action;
  const validation=action==='edit'?validateTenantActivity(p):null;
  if(action==='edit'&&!validation?.fields)return reply({error:validation?.error??'Dados inválidos'},400);
  const db=adminDb(),tenant=db.collection('tenants').doc(tenantId),ref=tenant.collection('activities').doc(id);
  const result=await db.runTransaction(async tx=>{
   if(!await allowed(tx,tenantId,actor.uid,'activities.manage'))return 'DENIED';
   const doc=await tx.get(ref);if(!doc.exists||doc.get('tenantId')!==tenantId)return 'MISSING';
   const current=doc.get('status'),next=action==='publish'?'published':'cancelled';
   if(action==='edit'?current!=='draft':!canTransitionActivity(current,next))return 'CONFLICT';
   if(action==='cancel'&&current==='published'){
    const future=await tx.get(ref.collection('sessions').where('endMs','>',Date.now()).limit(101));
    if(future.size>100||future.docs.some(s=>s.get('status')==='scheduled'))return 'SESSIONS';
   }
   tx.update(ref,{...(action==='edit'?validation!.fields:{status:next}),updatedBy:actor.uid,updatedAt:FieldValue.serverTimestamp()});
   tx.create(tenant.collection('auditLogs').doc(),{actorUid:actor.uid,action:'activity.'+action,resourceId:id,createdAt:FieldValue.serverTimestamp()});
   return 'OK';
  });
  if(result==='DENIED')return reply({error:'Acesso negado'},403);
  if(result==='MISSING')return reply({error:'Atividade não encontrada'},404);
  if(result==='SESSIONS')return reply({error:'Cancele as reservas futuras ou aguarde o término da sessão em andamento'},409);
  if(result==='CONFLICT')return reply({error:'Transição de estado não permitida'},409);
  return reply({ok:true});
 }catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);return reply({error:'Não foi possível atualizar a atividade'},503);}
}
