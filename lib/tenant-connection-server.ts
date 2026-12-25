import 'server-only';
import {createHash} from 'node:crypto';
import type {Transaction} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {canAccessTenantResource,type Membership,type TenantPermission} from '@/lib/tenant-permissions';
import {tenantProfileApproved} from '@/lib/tenant-profile';
export const validTenantId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
export const validConnectionId=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function connectionId(a:string,b:string){return createHash('sha256').update(JSON.stringify([a,b].sort())).digest('hex');}
export async function connectionAccess(tx:Transaction,tenantId:string,uid:string,permission:TenantPermission){
 if(!validTenantId(tenantId)||!validTenantId(uid))return false;
 if(!await tenantProfileApproved(tx,uid))return false;
 const tenant=adminDb().collection('tenants').doc(tenantId);
 const [t,m]=await Promise.all([tx.get(tenant),tx.get(tenant.collection('members').doc(uid))]);
 return t.exists&&t.get('status')==='active'&&m.exists&&canAccessTenantResource({actorUid:uid,tenantId,permission,membership:m.data() as Membership});
}
export async function activeConnectionPair(tx:Transaction,a:string,b:string){
 if(a===b)return false;
 const db=adminDb(),[ta,tb,oa,ob]=await Promise.all([tx.get(db.collection('tenants').doc(a)),tx.get(db.collection('tenants').doc(b)),tx.get(db.collection('organizations').doc(a)),tx.get(db.collection('organizations').doc(b))]);
 return ta.exists&&tb.exists&&oa.exists&&ob.exists&&ta.get('status')==='active'&&tb.get('status')==='active'&&oa.get('status')==='approved'&&ob.get('status')==='approved';
}
