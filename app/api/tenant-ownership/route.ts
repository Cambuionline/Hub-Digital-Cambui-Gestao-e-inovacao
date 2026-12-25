import {NextRequest,NextResponse} from 'next/server';
import {FieldValue,type Transaction} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {limitedBody,BodyTooLarge} from '@/lib/limited-body';
import {TENANT_ROLES,canAccessTenantResource,type Membership,type TenantRole} from '@/lib/tenant-permissions';
import {validTenantId,connectionAccess} from '@/lib/tenant-connection-server';
import {OWNERSHIP_WINDOW_MS,recentAuthentication,validTransferAcceptance} from '@/lib/ownership-policy';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function state(tx:Transaction,tenantId:string){
 const db=adminDb(),tenant=db.collection('tenants').doc(tenantId),org=db.collection('organizations').doc(tenantId),transfer=tenant.collection('ownershipTransfers').doc('current');
 const [t,o,p,owners]=await Promise.all([tx.get(tenant),tx.get(org),tx.get(transfer),tx.get(tenant.collection('members').where('role','==','owner').limit(2))]);
 return {tenant,org,transfer,t,o,p,owners};
}
function consistentOwner(s:Awaited<ReturnType<typeof state>>,tenantId:string,uid:string){
 const m=s.owners.docs[0];return s.t.exists&&s.t.get('status')==='active'&&s.o.exists&&s.o.get('status')==='approved'&&s.t.get('ownerUid')===uid&&s.o.get('ownerUid')===uid&&s.owners.size===1&&m.id===uid&&
  canAccessTenantResource({actorUid:uid,tenantId,permission:'tenant.manage',membership:m.data() as Membership});
}
export async function GET(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  const tenantId=req.nextUrl.searchParams.get('tenantId');if(!validTenantId(tenantId)||!validTenantId(actor.uid))return reply({error:'Organização inválida'},400);
  const db=adminDb(),tenant=db.collection('tenants').doc(tenantId);
  const result=await db.runTransaction(async tx=>{
   if(!await connectionAccess(tx,tenantId,actor.uid,'tenant.read'))return null;
   const [t,p]=await Promise.all([tx.get(tenant),tx.get(tenant.collection('ownershipTransfers').doc('current'))]);
   const owner=t.get('ownerUid')===actor.uid,transfer=p.data();
   const visible=transfer&&(owner||transfer.targetUid===actor.uid)?{status:transfer.status,targetUid:transfer.targetUid,expiresAtMs:transfer.expiresAtMs}:null;
   return {owner,transfer:visible};
  },{readOnly:true});
  return result?reply(result):reply({error:'Acesso negado'},403);
 }catch{return reply({error:'Consulta indisponível'},503);}
}
export async function POST(req:NextRequest){return change(req,false);}
export async function PATCH(req:NextRequest){return change(req,true);}
async function change(req:NextRequest,respond:boolean){
 try{
  const actor=await requireMember(req),now=Date.now();if(!actor||!validTenantId(actor.uid))return reply({error:'Autenticação necessária'},401);
  if(!recentAuthentication(actor.authTime,now))return reply({error:'Entre novamente na conta para confirmar sua identidade'},401);
  if(Number(req.headers.get('content-length')??0)>1024)return reply({error:'Dados excedem limite'},413);
  let raw:string;try{raw=new TextDecoder().decode(await limitedBody(req,1024));}
  catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);throw e;}
  let p:unknown;try{p=JSON.parse(raw);}catch{return reply({error:'JSON inválido'},400);}
  if(!p||typeof p!=='object'||Array.isArray(p))return reply({error:'Dados inválidos'},400);
  const {tenantId,targetUid,action}=p as Record<string,unknown>;
  if(!validTenantId(tenantId)||(!respond&&(!validTenantId(targetUid)||targetUid===actor.uid))||(respond&&action!=='accept'&&action!=='cancel'))return reply({error:'Dados inválidos'},400);
  const db=adminDb(),result=await db.runTransaction(async tx=>{
   const s=await state(tx,tenantId),ownerUid=s.t.get('ownerUid');
   if(!validTenantId(ownerUid)||!consistentOwner(s,tenantId,ownerUid))return 'DENIED';
   const ownerProfile=await tx.get(db.collection('users').doc(ownerUid));
   if(!ownerProfile.exists||ownerProfile.get('status')!=='approved'||ownerProfile.get('disabled')===true)return 'DENIED';
   const transfer=s.p.data();
   if(!respond){
    if(actor.uid!==ownerUid)return 'DENIED';
    if(transfer?.status==='pending'&&typeof transfer.expiresAtMs==='number'&&transfer.expiresAtMs>now)return 'CONFLICT';
    const target=String(targetUid),[member,profile]=await Promise.all([tx.get(s.tenant.collection('members').doc(target)),tx.get(db.collection('users').doc(target))]);
    if(!member.exists||!TENANT_ROLES.includes(member.get('role') as TenantRole)||member.get('role')==='owner'||!canAccessTenantResource({actorUid:target,tenantId,permission:'tenant.read',membership:member.data() as Membership})||!profile.exists||profile.get('status')!=='approved'||profile.get('disabled')===true)return 'CONFLICT';
    tx.set(s.transfer,{sourceUid:ownerUid,targetUid:target,status:'pending',expiresAtMs:now+OWNERSHIP_WINDOW_MS,createdAt:FieldValue.serverTimestamp()});
    tx.create(s.tenant.collection('auditLogs').doc(),{actorUid:actor.uid,targetUid:target,action:'ownership.requested',createdAt:FieldValue.serverTimestamp()});return 'OK';
   }
   if(actor.uid!==ownerUid&&transfer?.targetUid!==actor.uid)return 'DENIED';
   if(!transfer||transfer.status!=='pending')return 'CONFLICT';
   if(action==='cancel'){
    if(actor.uid!==ownerUid||transfer.sourceUid!==ownerUid)return 'DENIED';
    tx.update(s.transfer,{status:'cancelled',updatedAt:FieldValue.serverTimestamp()});
    tx.create(s.tenant.collection('auditLogs').doc(),{actorUid:actor.uid,action:'ownership.cancelled',createdAt:FieldValue.serverTimestamp()});return 'OK';
   }
   if(!validTransferAcceptance(transfer,actor.uid,ownerUid,now))return 'DENIED';
   const [member,profile]=await Promise.all([tx.get(s.tenant.collection('members').doc(actor.uid)),tx.get(db.collection('users').doc(actor.uid))]);
   if(!member.exists||!TENANT_ROLES.includes(member.get('role') as TenantRole)||member.get('role')==='owner'||!canAccessTenantResource({actorUid:actor.uid,tenantId,permission:'tenant.read',membership:member.data() as Membership})||!profile.exists||profile.get('status')!=='approved'||profile.get('disabled')===true)return 'CONFLICT';
   tx.update(s.tenant,{ownerUid:actor.uid,updatedAt:FieldValue.serverTimestamp()});
   tx.update(s.org,{ownerUid:actor.uid,ownerEmail:actor.email,updatedAt:FieldValue.serverTimestamp()});
   tx.update(s.tenant.collection('members').doc(ownerUid),{role:'manager',permissionsOverrides:FieldValue.delete(),updatedAt:FieldValue.serverTimestamp()});
   tx.update(member.ref,{role:'owner',permissionsOverrides:FieldValue.delete(),updatedAt:FieldValue.serverTimestamp()});
   tx.update(s.transfer,{status:'accepted',updatedAt:FieldValue.serverTimestamp()});
   tx.create(s.tenant.collection('auditLogs').doc(),{actorUid:actor.uid,targetUid:ownerUid,action:'ownership.accepted',createdAt:FieldValue.serverTimestamp()});return 'OK';
  });
  return result==='OK'?reply({ok:true}):reply({error:result==='DENIED'?'Acesso negado':'Transferência indisponível ou inconsistente'},result==='DENIED'?403:409);
 }catch{return reply({error:'Não foi possível processar a transferência'},503);}
}
