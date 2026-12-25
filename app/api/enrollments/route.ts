import {NextRequest,NextResponse} from 'next/server';
import {FieldValue} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {enqueueEnrollmentEmail} from '@/lib/enrollment-email';
import {businessDate} from '@/lib/business-date';
export const runtime='nodejs';
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
const valid=(id:unknown):id is string=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(id);
async function input(req:NextRequest):Promise<unknown>{
 if(Number(req.headers.get('content-length')??0)>500)return null;
 const raw=await req.text();if(raw.length>500)return null;
 try{return JSON.parse(raw);}catch{return null;}
}
function idFrom(body:unknown){return body&&typeof body==='object'&&!Array.isArray(body)?(body as Record<string,unknown>).announcementId:null;}
export async function GET(req:NextRequest){
 try{
  const user=await requireMember(req);if(!user)return reply({error:'Faça login'},401);
  const snap=await adminDb().collection('hub_enrollments').where('userUid','==',user.uid).limit(200).get();
  return reply({items:snap.docs.map(d=>({announcementId:d.get('announcementId'),status:d.get('status')}))});
 }catch{return reply({error:'Não foi possível consultar inscrições'},503);}
}
export async function POST(req:NextRequest){
 try{
  const user=await requireMember(req);if(!user)return reply({error:'Faça login'},401);
  const announcementId=idFrom(await input(req));if(!valid(announcementId))return reply({error:'Publicação inválida'},400);
  const db=adminDb(),ref=db.collection('hub_enrollments').doc(announcementId+'_'+user.uid),announcement=db.collection('hub_announcements').doc(announcementId);
  const result=await db.runTransaction(async tx=>{
   const [a,existing]=await Promise.all([tx.get(announcement),tx.get(ref)]);
   if(!a.exists||a.get('status')!=='published'||a.get('kind')==='opportunity')return 'NOT_FOUND';
   const end=a.get('endDate');if(typeof end==='string'&&end<businessDate())return 'EXPIRED';
   if(existing.exists&&['registered','waitlisted'].includes(existing.get('status')))return 'DUPLICATE';
   const capacity=a.get('capacity'),limited=typeof capacity==='number'&&capacity>0;
   const registeredCount=Number(a.get('registeredCount')??0),waitlistCount=Number(a.get('waitlistCount')??0);
   if(!Number.isSafeInteger(registeredCount)||registeredCount<0||!Number.isSafeInteger(waitlistCount)||waitlistCount<0)return 'CONFLICT';
   const status=limited&&registeredCount>=capacity?'waitlisted':'registered';
   tx.set(ref,{announcementId,userUid:user.uid,userEmail:user.email,status,attendance:'pending',registeredAt:FieldValue.serverTimestamp()},{merge:true});
   tx.update(announcement,status==='waitlisted'?{waitlistCount:waitlistCount+1}:{registeredCount:registeredCount+1});
   enqueueEnrollmentEmail(tx,{kind:status,announcementId,userUid:user.uid,email:user.email,title:a.get('title')});
   return status;
  });
  if(result!=='registered'&&result!=='waitlisted')return reply({error:result==='DUPLICATE'?'Inscrição ou espera já registrada':result==='EXPIRED'?'O período do evento ou curso terminou':result==='CONFLICT'?'Contagens inconsistentes':'Publicação indisponível para inscrição'},result==='NOT_FOUND'?404:409);
  return reply({ok:true,announcementId,status:result},201);
 }catch{return reply({error:'Não foi possível registrar a inscrição'},503);}
}
export async function DELETE(req:NextRequest){
 try{
  const user=await requireMember(req);if(!user)return reply({error:'Faça login'},401);
  const announcementId=idFrom(await input(req));if(!valid(announcementId))return reply({error:'Publicação inválida'},400);
  const db=adminDb(),ref=db.collection('hub_enrollments').doc(announcementId+'_'+user.uid),announcement=db.collection('hub_announcements').doc(announcementId);
  const result=await db.runTransaction(async tx=>{
   const [old,a]=await Promise.all([tx.get(ref),tx.get(announcement)]);
   if(!old.exists||old.get('userUid')!==user.uid)return 'NOT_FOUND';
   const status=old.get('status');if(!['registered','waitlisted'].includes(status))return 'CANCELLED';
   const key=status==='registered'?'registeredCount':'waitlistCount',count=Number(a.get(key)??0);
   if(a.exists&&(!Number.isSafeInteger(count)||count<1))return 'CONFLICT';
   tx.update(ref,{status:'cancelled',cancelledAt:FieldValue.serverTimestamp()});
   if(a.exists)tx.update(announcement,{[key]:count-1});
   enqueueEnrollmentEmail(tx,{kind:'cancelled',announcementId,userUid:user.uid,email:user.email,title:a.exists?a.get('title'):undefined});
   return 'OK';
  });
  if(result!=='OK')return reply({error:result==='NOT_FOUND'?'Inscrição não encontrada':result==='CONFLICT'?'Contagem inconsistente':'Inscrição já cancelada'},409);
  return reply({ok:true,status:'cancelled'});
 }catch{return reply({error:'Não foi possível cancelar a inscrição'},503);}
}
