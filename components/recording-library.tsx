'use client';
import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';
import {downloadRecording,listLocalRecordings,readLocalRecording,removeLocalRecording,uploadRecording} from '@/lib/recording-client';
type Local=Awaited<ReturnType<typeof listLocalRecordings>>[number];
export default function RecordingLibrary({user,room,sessionId}:{user:User;room:string;sessionId:string}){
 const [items,setItems]=useState<Local[]>([]),[drafts,setDrafts]=useState<{id:string;status:string;visibility:string;title:string}[]>([]);
 const [configured,setConfigured]=useState(false),[consent,setConsent]=useState(false),[reviewed,setReviewed]=useState(false),[visibility,setVisibility]=useState('enrolled');
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState('');
 async function refresh(){
  try{
   const token=await user.getIdToken(),res=await fetch('/api/live-recordings?room='+room+'&sessionId='+sessionId,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const data=await res.json();if(!res.ok)throw Error(data.error);
   setDrafts(data.items);setConfigured(data.storageConfigured);
   setItems((await listLocalRecordings()).filter(x=>x.sessionId===sessionId&&x.room===room&&x.ownerUid===user.uid));
  }catch(e){setMessage(e instanceof Error?e.message:'Falha ao consultar gravações');}
 }
 useEffect(()=>{void refresh();},[user,room,sessionId]);
 async function upload(blob:Blob,key?:string){
  setBusy(true);setMessage('');
  try{
   await uploadRecording(user,room,sessionId,blob,consent);
   if(key)await removeLocalRecording(key);
   setFile(null);setMessage('Vídeo enviado como rascunho. Revise e publique quando estiver pronto.');await refresh();
  }catch(e){setMessage(e instanceof Error?e.message:'Falha no envio');}finally{setBusy(false);}
 }
 async function action(id:string,action:'publish'|'withdraw'){
  setBusy(true);try{
   const {recordingRequest}=await import('@/lib/recording-client');
   await recordingRequest(user,{action,id,room,sessionId,visibility,reviewed});
   setMessage(action==='publish'?'Gravação publicada.':'Gravação retirada de publicação.');await refresh();
  }catch(e){setMessage(e instanceof Error?e.message:'Falha na operação');}finally{setBusy(false);}
 }
 async function open(id:string){
  try{const token=await user.getIdToken(),res=await fetch('/api/live-recordings/'+id+'?preview=1',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const data=await res.json();if(!res.ok)throw Error(data.error);setPreview(data.url);
  }catch(e){setMessage(e instanceof Error?e.message:'Falha ao abrir vídeo');}
 }
 async function localAction(item:Local,kind:'download'|'upload'|'delete'){
  try{
   if(kind==='delete'){if(!window.confirm('Excluir a cópia local desta gravação?'))return;await removeLocalRecording(item.key);await refresh();return;}
   const blob=await readLocalRecording(item);
   if(kind==='download')downloadRecording(blob,'gravacao-'+sessionId+(item.mime==='video/webm'?'.webm':'.mp4'));
   else await upload(blob,item.key);
  }catch(e){setMessage(e instanceof Error?e.message:'Falha ao recuperar cópia');}
 }
 return <section style={{border:'1px solid #cad5e3',borderRadius:12,padding:18,marginTop:20}}>
  <h3>Gravações da atividade</h3><button disabled={busy} onClick={()=>void refresh()}>Atualizar biblioteca</button>
  {!configured&&<p role="status">Armazenamento privado ainda não configurado. É possível baixar a gravação local e enviá-la depois.</p>}
  {message&&<p role="status">{message}</p>}
  <label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Confirmo que os participantes foram informados sobre a gravação e seu uso.</label>
  <p><input type="file" accept="video/webm,video/mp4" onChange={e=>setFile(e.target.files?.[0]??null)}/> <button disabled={!file||!consent||!configured||busy} onClick={()=>file&&void upload(file)}>Enviar vídeo</button></p>
  {items.map(item=><p key={item.key}>Cópia local de {new Date(item.created).toLocaleString('pt-BR')} {' '}
   <button onClick={()=>void localAction(item,'download')}>Baixar</button> {' '}
   <button disabled={!consent||!configured||busy} onClick={()=>void localAction(item,'upload')}>Enviar</button> {' '}
   <button onClick={()=>void localAction(item,'delete')}>Excluir cópia local</button></p>)}
  <label>Público da publicação <select value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="enrolled">Inscritos confirmados</option><option value="hub">Membros aprovados do HUB</option></select></label>
  <p><label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> Revisei o vídeo e autorizo a publicação para o público selecionado.</label></p>
  {drafts.map(d=><p key={d.id}>{d.title} · {d.status==='published'?'Publicado':d.status==='draft'?'Rascunho':'Envio pendente'} {' '}
   {d.status==='draft'&&<><button onClick={()=>void open(d.id)}>Revisar vídeo</button> <button disabled={!reviewed||busy} onClick={()=>void action(d.id,'publish')}>Publicar</button></>}
   {d.status==='published'&&<button disabled={busy} onClick={()=>void action(d.id,'withdraw')}>Retirar publicação</button>}</p>)}
  {preview&&<video controls playsInline src={preview} style={{width:'100%',maxWidth:720}}/>}
 </section>;
}
