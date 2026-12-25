import {RoomServiceClient} from 'livekit-server-sdk';
import {liveRoomName} from './hub-rooms';
/** LiveKit rooms are ephemeral. The durable reservation retains the same name on reconnection. */
export async function provisionLiveRoom(room:string,session:string):Promise<'created'|'pending'>{
 const name=liveRoomName(room,session);
 const key=process.env.LIVEKIT_API_KEY,secret=process.env.LIVEKIT_API_SECRET;
 let url:URL;try{url=new URL(process.env.LIVEKIT_URL??'');}catch{return 'pending';}
 if(url.protocol!=='wss:'||url.username||url.password||url.search||url.hash||!key||!secret)return 'pending';
 url.protocol='https:';
 try{
  await new RoomServiceClient(url.toString(),key,secret,{requestTimeout:5,failover:false}).createRoom({name,emptyTimeout:300,departureTimeout:30});
  return 'created';
 }catch{return 'pending';}
}
/** Best effort after cancellation. A failed provider request must be reported. */
export async function closeLiveRoom(room:string,session:string):Promise<'closed'|'pending'>{
 const name=liveRoomName(room,session),key=process.env.LIVEKIT_API_KEY,secret=process.env.LIVEKIT_API_SECRET;
 let url:URL;try{url=new URL(process.env.LIVEKIT_URL??'');}catch{return 'pending';}
 if(url.protocol!=='wss:'||url.username||url.password||url.search||url.hash||!key||!secret)return 'pending';
 url.protocol='https:';
 try{
  const client=new RoomServiceClient(url.toString(),key,secret,{requestTimeout:5,failover:false});
  await client.deleteRoom(name);return 'closed';
 }catch(e){
  if(e&&typeof e==='object'&&'code' in e&&e.code==='not_found')return 'closed';
  return 'pending';
 }
}
