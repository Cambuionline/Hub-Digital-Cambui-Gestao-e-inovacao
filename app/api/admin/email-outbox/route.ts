import {NextRequest,NextResponse} from 'next/server';
import {FieldValue} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireSuperadmin} from '@/lib/admin-guard';
import {canRetryOutbox,providerFailureStatus} from '@/lib/outbox-policy';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function idFrom(req:NextRequest){
 if(Number(req.headers.get('content-length')??0)>500)return null;
 const raw=await req.text();if(raw.length>500)return null;
 try{const p=JSON.parse(raw) as {id?:unknown};return typeof p?.id==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(p.id)?p.id:null;}catch{return null;}
}
export async function GET(req:NextRequest){
 try{
  if(!await requireSuperadmin(req))return reply({error:'Acesso restrito'},403);
  const snap=await adminDb().collection('hub_email_outbox').orderBy('createdAt','desc').limit(100).get();
  return reply({items:snap.docs.map(d=>({id:d.id,status:d.get('status'),kind:d.get('kind'),to:d.get('to'),subject:d.get('subject'),attempts:d.get('attempts')??0,error:d.get('error')?'Falha registrada no processamento':null}))});
 }catch{return reply({error:'Falha na consulta'},503);}
}
/** Requeue only a confirmed failure. Sending remains a separate explicit action. */
export async function PATCH(req:NextRequest){
 try{
  const admin=await requireSuperadmin(req);if(!admin)return reply({error:'Acesso restrito'},403);
  const id=await idFrom(req);if(!id)return reply({error:'Identificador inválido'},400);
  const ref=adminDb().collection('hub_email_outbox').doc(id);
  const result=await adminDb().runTransaction(async tx=>{
   const doc=await tx.get(ref);if(!doc.exists||!canRetryOutbox(doc.get('status'),doc.get('attempts')))return false;
   tx.update(ref,{status:'pending',error:FieldValue.delete(),requeuedAt:FieldValue.serverTimestamp(),requeuedBy:admin.uid});return true;
  });
  return result?reply({ok:true,status:'pending'}):reply({error:'Mensagem não elegível para nova tentativa'},409);
 }catch{return reply({error:'Não foi possível recolocar a mensagem na fila'},503);}
}
export async function POST(req:NextRequest){
 try{
  if(!await requireSuperadmin(req))return reply({error:'Acesso restrito'},403);
  const apiKey=process.env.RESEND_API_KEY,from=process.env.HUB_EMAIL_FROM;
  if(!apiKey||!from)return reply({error:'Envio de e-mails não configurado'},503);
  const id=await idFrom(req);if(!id)return reply({error:'Identificador inválido'},400);
  const ref=adminDb().collection('hub_email_outbox').doc(id);
  const message=await adminDb().runTransaction(async tx=>{
   const doc=await tx.get(ref),attempts=doc.get('attempts')??0,to=doc.get('to'),subject=doc.get('subject'),text=doc.get('text');
   if(!doc.exists||doc.get('status')!=='pending'||!Number.isSafeInteger(attempts)||attempts<0||attempts>=3||typeof to!=='string'||to.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)||typeof subject!=='string'||/[\r\n]/.test(subject)||subject.length>250||typeof text!=='string'||text.length>10000)return null;
   tx.update(ref,{status:'sending',attempts:attempts+1,processingAt:FieldValue.serverTimestamp()});return {to,subject,text};
  });
  if(!message)return reply({error:'Mensagem não está pronta para envio'},409);
  try{
   const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':id},body:JSON.stringify({from,to:[message.to],subject:message.subject,text:message.text})});
   if(!response.ok){const status=providerFailureStatus(response.status);await ref.update({status,error:'Provedor HTTP '+response.status,failedAt:FieldValue.serverTimestamp()});return reply({error:status==='unknown'?'Resultado incerto. Confira o provedor antes de repetir.':'Provedor recusou o envio'},502);}
   const sent=await response.json() as {id?:string};
   await ref.update({status:'sent',providerId:sent.id??null,sentAt:FieldValue.serverTimestamp(),error:FieldValue.delete()});
   return reply({ok:true,status:'sent'});
  }catch{
   try{await adminDb().runTransaction(async tx=>{const d=await tx.get(ref);if(d.get('status')==='sending')tx.update(ref,{status:'unknown',error:'Resultado de envio incerto'});});}catch{/* A revisão manual deve conferir mensagens presas em sending. */}
   return reply({error:'Resultado incerto. Confira o provedor antes de repetir.'},503);
  }
 }catch{return reply({error:'Não foi possível processar a mensagem'},503);}
}
