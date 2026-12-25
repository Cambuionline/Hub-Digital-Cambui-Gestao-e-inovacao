import {NextRequest,NextResponse} from 'next/server';
import {FieldPath,FieldValue} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember} from '@/lib/approved-member';
import {requireSuperadmin,requireRecentSuperadmin} from '@/lib/admin-guard';
import {jsonObject} from '@/lib/json-body';
import {BodyTooLarge} from '@/lib/limited-body';
import {consumeWriteRate} from '@/lib/write-rate';
import {recordingStorage} from '@/lib/recording-storage';
import {recordingSession,sessionRegistered,sessionOpen} from '@/lib/recording-access';
import {MAX_RECORDING_BYTES,recordingMime,recordingId,recordingObject,recordingSignatureValid,canViewRecording} from '@/lib/recording-policy';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const unavailable=()=>reply({error:'Armazenamento privado de gravações ainda não configurado.'},503);
function card(id:string,d:FirebaseFirestore.DocumentData){
 return {id,sessionId:d.sessionId,room:d.room,title:d.title,status:d.status,visibility:d.visibility,
  mime:d.mime,bytes:d.bytes??null,createdAt:d.createdAt?.toDate?.()?.toISOString?.()??null};
}
export async function GET(req:NextRequest){
 try{
  const member=await requireApprovedMember(req);if(!member)return reply({error:'Acesso restrito'},403);
  const admin=await requireSuperadmin(req),p=req.nextUrl.searchParams,sessionId=p.get('sessionId');
  if(p.get('live')==='1'){
   const session=await recordingSession(sessionId,p.get('room'));
   if(!session||(!admin&&!await sessionRegistered(session,member.uid)))return reply({error:'Acesso negado'},403);
   const lease=await adminDb().collection('hub_recording_presence').doc(session.id).get();
   return reply({active:Number(lease.get('until')??0)>Date.now()});
  }
  if(sessionId!==null){
   if(!admin)return reply({error:'Acesso restrito'},403);
   const session=await recordingSession(sessionId,p.get('room')??undefined);
   if(!session)return reply({error:'Sessão não encontrada'},404);
   const docs=await adminDb().collection('hub_recordings').where('sessionId','==',session.id).limit(100).get();
   return reply({items:docs.docs.map(d=>card(d.id,d.data())),storageConfigured:!!recordingStorage()});
  }
  const cursor=p.get('cursor');if(cursor!==null&&!recordingId(cursor))return reply({error:'Cursor inválido'},400);
  let query=adminDb().collection('hub_recordings').orderBy('createdAt','desc').orderBy(FieldPath.documentId(),'desc').limit(50);
  if(cursor){const doc=await adminDb().collection('hub_recordings').doc(cursor).get();if(!doc.exists)return reply({error:'Cursor inválido'},400);query=query.startAfter(doc);}
  const docs=await query.get(),items=[];
  for(const d of docs.docs){
   const data=d.data();if(data.status!=='published')continue;
   const session=await recordingSession(data.sessionId,data.room);if(!session)continue;
   const registered=!admin&&data.visibility!=='hub'?await sessionRegistered(session,member.uid):false;
   if(canViewRecording({approved:true,published:true,admin:!!admin,visibility:data.visibility,registered}))items.push(card(d.id,data));
  }
  return reply({items,nextCursor:docs.size===50?docs.docs[docs.size-1].id:null});
 }catch{return reply({error:'Falha ao consultar gravações'},503);}
}
export async function POST(req:NextRequest){
 try{
  const admin=await requireSuperadmin(req);if(!admin)return reply({error:'Acesso restrito ao gestor'},403);
  const body=await jsonObject(req,3000),action=body.action;
  const session=await recordingSession(body.sessionId,body.room);
  if(!session)return reply({error:'Sessão não encontrada'},404);
  const db=adminDb();
  if(action==='start'||action==='heartbeat'||action==='stop'){
   const ref=db.collection('hub_recording_presence').doc(session.id);
   if(action!=='stop'&&!sessionOpen(session))return reply({error:'Sessão fora do horário'},403);
   if(action==='start'&&body.consent!==true)return reply({error:'Confirme o aviso aos participantes'},400);
   await db.runTransaction(async tx=>{
    const old=await tx.get(ref),active=Number(old.get('until')??0)>Date.now();
    if(active&&old.get('uid')!==admin.uid)throw Error('BUSY');
    if(action==='heartbeat'&&(!active||old.get('uid')!==admin.uid))throw Error('LEASE');
    tx.set(ref,{uid:admin.uid,until:action==='stop'?0:Date.now()+90000,updatedAt:FieldValue.serverTimestamp()});
   });
   return reply({ok:true});
  }
  if(action==='init'){
   if(body.consent!==true||!recordingMime(body.mime))return reply({error:'Formato ou confirmação inválidos'},400);
   const bucket=recordingStorage();if(!bucket)return unavailable();
   const ref=db.collection('hub_recordings').doc(),object=recordingObject(session.id,ref.id,body.mime);
   const [policy]=await bucket.file(object).generateSignedPostPolicyV4({
    expires:Date.now()+10*60000,fields:{'Content-Type':body.mime},
    conditions:[['content-length-range',1,MAX_RECORDING_BYTES]]
   });
   await db.runTransaction(async tx=>{
    await consumeWriteRate(tx,db,admin.uid,'recording_init',20,3600000);
    tx.create(ref,{sessionId:session.id,room:session.get('room'),title:String(session.get('title')??'Atividade').slice(0,120),
     mime:body.mime,status:'uploading',visibility:'enrolled',createdBy:admin.uid,createdAt:FieldValue.serverTimestamp(),consentAt:FieldValue.serverTimestamp()});
   });
   return reply({id:ref.id,upload:policy},201);
  }
  if(!recordingId(body.id))return reply({error:'Gravação inválida'},400);
  const ref=db.collection('hub_recordings').doc(body.id),doc=await ref.get(),data=doc.data();
  if(!data||data.sessionId!==session.id||data.room!==session.get('room')||!recordingMime(data.mime))return reply({error:'Gravação não encontrada'},404);
  if(action==='finalize'){
   if(data.createdBy!==admin.uid||data.status!=='uploading')return reply({error:'Estado inválido'},409);
   const bucket=recordingStorage();if(!bucket)return unavailable();
   const file=bucket.file(recordingObject(session.id,ref.id,data.mime)),[meta]=await file.getMetadata();
   const size=Number(meta.size),generation=String(meta.generation??'');
   if(!Number.isSafeInteger(size)||size<1||size>MAX_RECORDING_BYTES||meta.contentType!==data.mime||!/^\d+$/.test(generation))
    return reply({error:'Arquivo inválido'},400);
   const pinned=bucket.file(recordingObject(session.id,ref.id,data.mime),{generation});
   const chunks:Buffer[]=[];
   for await(const chunk of pinned.createReadStream({start:0,end:15,validation:false}))chunks.push(Buffer.from(chunk));
   if(!recordingSignatureValid(Buffer.concat(chunks),data.mime))return reply({error:'Conteúdo de vídeo inválido'},400);
   await ref.update({status:'draft',bytes:size,generation,finalizedAt:FieldValue.serverTimestamp()});
   return reply({ok:true});
  }
  if(action==='publish'||action==='withdraw'){
   if(!await requireRecentSuperadmin(req))return reply({error:'Entre novamente para confirmar a identidade'},403);
   if(action==='publish'&&(data.status!=='draft'||!/^\d+$/.test(String(data.generation??''))||
     !Number.isSafeInteger(data.bytes)||data.bytes<1||data.bytes>MAX_RECORDING_BYTES||body.reviewed!==true||!['enrolled','hub'].includes(String(body.visibility))))
    return reply({error:'Revise o vídeo e confirme o público'},400);
   if(action==='withdraw'&&data.status!=='published')return reply({error:'Estado inválido'},409);
   await db.runTransaction(async tx=>{
    const latest=await tx.get(ref);
    if(latest.get('status')!==data.status)throw Error('STATE');
    tx.update(ref,action==='publish'?{status:'published',visibility:body.visibility,publishedAt:FieldValue.serverTimestamp(),publishedBy:admin.uid}:
     {status:'draft',withdrawnAt:FieldValue.serverTimestamp()});
    tx.create(db.collection('auditLogs').doc(),{actorUid:admin.uid,action:'recording.'+action,resource:'hub_recordings/'+ref.id,createdAt:FieldValue.serverTimestamp()});
   });
   return reply({ok:true});
  }
  return reply({error:'Ação inválida'},400);
 }catch(e){
  if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);
  if(e instanceof SyntaxError)return reply({error:'JSON inválido'},400);
  if(e instanceof Error&&['BUSY','LEASE','STATE','RATE_LIMIT'].includes(e.message))return reply({error:'Operação em andamento ou limite atingido'},409);
  return reply({error:'Não foi possível concluir a operação de gravação'},503);
 }
}
