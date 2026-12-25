import {NextRequest,NextResponse} from 'next/server';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {TENANT_ROLES,type TenantRole} from '@/lib/tenant-permissions';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
/** Read-only membership selector: no client-supplied tenant IDs or privileges. */
export async function GET(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação obrigatória'},401);
  const db=adminDb();
  const memberships=await db.collectionGroup('members').where('uid','==',actor.uid).limit(51).get();
  if(memberships.size>50)return reply({error:'Limite de organizações excedido; contate o suporte'},409);
  const active=memberships.docs.filter(d=>d.ref.parent.parent?.parent.id==='tenants'&&d.ref.id===actor.uid&&d.ref.parent.parent?.id&&d.get('status')==='active'&&TENANT_ROLES.includes(d.get('role') as TenantRole));
  const tenantIds=[...new Set(active.map(d=>d.ref.parent.parent!.id))];
  const tenants=await Promise.all(tenantIds.map(id=>db.collection('tenants').doc(id).get()));
  const allowed=new Map(tenants.filter(t=>t.exists&&t.get('status')==='active').map(t=>[t.id,{id:t.id,name:String(t.get('name')??''),type:String(t.get('type')??'')} ]));
  return reply({organizations:active.flatMap(d=>{const tenant=allowed.get(d.ref.parent.parent!.id);return tenant?[{...tenant,role:d.get('role')}]:[]})});
 }catch(e){console.error('membership selector failed',e);return reply({error:'Não foi possível consultar vínculos empresariais'},503)}
}
