import 'server-only';
import {NextRequest} from 'next/server';
import {adminAuth} from '@/lib/firebase-admin';
import {isInvalidIdentity} from '@/lib/auth-errors';
import {accountRestriction} from '@/lib/account-guard';
export type MemberDenial='missing-bearer'|'firebase-project-mismatch'|'invalid-identity'|'disabled-user'|'unverified-email'|'missing-email'|'invalid-uid'|'profile-deleted'|'profile-disabled';
export async function requireMember(req:NextRequest,onDenied?:(reason:MemberDenial)=>void){
 const deny=(reason:MemberDenial)=>{onDenied?.(reason);return null};
 const header=req.headers.get('authorization')??'';
 if(!header.startsWith('Bearer ')||!header.slice(7).trim())return deny('missing-bearer');
 try{
  const token=await adminAuth().verifyIdToken(header.slice(7),true);
  const user=await adminAuth().getUser(token.uid);
  if(user.disabled)return deny('disabled-user');
  if(!user.emailVerified)return deny('unverified-email');
  if(!user.email)return deny('missing-email');
  const restriction=await accountRestriction(user.uid);
  if(restriction)return deny(restriction);
  return {uid:user.uid,email:user.email,authTime:token.auth_time};
 }catch(error){
  if(isInvalidIdentity(error)){
   const clientProject=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
   const adminProject=process.env.FIREBASE_ADMIN_PROJECT_ID;
   return deny(clientProject&&adminProject&&clientProject!==adminProject?'firebase-project-mismatch':'invalid-identity');
  }
  throw error;
 }
}
