import {NextRequest,NextResponse} from 'next/server';
import {FieldValue} from 'firebase-admin/firestore';
import {requireSuperadmin} from '@/lib/admin-guard';
import {adminDb} from '@/lib/firestore-admin';
import {HUB_ROOMS,roomAnnouncement} from '@/lib/hub-rooms';
export const runtime='nodejs';
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
type Slot={id:string;title:string;kind:string;start:string;end:string;status:string;capacity?:number|null;announcementId?:string};
/** Link upcoming legacy reservations without replacing or losing registrations. */
export async function POST(req:NextRequest){
 try{
  const admin=await requireSuperadmin(req);if(!admin)return reply({error:'Acesso restrito'},403);
  const db=adminDb();let linked=0;const skipped:string[]=[];
  for(const room of HUB_ROOMS){
   const roomRef=db.collection('hub_live_rooms').doc(room.id);
   const snapshot=await roomRef.get();
   const candidates=((snapshot.get('sessions')??[]) as Slot[]).filter(s=>s.status==='scheduled'&&!s.announcementId&&Date.parse(s.end)>Date.now());
   for(const candidate of candidates){
    if(!/^[A-Za-z0-9_-]{1,150}$/.test(candidate.id)){skipped.push(candidate.id);continue;}
    const changed=await db.runTransaction(async tx=>{
     const sessionRef=db.collection('hub_live_sessions').doc(candidate.id);
     const [roomDoc,session]=await Promise.all([tx.get(roomRef),tx.get(sessionRef)]);
     const slots=(roomDoc.get('sessions')??[]) as Slot[];
     const slot=slots.find(s=>s.id===candidate.id&&s.status==='scheduled');
     if(!slot||!session.exists||session.get('room')!==room.id||session.get('status')!=='scheduled'||slot.announcementId)return false;
     const linkedId=session.get('announcementId');
     if(linkedId){
      if(typeof linkedId!=='string'||!/^[A-Za-z0-9_-]{1,150}$/.test(linkedId))throw Error('REVIEW');
      const existing=await tx.get(db.collection('hub_announcements').doc(linkedId));
      if(!existing.exists||existing.get('sessionId')!==slot.id||existing.get('room')!==room.id||existing.get('status')!=='published')throw Error('REVIEW');
      tx.update(roomRef,{sessions:slots.map(s=>s.id===slot.id?{...s,announcementId:linkedId}:s),updatedAt:FieldValue.serverTimestamp()});
      return true;
     }
     const announcementRef=db.collection('hub_announcements').doc('room-'+candidate.id);
     const [existing,registrations]=await Promise.all([tx.get(announcementRef),tx.get(db.collection('hub_live_registrations').where('sessionId','==',candidate.id).limit(401))]);
     if(existing.exists||registrations.size>400)throw Error('REVIEW');
     const active=registrations.docs.filter(d=>d.get('status')==='registered');
     if(active.some(d=>typeof d.get('uid')!=='string'||!/^[A-Za-z0-9_-]{1,150}$/.test(d.get('uid'))))throw Error('REVIEW');
     const enrollmentRefs=active.map(d=>db.collection('hub_enrollments').doc(announcementRef.id+'_'+d.get('uid')));
     const prior=await Promise.all(enrollmentRefs.map(ref=>tx.get(ref)));
     if(prior.some(d=>d.exists))throw Error('REVIEW');
     for(let i=0;i<active.length;i++)tx.create(enrollmentRefs[i],{announcementId:announcementRef.id,userUid:active[i].get('uid'),status:'registered',attendance:'pending',registeredAt:active[i].get('createdAt')??FieldValue.serverTimestamp()});
     tx.create(announcementRef,{...roomAnnouncement(room.id,slot.id,slot.title,slot.kind,slot.start,slot.end,slot.capacity??null),registeredCount:active.length,createdBy:admin.uid,createdAt:FieldValue.serverTimestamp()});
     tx.update(sessionRef,{announcementId:announcementRef.id,registeredCount:active.length});
     tx.update(roomRef,{sessions:slots.map(s=>s.id===slot.id?{...s,announcementId:announcementRef.id}:s),updatedAt:FieldValue.serverTimestamp()});
     return true;
    }).catch(e=>{if(e instanceof Error&&e.message==='REVIEW'){skipped.push(candidate.id);return false;}throw e;});
    if(changed)linked++;
   }
  }
  return reply({ok:true,linked,skipped});
 }catch{return reply({error:'Sincronização interrompida. Pode ser repetida com segurança.'},503);}
}
