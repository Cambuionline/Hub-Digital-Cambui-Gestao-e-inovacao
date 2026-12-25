import 'server-only';
import {NextRequest} from 'next/server';
import {adminAuth} from '@/lib/firebase-admin';
import {isInvalidIdentity} from '@/lib/auth-errors';
import {accountUsable} from '@/lib/account-guard';
export async function requireMember(req:NextRequest){
 const header=req.headers.get('authorization')??'';
 if(!header.startsWith('Bearer ')||!header.slice(7).trim())return null;
 try{
  const token=await adminAuth().verifyIdToken(header.slice(7),true);
  const user=await adminAuth().getUser(token.uid);
  if(user.disabled||!user.emailVerified||!user.email||!await accountUsable(user.uid))return null;
  return {uid:user.uid,email:user.email,authTime:token.auth_time};
 }catch(error){if(isInvalidIdentity(error))return null;throw error;}
}
