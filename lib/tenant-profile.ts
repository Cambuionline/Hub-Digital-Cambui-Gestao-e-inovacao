import 'server-only';
import type {Transaction} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';

/** Recheck global approval inside the same transaction as tenant access. */
export async function tenantProfileApproved(tx:Transaction,uid:string){
 const profile=await tx.get(adminDb().collection('users').doc(uid));
 return profile.exists&&profile.get('status')==='approved'&&profile.get('disabled')!==true;
}
