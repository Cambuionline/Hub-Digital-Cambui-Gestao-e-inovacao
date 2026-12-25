import {NextRequest,NextResponse} from 'next/server';
import {createHash,randomUUID,timingSafeEqual} from 'node:crypto';
import {FieldPath,FieldValue} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {hubRoomId} from '@/lib/hub-rooms';
import {closeLiveRoom} from '@/lib/livekit-room-provision';
export const runtime='nodejs';
export const maxDuration=240;
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
function authorized(value:string|null,secret:string|undefined){
 if(!secret||!value)return false;
 const hash=(s:string)=>createHash('sha256').update(s).digest();
 return timingSafeEqual(hash(value),hash('Bearer '+secret));
}
export async function GET(req:NextRequest){
 if(!authorized(req.headers.get('authorization'),process.env.CRON_SECRET))return reply({error:'Não autorizado'},401);
 if(req.nextUrl.searchParams.get('check')==='1')return reply({ok:true});
 const db=adminDb(),state=db.doc('hub_job_state/close-live-rooms'),owner=randomUUID();
 try{
  const cursor=await db.runTransaction(async tx=>{
   const old=await tx.get(state);
   if(Number(old.get('leaseUntil')??0)>Date.now())return null;
   tx.set(state,{owner,leaseUntil:Date.now()+300000},{merge:true});
   return {end:old.get('lastEnd') as unknown,id:old.get('lastId') as unknown};
  });
  if(!cursor)return reply({error:'Processamento em andamento'},409);
  try{
   let query=db.collection('hub_live_sessions').where('end','<=',new Date().toISOString())
    .orderBy('end').orderBy(FieldPath.documentId()).limit(50);
   if(typeof cursor.end==='string'&&typeof cursor.id==='string')query=query.startAfter(cursor.end,cursor.id);
   const [ended,pending]=await Promise.all([query.get(),
    db.collection('hub_live_sessions').where('livekitClosurePending','==',true).limit(50).get()]);
   const docs=[...new Map([...ended.docs,...pending.docs].map(d=>[d.id,d])).values()];
   let closed=0,failed=0;
   for(let i=0;i<docs.length;i+=5){
    await Promise.all(docs.slice(i,i+5).map(async d=>{
     const room=d.get('room'),end=Date.parse(String(d.get('end')));
     if(!hubRoomId(room)||d.get('livekitClosedAt')||!['scheduled','cancelled'].includes(d.get('status'))||
      (d.get('status')==='scheduled'&&(!Number.isFinite(end)||end>Date.now())))return;
     const result=await closeLiveRoom(room,d.id);
     await d.ref.update(result==='closed'?{livekitClosedAt:FieldValue.serverTimestamp(),livekitClosurePending:false}:{livekitClosurePending:true});
     if(result==='closed')closed++;else failed++;
    }));
   }
   const last=ended.docs.at(-1);
   if(last)await state.update({lastEnd:last.get('end'),lastId:last.id});
   return reply({closed,failed,more:ended.size===50||pending.size===50});
  }finally{
   await db.runTransaction(async tx=>{const s=await tx.get(state);if(s.get('owner')===owner)tx.update(state,{leaseUntil:0});});
  }
 }catch{return reply({error:'Falha ao encerrar salas'},503);}
}
