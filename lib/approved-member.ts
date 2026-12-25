import 'server-only';
import type {NextRequest} from 'next/server';
import {requireMember} from '@/lib/member-guard';
import {requireSuperadmin} from '@/lib/admin-guard';
import {adminDb} from '@/lib/firestore-admin';

export async function requireApprovedMember(req:NextRequest){
 const member=await requireMember(req);
 if(!member)return null;
 const profile=await adminDb().collection('users').doc(member.uid).get();
 if(profile.get('status')==='approved'&&profile.get('disabled')!==true)return member;
 return await requireSuperadmin(req)?member:null;
}
