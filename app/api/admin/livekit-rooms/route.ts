import {NextRequest,NextResponse} from 'next/server';
import {requireSuperadmin} from '@/lib/admin-guard';
import {adminDb} from '@/lib/firestore-admin';
import {hubRoomId,liveRoomName} from '@/lib/hub-rooms';
import {provisionLiveRoom} from '@/lib/livekit-room-provision';
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export const runtime='nodejs';
export async function POST(req:NextRequest){
 try{
  if(!await requireSuperadmin(req))return reply({error:'Acesso restrito'},403);
  const {room,id}=await req.json() as {room?:string;id?:string};
  if(!hubRoomId(room)||typeof id!=='string'||!/^[A-Za-z0-9_-]{1,150}$/.test(id))return reply({error:'Sala inválida'},400);
  const session=await adminDb().collection('hub_live_sessions').doc(id).get();
  if(!session.exists||session.get('room')!==room||session.get('status')!=='scheduled'||Date.parse(session.get('end')??'')<=Date.now())return reply({error:'Reserva indisponível'},404);
  const status=await provisionLiveRoom(room,id);
  return reply({status,roomName:liveRoomName(room,id)},status==='created'?200:503);
 }catch{return reply({error:'Não foi possível verificar o vínculo LiveKit'},503);}
}
