import {NextRequest,NextResponse} from 'next/server';
import {requireSuperadmin} from '@/lib/admin-guard';
import {adminDb} from '@/lib/firestore-admin';
import {configurationReadiness} from '@/lib/system-readiness';
export const runtime='nodejs';
export async function GET(req:NextRequest){
 const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(!await requireSuperadmin(req))return reply({error:'Acesso restrito.'},403);
  const start=Date.now();await adminDb().doc('siteSettings/current').get();
  return reply({checkedAt:new Date().toISOString(),firestoreMs:Date.now()-start,configuration:configurationReadiness(process.env)});
 }catch{return reply({error:'Não foi possível verificar o servidor ou o Firestore.'},503);}
}
