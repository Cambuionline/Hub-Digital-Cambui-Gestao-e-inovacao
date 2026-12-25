import 'server-only';
import {adminDb} from '@/lib/firestore-admin';
import {isDocumentId} from '@/lib/request-validation';
import {accountProfileUsable} from '@/lib/account-access';
export async function accountUsable(uid:string){
 if(!isDocumentId(uid,1,128))return false;
 const profile=await adminDb().collection('users').doc(uid).get();
 return accountProfileUsable(profile.exists?profile.data():null);
}
