import {NextRequest,NextResponse} from 'next/server';
import {FieldValue} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {hubRoomId} from '@/lib/hub-rooms';
import {closeLiveRoom} from '@/lib/livekit-room-provision';
export const runtime='nodejs';
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
/** Invoke with the existing authorized scheduler. No scheduler is provisioned here. */
export async function GET(req:NextRequest){
 const secret=process.env.CRON_SECRET;
 if(!secret||req.headers.get('authorization')!=='Bearer '+secret)return reply({error:'Não autorizado'},401);
 try{
  const db=adminDb(),now=new Date(),since=new Date(now.getTime()-86400000);
  const [ended,pending]=await Promise.all([
   db.collection('hub_live_sessions').where('end','>=',since.toISOString()).where('end','<=',now.toISOString()).limit(200).get(),
   db.collection('hub_live_sessions').where('livekitClosurePending','==',true).limit(100).get()
  ]);
  const docs=[...new Map([...ended.docs,...pending.docs].map(d=>[d.id,d])).values()];
  let closed=0,failed=0;
  for(let i=0;i<docs.length;i+=5){
   await Promise.all(docs.slice(i,i+5).map(async d=>{
    const room=d.get('room');
    if(!hubRoomId(room)||d.get('livekitClosedAt')||!['scheduled','cancelled'].includes(d.get('status')))return;
    const result=await closeLiveRoom(room,d.id);
    await d.ref.update(result==='closed'?{livekitClosedAt:FieldValue.serverTimestamp(),livekitClosurePending:false}:{livekitClosurePending:true});
    if(result==='closed')closed++;else failed++;
   }));
  }
  return reply({closed,failed,truncated:ended.size===200||pending.size===100});
 }catch{return reply({error:'Falha ao encerrar salas'},503);}
}
