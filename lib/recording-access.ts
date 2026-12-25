import 'server-only';
import type {DocumentData,DocumentSnapshot} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {recordingId,roomId} from '@/lib/recording-policy';
export async function recordingSession(id:unknown,room?:unknown){
 if(!recordingId(id)||room!==undefined&&!roomId(room))return null;
 const doc=await adminDb().collection('hub_live_sessions').doc(id).get();
 if(!doc.exists||!roomId(doc.get('room'))||room!==undefined&&doc.get('room')!==room)return null;
 return doc;
}
export async function sessionRegistered(session:DocumentSnapshot<DocumentData>,uid:string){
 const announcement=session.get('announcementId');
 if(announcement&&!recordingId(announcement))return false;
 const ref=announcement?adminDb().collection('hub_enrollments').doc(announcement+'_'+uid):
  adminDb().collection('hub_live_registrations').doc(session.id+'_'+uid);
 return (await ref.get()).get('status')==='registered';
}
export function sessionOpen(session:DocumentSnapshot<DocumentData>,now=Date.now()){
 const start=Date.parse(String(session.get('start'))),end=Date.parse(String(session.get('end')));
 return session.get('status')==='scheduled'&&Number.isFinite(start)&&Number.isFinite(end)&&now>=start-15*60000&&now<end;
}
