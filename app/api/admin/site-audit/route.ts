import {NextRequest,NextResponse} from 'next/server';
import {requireSuperadmin} from '@/lib/admin-guard';
import {adminDb} from '@/lib/firestore-admin';
import {FieldPath} from 'firebase-admin/firestore';
export const runtime='nodejs';
export async function GET(req:NextRequest){
 const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(!await requireSuperadmin(req))return reply({error:'Acesso restrito.'},403);
  const cursor=req.nextUrl.searchParams.get('cursor');
  if(cursor&&!/^[A-Za-z0-9_-]{1,150}$/.test(cursor))return reply({error:'Cursor inválido.'},400);
  const db=adminDb();let q=db.collection('auditLogs').orderBy('createdAt','desc').orderBy(FieldPath.documentId(),'desc').limit(51);
  if(cursor){const doc=await db.collection('auditLogs').doc(cursor).get();if(!doc.exists)return reply({error:'Cursor expirado.'},400);q=q.startAfter(doc);}
  const snap=await q.get(),rows=snap.docs.slice(0,50);
  return reply({items:rows.map(d=>({id:d.id,action:String(d.get('action')??''),resource:String(d.get('resource')??''),actor:String(d.get('actorUid')??''),createdAt:d.get('createdAt')?.toDate?.()?.toISOString?.()??null})),nextCursor:snap.size>50?rows[rows.length-1].id:null});
 }catch{return reply({error:'Auditoria indisponível.'},503);}
}
