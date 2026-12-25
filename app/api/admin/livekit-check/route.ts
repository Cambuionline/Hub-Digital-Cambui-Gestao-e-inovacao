import {NextRequest,NextResponse} from 'next/server';
import {RoomServiceClient} from 'livekit-server-sdk';
import {randomUUID} from 'node:crypto';
import {requireSuperadmin} from '@/lib/admin-guard';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:NextRequest){
 try{
  if(!await requireSuperadmin(req))return reply({error:'Acesso restrito'},403);
  const key=process.env.LIVEKIT_API_KEY,secret=process.env.LIVEKIT_API_SECRET;
  let url:URL;try{url=new URL(process.env.LIVEKIT_URL??'');}catch{return reply({status:'unconfigured'});}
  if(url.protocol!=='wss:'||url.username||url.password||url.search||url.hash||!key||!secret)return reply({status:'unconfigured'});
  url.protocol='https:';
  try{
   const client=new RoomServiceClient(url.toString(),key,secret,{requestTimeout:8,failover:false});
   await client.listRooms(['hub-probe-'+randomUUID()]);
   return reply({status:'api_verified',checkedAt:new Date().toISOString()});
  }catch{return reply({status:'unreachable',error:'A API LiveKit não confirmou a conexão autenticada.'},503);}
 }catch{return reply({error:'Consulta indisponível'},503);}
}
