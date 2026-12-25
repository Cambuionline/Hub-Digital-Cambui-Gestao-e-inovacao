import {NextRequest,NextResponse} from 'next/server';
import {adminDb} from '@/lib/firestore-admin';
import {requireMember} from '@/lib/member-guard';
import {FieldValue,FieldPath} from 'firebase-admin/firestore';
import {adminAuth} from '@/lib/firebase-admin';
import {activeAdministrator} from '@/lib/member-network';
import {BodyTooLarge} from '@/lib/limited-body';
import {jsonObject} from '@/lib/json-body';
import {consumeWriteRate} from '@/lib/write-rate';
export const runtime='nodejs';
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(value);
export async function GET(req:NextRequest){try{const member=await requireMember(req);if(!member)return reply({error:'Acesso restrito'},401);const cursor=req.nextUrl.searchParams.get('cursor');if(cursor&&(cursor.length>150||!/^[A-Za-z0-9_-]+$/.test(cursor)))return reply({error:'Cursor inválido'},400);let query=adminDb().collection('hub_admin_messages').where('recipientUid','==',member.uid).orderBy(FieldPath.documentId()).limit(101);if(cursor)query=query.startAfter(cursor);const snap=await query.get();const page=snap.docs.slice(0,100);const nextCursor=snap.size>100?page[page.length-1].id:null;return reply({items:page.map(d=>({id:d.id,subject:d.get('subject')??'',text:d.get('text')??'',createdAt:d.get('createdAt')?.toDate?.()?.toISOString?.()??null,readAt:d.get('readAt')?.toDate?.()?.toISOString?.()??null,direction:d.get('direction')==='member_to_admin'?'member_to_admin':'admin_to_member'} )).sort((a,b)=>(b.createdAt??'').localeCompare(a.createdAt??'')),truncated:!!nextCursor,nextCursor})}catch(e){console.error('member manager inbox',e);return reply({error:'Falha ao consultar mensagens do gestor'},503)}}

export async function PATCH(req:NextRequest){
 try{
  const member=await requireMember(req);if(!member)return reply({error:'Acesso restrito'},401);
  const body=await jsonObject(req,1000);if(!validId(body.id))return reply({error:'Identificador inválido'},400);
  const ref=adminDb().collection('hub_admin_messages').doc(body.id);
  const status=await adminDb().runTransaction(async tx=>{
   const doc=await tx.get(ref);
   if(!doc.exists||doc.get('recipientUid')!==member.uid||doc.get('direction')!=='admin_to_member')return 'FORBIDDEN';
   if(doc.get('readAt'))return 'ALREADY';
   tx.update(ref,{readAt:FieldValue.serverTimestamp()});return 'READ';
  });
  return status==='FORBIDDEN'?reply({error:'Mensagem indisponível'},404):reply({ok:true,status});
 }catch(e){
  if(e instanceof BodyTooLarge)return reply({error:'Dados excedem o limite'},413);
  if(e instanceof SyntaxError)return reply({error:'JSON inválido'},400);
  return reply({error:'Falha ao registrar leitura'},503);
 }
}
export async function POST(req:NextRequest){
 try{
  const member=await requireMember(req);if(!member)return reply({error:'Acesso restrito'},401);
  const body=await jsonObject(req,6000);
  if((body.parentId!==undefined&&!validId(body.parentId))||typeof body.text!=='string'||!body.text.trim()||body.text.trim().length>1200)
   return reply({error:'Mensagem inválida'},400);
  const db=adminDb();let adminUid:unknown;
  if(body.parentId){
   const parent=await db.collection('hub_admin_messages').doc(String(body.parentId)).get();
   if(!parent.exists||parent.get('recipientUid')!==member.uid||!['member_to_admin','admin_to_member'].includes(parent.get('direction')))
    return reply({error:'Conversa não encontrada'},404);
   adminUid=parent.get('adminUid');
  }else{
   const manager=await adminAuth().getUserByEmail(process.env.HUB_MANAGER_EMAIL||'admcambuionline@gmail.com');adminUid=manager.uid;
  }
  if(!validId(adminUid)||adminUid===member.uid||!await activeAdministrator(adminUid))return reply({error:'Gestor indisponível'},409);
  const text=body.text.trim(),ref=db.collection('hub_admin_messages').doc();
  await db.runTransaction(async tx=>{
   await consumeWriteRate(tx,db,member.uid,'manager_message',30,60000);
   tx.create(ref,{recipientUid:member.uid,adminUid,senderUid:member.uid,direction:'member_to_admin',parentId:body.parentId??null,subject:'Resposta ao gestor',text,createdAt:FieldValue.serverTimestamp()});
  });
  return reply({ok:true,id:ref.id},201);
 }catch(e){
  if(e instanceof BodyTooLarge)return reply({error:'Mensagem muito grande'},413);
  if(e instanceof SyntaxError)return reply({error:'JSON inválido'},400);
  if(e instanceof Error&&e.message==='RATE_LIMIT')return reply({error:'Limite temporário de mensagens atingido'},429);
  return reply({error:'Não foi possível enviar resposta'},503);
 }
}
