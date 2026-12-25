import {NextRequest,NextResponse} from 'next/server';
import {FieldPath,FieldValue} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireTenantPermission} from '@/lib/tenant-guard';
import {requireApprovedMember} from '@/lib/approved-member';
import {jsonObject} from '@/lib/json-body';
import {BodyTooLarge} from '@/lib/limited-body';
import {tenantProfileApproved} from '@/lib/tenant-profile';
import {TENANT_ROLES,canAccessTenantResource,type Membership,type TenantRole} from '@/lib/tenant-permissions';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const validId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(x);
const roles:readonly TenantRole[]=TENANT_ROLES.filter(r=>r!=='owner');
/** Owner-only listing. No cross-tenant query or privileged client SDK. */
export async function GET(req:NextRequest){
 try{const tenantId=req.nextUrl.searchParams.get('tenantId');if(!validId(tenantId))return reply({error:'Organização inválida'},400);
 const access=await requireTenantPermission(req,tenantId,'members.read');if(!access)return reply({error:'Acesso negado'},403);
 const cursor=req.nextUrl.searchParams.get('cursor');if(cursor!==null&&!validId(cursor))return reply({error:'Cursor inválido'},400);
 const collection=adminDb().collection('tenants').doc(tenantId).collection('members');
 let query=collection.orderBy(FieldPath.documentId()).limit(101);
 if(cursor){const doc=await collection.doc(cursor).get();if(!doc.exists)return reply({error:'Cursor inválido'},400);query=query.startAfter(doc);}
 const snap=await query.get(),page=snap.docs.slice(0,100);
 return reply({members:page.filter(d=>d.get('uid')===d.id&&d.get('tenantId')===tenantId).map(d=>({uid:d.id,role:d.get('role'),status:d.get('status')})),nextCursor:snap.size>100?page[page.length-1].id:null});
 }catch(e){console.error('tenant member listing failed',e);return reply({error:'Consulta indisponível'},503)}}
/** Role/status changes require owner. No new members, owner transfer or elevation. */
export async function PATCH(req:NextRequest){
 try{if(!await requireApprovedMember(req))return reply({error:'Acesso negado'},403);
 let data:unknown;try{data=await jsonObject(req,1600)}catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);return reply({error:'JSON inválido'},400)}
 if(!data||typeof data!=='object'||Array.isArray(data))return reply({error:'Dados inválidos'},400);
 const p=data as Record<string,unknown>,tenantId=p.tenantId,uid=p.uid,role=p.role,status=p.status;
 if(!validId(tenantId)||!validId(uid)||!roles.includes(role as TenantRole)||typeof status!=='string'||!['active','suspended','revoked'].includes(status))return reply({error:'Campos inválidos'},400);
 const access=await requireTenantPermission(req,tenantId,'members.manage');if(!access||access.membership.role!=='owner')return reply({error:'Somente proprietário pode alterar membros'},403);
 if(uid===access.actor.uid)return reply({error:'Não é permitido alterar o próprio vínculo'},403);
 const db=adminDb(),ref=db.collection('tenants').doc(tenantId).collection('members').doc(uid);
 const outcome=await db.runTransaction(async tx=>{if(!await tenantProfileApproved(tx,access.actor.uid))return 'DENIED';const [tenant,member,actorMember]=await Promise.all([tx.get(db.collection('tenants').doc(tenantId)),tx.get(ref),tx.get(db.collection('tenants').doc(tenantId).collection('members').doc(access.actor.uid))]);
 if(!tenant.exists||tenant.get('status')!=='active'||tenant.get('ownerUid')!==access.actor.uid||!actorMember.exists||actorMember.get('role')!=='owner'||!canAccessTenantResource({actorUid:access.actor.uid,tenantId,permission:'members.manage',membership:actorMember.data() as Membership}))return 'DENIED';
 if(!member.exists)return 'MISSING';if(member.get('uid')!==uid||member.get('tenantId')!==tenantId||member.get('role')==='owner'||!['active','suspended'].includes(member.get('status')))return 'DENIED';
 tx.update(ref,{role,status,permissionsOverrides:FieldValue.delete(),updatedAt:FieldValue.serverTimestamp(),updatedBy:access.actor.uid});
 tx.create(db.collection('tenants').doc(tenantId).collection('auditLogs').doc(),{actorUid:access.actor.uid,action:'member.updated',targetUid:uid,previousRole:member.get('role'),previousStatus:member.get('status'),role,status,createdAt:FieldValue.serverTimestamp()});return 'OK';});
 if(outcome!=='OK')return reply({error:outcome==='MISSING'?'Membro não encontrado':'Operação não permitida'},outcome==='MISSING'?404:403);
 return reply({ok:true});
 }catch(e){console.error('tenant member update failed',e);return reply({error:'Não foi possível atualizar membro'},503)}}
