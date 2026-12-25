import 'server-only';
import {NextRequest} from 'next/server';
import {adminAuth} from '@/lib/firebase-admin';
import {accountUsable} from '@/lib/account-guard';
import {hasCurrentAdminClaim} from '@/lib/admin-claims';
import {recentAuthentication} from '@/lib/ownership-policy';
import {isInvalidIdentity} from '@/lib/auth-errors';
export async function requireSuperadmin(request:NextRequest){
 const bearer=request.headers.get('authorization')??'';
 if(!bearer.startsWith('Bearer '))return null;
 let decoded,user;
 try{
  decoded=await adminAuth().verifyIdToken(bearer.slice(7),true);
  user=await adminAuth().getUser(decoded.uid);
 }catch(error){if(isInvalidIdentity(error))return null;throw error;}
 if(user.disabled||!user.emailVerified||!hasCurrentAdminClaim(decoded,user.customClaims)||!await accountUsable(user.uid))return null;
 return {uid:decoded.uid,email:user.email??'',authTime:decoded.auth_time};
}
export async function requireRecentSuperadmin(request:NextRequest){
 const admin=await requireSuperadmin(request);
 return admin&&recentAuthentication(admin.authTime,Date.now())?admin:null;
}
