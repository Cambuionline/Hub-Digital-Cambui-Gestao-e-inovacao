import {NextRequest,NextResponse} from 'next/server';
import {requireApprovedMember} from '@/lib/approved-member';
import {adminDb} from '@/lib/firestore-admin';
import {safeLogoUrl} from '@/lib/safe-logo-url';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{
  if(!await requireApprovedMember(req))return reply({error:'Perfil aprovado necessário.'},403);
  const {id}=await params;
  if(!/^[A-Za-z0-9_-]{10,120}$/.test(id))return reply({error:'Organização inválida.'},400);
  const doc=await adminDb().collection('organizations').doc(id).get();
  if(!doc.exists||doc.get('status')!=='approved')return reply({error:'Organização indisponível.'},404);
  return reply({organization:{id,name:String(doc.get('name')??'Organização').slice(0,160),
   type:String(doc.get('type')??'outra').slice(0,50),description:String(doc.get('description')??'').slice(0,1000),
   logoUrl:safeLogoUrl(doc.get('logoUrl'))}});
 }catch{return reply({error:'Consulta indisponível.'},503);}
}
