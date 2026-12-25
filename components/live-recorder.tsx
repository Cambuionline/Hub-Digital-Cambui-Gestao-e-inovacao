'use client';
import {useEffect,useRef,useState} from 'react';
import type {Room,Track} from 'livekit-client';
import type {User} from 'firebase/auth';
import {recordingRequest,saveLocalMeta,saveLocalChunk} from '@/lib/recording-client';
import {MAX_RECORDING_BYTES,recordingMime} from '@/lib/recording-policy';

/** Captures the presenter's received and published tracks in this browser. */
export default function LiveRecorder({room,user,roomId,sessionId}:{room:Room;user:User;roomId:string;sessionId:string}){
 const [consent,setConsent]=useState(false),[running,setRunning]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const stopRef=useRef<()=>void>(()=>{});
 useEffect(()=>()=>stopRef.current(),[]);
 async function start(){
  if(!consent)return;
  setBusy(true);setMessage('');
  let context:AudioContext|undefined,canvasStream:MediaStream|undefined,drawTimer:ReturnType<typeof setInterval>|undefined;
  let leaseTimer:ReturnType<typeof setInterval>|undefined,lease=false,recorder:MediaRecorder|undefined;
  const videos=new Map<string,HTMLVideoElement>(),audio=new Map<string,MediaStreamAudioSourceNode>();
  function cleanup(){
   if(drawTimer)clearInterval(drawTimer);if(leaseTimer)clearInterval(leaseTimer);
   canvasStream?.getTracks().forEach(t=>t.stop());
   videos.forEach(v=>{v.pause();v.srcObject=null;});audio.forEach(a=>a.disconnect());
   void context?.close().catch(()=>{});
   if(lease)void recordingRequest(user,{action:'stop',room:roomId,sessionId}).catch(()=>{});
   lease=false;stopRef.current=()=>{};
  }
  try{
   if(typeof MediaRecorder==='undefined'||!HTMLCanvasElement.prototype.captureStream)throw Error('Gravação indisponível neste navegador.');
   const candidates=['video/webm;codecs=vp8,opus','video/webm','video/mp4'];
   const mime=candidates.find(m=>MediaRecorder.isTypeSupported(m));
   if(!mime||!recordingMime(mime.split(';')[0]))throw Error('Formato de gravação indisponível.');
   context=new AudioContext();await context.resume();
   const destination=context.createMediaStreamDestination(),canvas=document.createElement('canvas');
   canvas.width=960;canvas.height=540;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas indisponível.');
   function frame(){
    const tracks=new Map<string,Track>();
    for(const p of [room.localParticipant,...room.remoteParticipants.values()])
     for(const publication of p.trackPublications.values())if(publication.track&&!publication.isMuted)tracks.set(publication.trackSid,publication.track);
    for(const [id,v] of videos)if(!tracks.has(id)){v.pause();v.srcObject=null;videos.delete(id);}
    for(const [id,a] of audio)if(!tracks.has(id)){a.disconnect();audio.delete(id);}
    for(const [id,track] of tracks){
     const media=track.mediaStreamTrack;if(!media||media.readyState==='ended')continue;
     if(media.kind==='video'&&!videos.has(id)){
      const v=document.createElement('video');v.muted=true;v.playsInline=true;v.srcObject=new MediaStream([media]);
      void v.play().catch(()=>{});videos.set(id,v);
     }else if(media.kind==='audio'&&!audio.has(id)){
      const source=context!.createMediaStreamSource(new MediaStream([media]));source.connect(destination);audio.set(id,source);
     }
    }
    ctx!.fillStyle='#101d33';ctx!.fillRect(0,0,canvas.width,canvas.height);
    const visible=[...videos.values()].filter(v=>v.readyState>=2&&v.videoWidth>0);
    const columns=Math.max(1,Math.ceil(Math.sqrt(visible.length))),rows=Math.max(1,Math.ceil(visible.length/columns));
    visible.forEach((v,i)=>{
     const w=canvas.width/columns,h=canvas.height/rows,scale=Math.min(w/v.videoWidth,h/v.videoHeight);
     const width=v.videoWidth*scale,height=v.videoHeight*scale;
     ctx!.drawImage(v,(i%columns)*w+(w-width)/2,Math.floor(i/columns)*h+(h-height)/2,width,height);
    });
   }
   frame();drawTimer=setInterval(frame,1000/24);
   canvasStream=canvas.captureStream(24);
   const stream=new MediaStream([...canvasStream.getVideoTracks(),...destination.stream.getAudioTracks()]);
   recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1_000_000,audioBitsPerSecond:96_000});
   const baseMime=mime.split(';')[0];if(!recordingMime(baseMime))throw Error('Formato inválido');
   const key=sessionId+'-'+crypto.randomUUID();
   await saveLocalMeta({key,sessionId,room:roomId,ownerUid:user.uid,mime:baseMime,created:Date.now()});
   await recordingRequest(user,{action:'start',room:roomId,sessionId,consent:true});lease=true;
   let index=0,bytes=0,queue=Promise.resolve(),failed=false;
   recorder.ondataavailable=event=>{
    if(!event.data.size)return;
    if(bytes+event.data.size>MAX_RECORDING_BYTES){setMessage('Limite de 1 GB atingido. A última parte excedente foi descartada.');if(recorder?.state==='recording')recorder.stop();return;}
    bytes+=event.data.size;const chunk={key,index:index++,blob:event.data};
    queue=queue.then(async()=>{await saveLocalChunk(chunk);}).catch(()=>{failed=true;if(recorder?.state==='recording')recorder.stop();});
   };
   recorder.onstop=()=>{void queue.finally(()=>{
    cleanup();stream.getTracks().forEach(t=>t.stop());setRunning(false);setBusy(false);
    setMessage(failed?'Falha ao salvar parte da gravação local.':'Gravação salva neste navegador. Acesse Gravações para baixar a cópia local ou a biblioteca da atividade para enviar.');
   });};
   recorder.onerror=()=>{failed=true;if(recorder?.state==='recording')recorder.stop();};
   recorder.start(5000);setRunning(true);setBusy(false);
   stopRef.current=()=>{if(recorder?.state==='recording')recorder.stop();};
   leaseTimer=setInterval(()=>{void recordingRequest(user,{action:'heartbeat',room:roomId,sessionId}).catch(()=>{
    setMessage('Aviso de gravação indisponível. A gravação será encerrada.');
    if(recorder?.state==='recording')recorder.stop();
   });},30000);
  }catch(e){
   if(recorder?.state==='recording')recorder.stop();else cleanup();
   setMessage(e instanceof Error?e.message:'Não foi possível iniciar a gravação');setBusy(false);setRunning(false);
  }
 }
 return <section style={{marginTop:16,border:'1px solid #d4ddeb',padding:16,borderRadius:12}}>
  <h3>Gravar transmissão</h3>
  <p>A gravação é feita neste navegador e inclui as faixas de áudio e vídeo recebidas pelo apresentador. Mantenha esta aba aberta.</p>
  {!running&&<label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> Informei os participantes sobre a gravação e seu uso.</label>}
  <p>{running?<button onClick={()=>stopRef.current()}>Encerrar gravação</button>:<button disabled={!consent||busy} onClick={()=>void start()}>{busy?'Preparando...':'Iniciar gravação'}</button>}</p>
  {running&&<p role="status">● Gravação em andamento</p>}{message&&<p role="status">{message}</p>}
 </section>;
}
