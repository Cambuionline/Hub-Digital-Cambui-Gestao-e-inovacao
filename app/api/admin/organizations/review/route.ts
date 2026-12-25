import {NextRequest,NextResponse} from 'next/server';
import {FieldValue} from 'firebase-admin/firestore';
import {adminAuth} from '@/lib/firebase-admin';
import {adminDb} from '@/lib/firestore-admin';
import {requireRecentSuperadmin} from '@/lib/admin-guard';
import {planTenantProvisioning} from '@/lib/tenant-provisioning';
import {holdTenantForReview} from '@/lib/tenant-review-state';
export const runtime='nodejs';
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:NextRequest){
 try{
  const admin=await requireRecentSuperadmin(req);if(!admin)return reply({error:'Acesso negado. Entre novamente para confirmar sua identidade.'},403);
  const raw=await req.text();if(raw.length>1024)return reply({error:'Dados excedem limite'},413);
  let data:unknown;try{data=JSON.parse(raw)}catch{return reply({error:'JSON inválido'},400)}
  if(!data||typeof data!=='object'||Array.isArray(data))return reply({error:'Dados inválidos'},400);
  const {id,decision}=data as Record<string,unknown>;
  if(typeof id!=='string'||!/^[a-zA-Z0-9]{15,32}$/.test(id)||typeof decision!=='string'||!['approved','rejected'].includes(decision))return reply({error:'Dados inválidos'},400);
  const db=adminDb(),orgRef=db.collection('organizations').doc(id),tenantRef=db.collection('tenants').doc(id);
  const initial=await orgRef.get();if(!initial.exists)return reply({error:'Organização não encontrada'},404);
  if(initial.get('status')!=='pending_review')return reply({error:'Solicitação já analisada'},409);
  const ownerUid=initial.get('ownerUid') as unknown;
  let ownerVerified=false;
  if(decision==='approved'){
   if(typeof ownerUid!=='string'||!/^[A-Za-z0-9_-]{1,150}$/.test(ownerUid))return reply({error:'Proprietário inválido'},409);
   try{const owner=await adminAuth().getUser(ownerUid);ownerVerified=!owner.disabled&&owner.emailVerified;}catch(e){
    if(typeof e==='object'&&e!==null&&'code' in e&&e.code==='auth/user-not-found')return reply({error:'Proprietário não encontrado'},409);
    throw e;
   }
   if(!ownerVerified)return reply({error:'Proprietário deve ter conta ativa e e-mail verificado'},409);
  }
  const outcome=await db.runTransaction(async tx=>{
   const org=await tx.get(orgRef);
   if(!org.exists)return 'NOT_FOUND';
   if(org.get('status')!=='pending_review'||org.get('ownerUid')!==ownerUid)return 'REVIEWED';
   if(decision==='approved'){
    const uid=String(ownerUid);
    const ownerRef=db.collection('users').doc(uid),memberRef=tenantRef.collection('members').doc(uid);
    const [tenant,member,profile]=await Promise.all([tx.get(tenantRef),tx.get(memberRef),tx.get(ownerRef)]);
    const plan=planTenantProvisioning({organizationId:id,ownerUid,ownerVerified,
     ownerProfileApproved:profile.exists&&profile.get('status')==='approved'&&profile.get('disabled')!==true,resumePendingReview:true,
     tenant:tenant.exists?tenant.data()??null:null,ownerMembership:member.exists?member.data()??null:null});
    if(!plan.ok)return plan.reason;
    if(plan.createTenant)tx.create(tenantRef,{organizationId:id,name:String(org.get('name')??''),type:String(org.get('type')??''),ownerUid:uid,status:'active',createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
    else tx.update(tenantRef,{name:String(org.get('name')??''),type:String(org.get('type')??''),status:'active',updatedAt:FieldValue.serverTimestamp()});
    if(plan.createOwner)tx.create(memberRef,{uid,tenantId:id,role:'owner',status:'active',createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
    if(plan.createTenant||plan.createOwner)tx.create(tenantRef.collection('auditLogs').doc(),{actorUid:admin.uid,action:'tenant.provisioned',targetUid:uid,createdAt:FieldValue.serverTimestamp()});
   }else{
    // Also hold tenants from older edits that left access active during review.
    if(typeof ownerUid==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(ownerUid))await holdTenantForReview(tx,id,ownerUid);
    else if((await tx.get(tenantRef)).exists)return 'CONFLICT';
   }
   tx.update(orgRef,{status:decision,reviewedBy:admin.uid,reviewedAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
   tx.create(db.collection('auditLogs').doc(),{actorUid:admin.uid,action:decision==='approved'?'organization.approved':'organization.rejected',resource:'organizations/'+id,createdAt:FieldValue.serverTimestamp()});
   return 'OK';
  });
  if(outcome==='NOT_FOUND')return reply({error:'Organização não encontrada'},404);
  if(outcome==='REVIEWED')return reply({error:'Solicitação já analisada ou alterada'},409);
  if(outcome==='INVALID_OWNER')return reply({error:'Perfil do proprietário precisa estar aprovado e ativo'},409);
  if(outcome!=='OK')return reply({error:'Conflito de vínculo empresarial. Solicite revisão administrativa.'},409);
  return reply({ok:true,status:decision});
 }catch{return reply({error:'Falha ao analisar organização'},503)}
}
