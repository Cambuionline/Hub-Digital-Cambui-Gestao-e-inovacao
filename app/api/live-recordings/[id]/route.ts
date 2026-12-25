import {NextRequest,NextResponse} from 'next/server';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember} from '@/lib/approved-member';
import {requireSuperadmin} from '@/lib/admin-guard';
import {recordingStorage} from '@/lib/recording-storage';
import {recordingSession,sessionRegistered} from '@/lib/recording-access';
import {recordingId,recordingMime,recordingObject,canViewRecording} from '@/lib/recording-policy';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{
  const member=await requireApprovedMember(req);if(!member)return reply({error:'Acesso restrito'},403);
  const {id}=await params;if(!recordingId(id))return reply({error:'Gravação indisponível'},404);
  const doc=await adminDb().collection('hub_recordings').doc(id).get(),data=doc.data();
  if(!data||!recordingMime(data.mime)||!/^\d+$/.test(String(data.generation??'')))return reply({error:'Gravação indisponível'},404);
  const session=await recordingSession(data.sessionId,data.room);if(!session)return reply({error:'Gravação indisponível'},404);
  const admin=await requireSuperadmin(req);
  const preview=!!admin&&req.nextUrl.searchParams.get('preview')==='1'&&data.status==='draft';
  const registered=!admin&&data.visibility!=='hub'?await sessionRegistered(session,member.uid):false;
  if(!preview&&!canViewRecording({approved:true,published:data.status==='published',admin:!!admin,visibility:data.visibility,registered}))
   return reply({error:'Acesso negado'},403);
  const bucket=recordingStorage();if(!bucket)return reply({error:'Armazenamento indisponível'},503);
  const file=bucket.file(recordingObject(session.id,id,data.mime),{generation:String(data.generation)});
  const [url]=await file.getSignedUrl({version:'v4',action:'read',expires:Date.now()+60*60000,
   queryParams:{generation:String(data.generation)},responseType:data.mime});
  return reply({url});
 }catch{return reply({error:'Não foi possível abrir a gravação'},503);}
}
