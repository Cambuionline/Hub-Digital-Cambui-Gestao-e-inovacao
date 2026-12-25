import 'server-only';
import {NextRequest} from 'next/server';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {canAccessTenantResource,type TenantPermission,type Membership,type TenantResource} from '@/lib/tenant-permissions';
/** Server-only guard. Does not trust tenant roles supplied by the client. */
export async function requireTenantPermission(req:NextRequest,tenantId:string,permission:TenantPermission,resource?:TenantResource|null){
 if(!/^[A-Za-z0-9_-]{1,150}$/.test(tenantId))return null;
 const actor=await requireMember(req);
 if(!actor)return null;
 const db=adminDb();
 const tenantRef=db.collection('tenants').doc(tenantId);
 const membershipRef=tenantRef.collection('members').doc(actor.uid);
 const [tenantSnap,membershipSnap]=await Promise.all([tenantRef.get(),membershipRef.get()]);
 if(!tenantSnap.exists||tenantSnap.get('status')!=='active'||!membershipSnap.exists)return null;
 const membership=membershipSnap.data() as Membership|undefined;
 if(!membership)return null;
 if(!canAccessTenantResource({actorUid:actor.uid,tenantId,permission,membership,resource}))return null;
 return {actor,tenantId,permission,membership};
}
