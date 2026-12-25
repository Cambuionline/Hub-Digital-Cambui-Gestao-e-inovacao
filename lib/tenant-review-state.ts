import 'server-only';
import {FieldValue,type Transaction} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';

/** An edited organization must regain approval before its tenant is usable. */
export async function holdTenantForReview(tx:Transaction,id:string,ownerUid:string){
 const ref=adminDb().collection('tenants').doc(id),tenant=await tx.get(ref);
 if(!tenant.exists)return;
 if(tenant.get('organizationId')!==id||tenant.get('ownerUid')!==ownerUid||!['active','pending_review'].includes(tenant.get('status')))throw Error('TENANT_CONFLICT');
 tx.update(ref,{status:'pending_review',updatedAt:FieldValue.serverTimestamp()});
}
