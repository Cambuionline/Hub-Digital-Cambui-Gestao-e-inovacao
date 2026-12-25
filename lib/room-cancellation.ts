import 'server-only';
import {FieldValue} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {hubRoomId} from '@/lib/hub-rooms';
import {closeLiveRoom} from '@/lib/livekit-room-provision';
type Slot={id:string;status:string};
/** Cancel the reservation and its agenda entry in one transaction. */
export async function cancelRoomReservation(room:string,id:string,uid:string,expectedAnnouncement?:string){
 if(!hubRoomId(room)||!/^[A-Za-z0-9_-]{1,150}$/.test(id))throw Error('NOT_FOUND');
 const db=adminDb(),roomRef=db.collection('hub_live_rooms').doc(room),sessionRef=db.collection('hub_live_sessions').doc(id);
 await db.runTransaction(async tx=>{
  const [roomDoc,session]=await Promise.all([tx.get(roomRef),tx.get(sessionRef)]);
  const slots=(roomDoc.get('sessions')??[]) as Slot[];
  if(!session.exists||session.get('room')!==room||session.get('status')!=='scheduled'||!slots.some(s=>s.id===id&&s.status==='scheduled'))throw Error('NOT_FOUND');
  const announcement=session.get('announcementId');
  if(expectedAnnouncement&&announcement!==expectedAnnouncement)throw Error('NOT_FOUND');
  const announcementRef=typeof announcement==='string'?db.collection('hub_announcements').doc(announcement):null;
  const announcementDoc=announcementRef?await tx.get(announcementRef):null;
  tx.update(roomRef,{sessions:slots.map(s=>s.id===id?{...s,status:'cancelled'}:s),updatedAt:FieldValue.serverTimestamp()});
  tx.update(sessionRef,{status:'cancelled',cancelledBy:uid,cancelledAt:FieldValue.serverTimestamp(),livekitClosurePending:true});
  if(announcementRef&&announcementDoc?.exists)tx.update(announcementRef,{status:'cancelled',cancelledAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});
 });
 const livekit=await closeLiveRoom(room,id);
 await sessionRef.update({livekitClosurePending:livekit==='pending',...(livekit==='closed'?{livekitClosedAt:FieldValue.serverTimestamp()}:{})});
 return livekit;
}
/** Keep editable titles consistent with the reservation; scheduling remains fixed. */
export async function updateRoomAnnouncement(announcementId:string,room:string,id:string,title:string,description:string,uid:string){
 if(!hubRoomId(room)||!/^[A-Za-z0-9_-]{1,150}$/.test(id))throw Error('NOT_FOUND');
 const db=adminDb(),roomRef=db.collection('hub_live_rooms').doc(room),sessionRef=db.collection('hub_live_sessions').doc(id),announcementRef=db.collection('hub_announcements').doc(announcementId);
 await db.runTransaction(async tx=>{
  const [roomDoc,session,announcement]=await Promise.all([tx.get(roomRef),tx.get(sessionRef),tx.get(announcementRef)]);
  const slots=(roomDoc.get('sessions')??[]) as Slot[];
  if(!session.exists||session.get('room')!==room||session.get('announcementId')!==announcementId||session.get('status')!=='scheduled'||!announcement.exists||announcement.get('status')!=='published'||!slots.some(s=>s.id===id&&s.status==='scheduled'))throw Error('NOT_FOUND');
  tx.update(roomRef,{sessions:slots.map(s=>s.id===id?{...s,title}:s),updatedAt:FieldValue.serverTimestamp()});
  tx.update(sessionRef,{title,updatedBy:uid,updatedAt:FieldValue.serverTimestamp()});
  tx.update(announcementRef,{title,description,updatedBy:uid,updatedAt:FieldValue.serverTimestamp()});
 });
}
