'use client';
import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';
import {downloadRecording,listLocalRecordings,readLocalRecording} from '@/lib/recording-client';

type Local=Awaited<ReturnType<typeof listLocalRecordings>>[number];
export default function LocalRecordingRecovery({user}:{user:User}){
 const [items,setItems]=useState<Local[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let active=true;setItems([]);setMessage('');
  void listLocalRecordings().then(all=>{if(active)setItems(all.filter(x=>x.ownerUid===user.uid).sort((a,b)=>b.created-a.created));})
   .catch(()=>{if(active)setMessage('Não foi possível consultar o armazenamento deste navegador.');});
  return ()=>{active=false;};
 },[user]);
 async function recover(item:Local){
  if(item.ownerUid!==user.uid)return;
  setBusy(true);setMessage('');
  try{
   const blob=await readLocalRecording(item);
   if(!blob.size)throw Error('Esta cópia não contém partes de vídeo recuperáveis.');
   downloadRecording(blob,'gravacao-'+item.sessionId+(item.mime==='video/webm'?'.webm':'.mp4'));
  }catch(e){setMessage(e instanceof Error?e.message:'Falha ao recuperar a gravação.');}finally{setBusy(false);}
 }
 return <section aria-label="Recuperar gravações locais" className="review-item">
  <h2>Minhas cópias neste navegador</h2>
  <p>Recupere gravações feitas nesta conta e neste navegador, inclusive de atividades encerradas.</p>
  {message&&<p role="alert">{message}</p>}
  {items.length===0?<p>Nenhuma cópia local encontrada.</p>:items.map(item=><p key={item.key}>
   {item.room} · {new Date(item.created).toLocaleString('pt-BR')} {' '}
   <button disabled={busy} onClick={()=>void recover(item)}>Baixar cópia local</button>
  </p>)}
 </section>;
}
