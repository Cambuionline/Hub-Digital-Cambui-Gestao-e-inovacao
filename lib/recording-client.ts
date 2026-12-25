'use client';
import type {User} from 'firebase/auth';
import {MAX_RECORDING_BYTES,recordingMime,type RecordingMime} from '@/lib/recording-policy';
export async function recordingRequest(user:User,body:object){
 const token=await user.getIdToken();
 const response=await fetch('/api/live-recordings',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json();
 if(!response.ok)throw Error(data.error??'Falha na operação de gravação');
 return data;
}
export async function uploadRecording(user:User,room:string,sessionId:string,file:Blob,consent:boolean){
 const mime=file.type.split(';')[0];
 if(!consent||!recordingMime(mime)||file.size<1||file.size>MAX_RECORDING_BYTES)throw Error('Selecione vídeo WebM ou MP4 de até 1 GB e confirme o consentimento.');
 const init=await recordingRequest(user,{action:'init',room,sessionId,mime,consent});
 const form=new FormData();
 for(const [key,value] of Object.entries(init.upload.fields))form.append(key,String(value));
 form.append('file',new Blob([file],{type:mime}),mime==='video/webm'?'gravacao.webm':'gravacao.mp4');
 const response=await fetch(init.upload.url,{method:'POST',body:form});
 if(!response.ok)throw Error('O armazenamento não confirmou o envio. Mantenha a cópia local.');
 await recordingRequest(user,{action:'finalize',room,sessionId,id:init.id});
 return init.id as string;
}
type LocalMeta={key:string;sessionId:string;room:string;ownerUid:string;mime:RecordingMime;created:number};
type Chunk={key:string;index:number;blob:Blob};
function database():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('hub-local-recordings',1);
  req.onupgradeneeded=()=>{req.result.createObjectStore('meta',{keyPath:'key'});req.result.createObjectStore('chunks',{keyPath:['key','index']});};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
async function operation<T>(store:string,mode:IDBTransactionMode,run:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const db=await database();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(store,mode),request=run(tx.objectStore(store));
  tx.oncomplete=()=>{db.close();resolve(request.result);};
  tx.onerror=()=>{db.close();reject(tx.error??request.error);};
  tx.onabort=()=>{db.close();reject(tx.error??Error('Armazenamento local indisponível'));};
 });
}
export const saveLocalMeta=(meta:LocalMeta)=>operation('meta','readwrite',s=>s.put(meta));
export const saveLocalChunk=(chunk:Chunk)=>operation('chunks','readwrite',s=>s.put(chunk));
export const listLocalRecordings=()=>operation<LocalMeta[]>('meta','readonly',s=>s.getAll());
export async function readLocalRecording(meta:LocalMeta){
 const range=IDBKeyRange.bound([meta.key,0],[meta.key,Number.MAX_SAFE_INTEGER]);
 const chunks=await operation<Chunk[]>('chunks','readonly',s=>s.getAll(range));
 return new Blob(chunks.map(c=>c.blob),{type:meta.mime});
}
export async function removeLocalRecording(key:string){
 await operation('chunks','readwrite',s=>s.delete(IDBKeyRange.bound([key,0],[key,Number.MAX_SAFE_INTEGER])));
 await operation('meta','readwrite',s=>s.delete(key));
}
export function downloadRecording(blob:Blob,name:string){
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
