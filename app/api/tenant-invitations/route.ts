import {NextRequest,NextResponse} from 'next/server';
import {FieldValue} from 'firebase-admin/firestore';
import {adminAuth} from '@/lib/firebase-admin';
import {adminDb} from '@/lib/firestore-admin';
import {requireTenantPermission} from '@/lib/tenant-guard';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {tenantProfileApproved} from '@/lib/tenant-profile';
import {limitedBody,BodyTooLarge} from '@/lib/limited-body';
import {TENANT_ROLES,canAccessTenantResource,type Membership,type TenantRole} from '@/lib/tenant-permissions';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(x);
const assignable:readonly TenantRole[]=TENANT_ROLES.filter(r=>r!=='owner');
async function payload(req:NextRequest){const raw=new TextDecoder().decode(await limitedBody(req,700));const value:unknown=JSON.parse(raw);if(!value||typeof value!=='object'||Array.isArray(value))throw new SyntaxError('INVALID');return value as Record<string,unknown>}
/** Pending invitations for the authenticated recipient only. */
export async function GET(req:NextRequest){
 try{const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação obrigatória'},401);
 const db=adminDb();const snap=await db.collectionGroup('members').where('uid','==',actor.uid).limit(101).get();
 if(snap.size>100)return reply({error:'Limite de vínculos excedido'},409);
 const invited=snap.docs.filter(d=>d.ref.parent.parent?.parent.id==='tenants'&&d.ref.id===actor.uid&&d.get('status')==='invited'&&d.get('uid')===actor.uid);
 const tenantIds=[...new Set(invited.map(d=>d.ref.parent.parent!.id))];const tenants=await Promise.all(tenantIds.map(id=>db.collection('tenants').doc(id).get()));
 const active=new Map(tenants.filter(t=>t.exists&&t.get('status')==='active').map(t=>[t.id,String(t.get('name')??t.id)]));
 return reply({invitations:invited.flatMap(d=>{const tenantId=d.ref.parent.parent!.id;const name=active.get(tenantId);return name?[{tenantId,organizationName:name,role:d.get('role')}]:[]})});
 }catch(e){console.error('invitation listing failed',e);return reply({error:'Não foi possível consultar convites'},503)}}

/** Invite an existing verified account only; never grant access without acceptance. */
export async function POST(req:NextRequest){
 try{const p=await payload(req),tenantId=p.tenantId,role=p.role,email=typeof p.email==='string'?p.email.trim().toLowerCase():'';
 if(!validId(tenantId)||email.length>254||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))||!assignable.includes(role as TenantRole))return reply({error:'Dados inválidos'},400);
 const access=await requireTenantPermission(req,tenantId,'members.manage');if(!access||access.membership.role!=='owner')return reply({error:'Acesso negado'},403);
 let target;try{target=await adminAuth().getUserByEmail(email)}catch(e){if(typeof e==='object'&&e!==null&&'code' in e&&e.code==='auth/user-not-found')return reply({error:'Não foi possível convidar: conta não cadastrada'},404);throw e}const uid=target.uid;if(uid===access.actor.uid)return reply({error:'Não é possível convidar a própria conta'},400);
 if(target.disabled||!target.emailVerified)return reply({error:'A conta de destino deve estar ativa e verificada'},409);
 const db=adminDb(),tenantRef=db.collection('tenants').doc(tenantId),memberRef=tenantRef.collection('members').doc(uid);
 const outcome=await db.runTransaction(async tx=>{if(!await tenantProfileApproved(tx,access.actor.uid)||!await tenantProfileApproved(tx,uid))return 'DENIED';const [tenant,owner,member]=await Promise.all([tx.get(tenantRef),tx.get(tenantRef.collection('members').doc(access.actor.uid)),tx.get(memberRef)]);
 if(!tenant.exists||tenant.get('status')!=='active'||tenant.get('ownerUid')!==access.actor.uid||!owner.exists||owner.get('role')!=='owner'||!canAccessTenantResource({actorUid:access.actor.uid,tenantId,permission:'members.manage',membership:owner.data() as Membership}))return 'DENIED';
 if(member.exists)return 'EXISTS';
 tx.create(memberRef,{uid,tenantId,role,status:'invited',invitedBy:access.actor.uid,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
 tx.create(tenantRef.collection('auditLogs').doc(),{actorUid:access.actor.uid,action:'member.invited',targetUid:uid,role,createdAt:FieldValue.serverTimestamp()});return 'OK';});
 return outcome==='OK'?reply({ok:true,status:'invited'},201):reply({error:outcome==='EXISTS'?'Já existe vínculo para esta conta':'Acesso negado'},outcome==='EXISTS'?409:403);
 }catch(e){if(e instanceof SyntaxError)return reply({error:'JSON inválido'},400);if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);console.error('invite failed',e);return reply({error:'Não foi possível criar convite; confirme se o e-mail possui uma conta ativa'},503)}}
/** Acceptance is authenticated as the invited user; no client role selection. */
export async function PATCH(req:NextRequest){
 try{const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação obrigatória'},401);
 const p=await payload(req),tenantId=p.tenantId;if(!validId(tenantId))return reply({error:'Organização inválida'},400);
 const db=adminDb(),tenantRef=db.collection('tenants').doc(tenantId),memberRef=tenantRef.collection('members').doc(actor.uid);
 const outcome=await db.runTransaction(async tx=>{if(!await tenantProfileApproved(tx,actor.uid))return 'DENIED';const [tenant,member]=await Promise.all([tx.get(tenantRef),tx.get(memberRef)]);
 if(!tenant.exists||tenant.get('status')!=='active'||!member.exists||member.get('uid')!==actor.uid||member.get('tenantId')!==tenantId||member.get('status')!=='invited'||!assignable.includes(member.get('role') as TenantRole))return 'DENIED';
 tx.update(memberRef,{status:'active',acceptedAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
 tx.create(tenantRef.collection('auditLogs').doc(),{actorUid:actor.uid,action:'member.invitation_accepted',targetUid:actor.uid,createdAt:FieldValue.serverTimestamp()});return 'OK';});
 return outcome==='OK'?reply({ok:true,status:'active'}):reply({error:'Convite inexistente ou indisponível'},403);
 }catch(e){if(e instanceof SyntaxError)return reply({error:'JSON inválido'},400);if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);console.error('accept invite failed',e);return reply({error:'Falha ao aceitar convite'},503)}}

/** Owner may cancel an unaccepted invitation; never delete an active member here. */
export async function DELETE(req:NextRequest){
 try{const p=await payload(req),tenantId=p.tenantId,uid=p.uid;
 if(!validId(tenantId)||!validId(uid))return reply({error:'Dados inválidos'},400);
 const access=await requireTenantPermission(req,tenantId,'members.manage');if(!access||access.membership.role!=='owner')return reply({error:'Acesso negado'},403);
 const db=adminDb(),tenantRef=db.collection('tenants').doc(tenantId),memberRef=tenantRef.collection('members').doc(uid);
 const outcome=await db.runTransaction(async tx=>{if(!await tenantProfileApproved(tx,access.actor.uid))return 'DENIED';const [tenant,owner,member]=await Promise.all([tx.get(tenantRef),tx.get(tenantRef.collection('members').doc(access.actor.uid)),tx.get(memberRef)]);
 if(!tenant.exists||tenant.get('status')!=='active'||tenant.get('ownerUid')!==access.actor.uid||!owner.exists||owner.get('status')!=='active'||owner.get('role')!=='owner')return 'DENIED';
 if(!member.exists||member.get('status')!=='invited'||member.get('uid')!==uid||member.get('tenantId')!==tenantId)return 'MISSING';
 tx.delete(memberRef);tx.create(tenantRef.collection('auditLogs').doc(),{actorUid:access.actor.uid,action:'member.invitation_cancelled',targetUid:uid,createdAt:FieldValue.serverTimestamp()});return 'OK';});
 return outcome==='OK'?reply({ok:true}):reply({error:outcome==='MISSING'?'Convite pendente não encontrado':'Acesso negado'},outcome==='MISSING'?404:403);
 }catch(e){if(e instanceof SyntaxError)return reply({error:'JSON inválido'},400);if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);console.error('cancel invite failed',e);return reply({error:'Falha ao cancelar convite'},503)}}
