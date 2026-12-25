import {NextRequest,NextResponse} from 'next/server';
import {FieldPath} from 'firebase-admin/firestore';
import {requireMember} from '@/lib/member-guard';
import {requireSuperadmin} from '@/lib/admin-guard';
import {adminDb} from '@/lib/firestore-admin';

export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
function reply(body:object,status=200){return NextResponse.json(body,{status,headers});}

export async function GET(req:NextRequest){
 try{
  const member=await requireMember(req);
  if(!member)return reply({error:'Entre com uma conta verificada.'},401);
  const db=adminDb();
  const own=await db.collection('users').doc(member.uid).get();
  if(own.get('status')!=='approved'&&!await requireSuperadmin(req))
   return reply({error:'A aprovação do perfil é necessária para consultar membros.'},403);
  const cursor=req.nextUrl.searchParams.get('cursor');
  if(cursor!==null&&(!cursor||cursor.length>128||cursor.includes('/')))return reply({error:'Cursor inválido.'},400);
  let query=db.collection('users').where('status','==','approved').orderBy(FieldPath.documentId()).limit(51);
  if(cursor)query=query.startAfter(cursor);
  const snap=await query.get();
  const scanned=snap.docs.slice(0,50);
  const members=scanned.filter(d=>d.get('disabled')!==true).map(d=>({
   id:d.id,
   name:String(d.get('displayName')||'Participante').slice(0,120),
   role:String(d.get('roleRequested')||'usuario').slice(0,50)
  }));
  return reply({members,nextCursor:snap.size>50?scanned[scanned.length-1].id:null});
 }catch{return reply({error:'Não foi possível consultar os membros.'},503);}
}
