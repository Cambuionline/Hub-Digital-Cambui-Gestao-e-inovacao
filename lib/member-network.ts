import 'server-only';
import {createHash} from 'node:crypto';
import {requireMember} from '@/lib/member-guard';
import {requireSuperadmin} from '@/lib/admin-guard';
import {adminDb} from '@/lib/firestore-admin';
import {adminAuth} from '@/lib/firebase-admin';
import {accountUsable} from '@/lib/account-guard';
import type {NextRequest} from 'next/server';

export const validMemberId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export function pairId(a:string,b:string){
 return createHash('sha256').update(JSON.stringify([a,b].sort())).digest('hex');
}
export async function activeAdministrator(uid:string){
 try{
  const user=await adminAuth().getUser(uid);
  return !user.disabled&&user.emailVerified&&user.customClaims?.admin===true&&await accountUsable(uid);
 }catch{return false;}
}
export async function networkIdentity(req:NextRequest){
 const member=await requireMember(req);if(!member)return null;
 const db=adminDb(),profile=await db.collection('users').doc(member.uid).get();
 const admin=!!await requireSuperadmin(req);
 if(!admin&&(profile.get('status')!=='approved'||profile.get('disabled')===true))return null;
 return {...member,admin,name:String(profile.get('displayName')||(admin?'Superadministrador':'Participante')).slice(0,120)};
}
export function sharedCard(data:Record<string,unknown>,fallback='Participante'){
 return {
  name:String(data.displayName||fallback).slice(0,120),
  role:String(data.roleRequested||'usuario').slice(0,50),
  bio:typeof data.memberBio==='string'?data.memberBio.slice(0,500):'',
  email:data.shareMemberEmail===true&&typeof data.email==='string'?data.email:'',
  contact:typeof data.memberContact==='string'?data.memberContact.slice(0,200):''
 };
}
