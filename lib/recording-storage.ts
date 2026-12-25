import 'server-only';
import {getApps} from 'firebase-admin/app';
import {getStorage} from 'firebase-admin/storage';
import {adminDb} from '@/lib/firestore-admin';
export function recordingStorage(){
 const name=process.env.HUB_RECORDINGS_BUCKET?.trim();
 if(!name||!/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(name))return null;
 adminDb();
 const app=getApps().find(a=>a.name==='hub-admin');
 return app?getStorage(app).bucket(name):null;
}
