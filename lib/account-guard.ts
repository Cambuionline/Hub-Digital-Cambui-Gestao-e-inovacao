import 'server-only';
import {adminDb} from '@/lib/firestore-admin';
import {isDocumentId} from '@/lib/request-validation';
import {accountProfileRestriction} from '@/lib/account-access';
export async function accountRestriction(uid:string){
 if(!isDocumentId(uid,1,128))return 'invalid-uid' as const;
 const profile=await adminDb().collection('users').doc(uid).get();
 return accountProfileRestriction(profile.exists?profile.data():null);
}
export async function accountUsable(uid:string){
 return (await accountRestriction(uid))===null;
}
