'use client';
import {useEffect,useRef,useState} from 'react';
import {Room,RoomEvent,Track,type RemoteParticipant,type RemoteTrackPublication,type RemoteTrack} from 'livekit-client';
import type {User} from 'firebase/auth';
import LiveRecorder from '@/components/live-recorder';
type Props={user:User;roomId:string;sessionId:string;enabled:boolean;tenantContext?:{tenantId:string;activityId:string}};
export default function NativeVideo({user,roomId,sessionId,enabled,tenantContext}:Props){
 const [screen,setScreen]=useState(false),[room,setRoom]=useState<Room|null>(null),[state,setState]=useState('Desconectado'),[error,setError]=useState(''),[mic,setMic]=useState(false),[cam,setCam]=useState(false),[role,setRole]=useState('viewer'),[participants,setParticipants]=useState(0);
 const heartbeat=useRef<ReturnType<typeof setInterval>|null>(null);
 const deadline=useRef<ReturnType<typeof setTimeout>|null>(null);
 function clearDeadline(){if(deadline.current){clearTimeout(deadline.current);deadline.current=null;}}
 const localVideo=useRef<HTMLVideoElement>(null),remoteVideo=useRef<HTMLDivElement>(null),current=useRef<Room|null>(null);
 useEffect(()=>()=>{clearDeadline();if(heartbeat.current)clearInterval(heartbeat.current);void current.current?.disconnect()},[]);
 async function attendance(event:'joined'|'heartbeat'|'left'){if(tenantContext)return;try{const token=await user.getIdToken();await fetch('/api/live-video/attendance',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({room:roomId,id:sessionId,event}),keepalive:event==='left'})}catch{/* Telemetria não interrompe a transmissão */}}
 async function connect(){
  setError('');setState('Conectando...');
  const connection=new Room({adaptiveStream:true,dynacast:true});
  try{
   const auth=await user.getIdToken();
   const response=await fetch(tenantContext?'/api/tenant-video-token':'/api/live-video/token',{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify(tenantContext?{...tenantContext,sessionId}:{room:roomId,id:sessionId})});
   const data=await response.json();if(!response.ok)throw Error(data.error??'Falha na autorização');
   setRole(data.role);
   connection.on(RoomEvent.Reconnecting,()=>setState('Reconectando...'));
   connection.on(RoomEvent.Reconnected,()=>setState('Conectado'));
   connection.on(RoomEvent.ParticipantConnected,()=>setParticipants(connection.remoteParticipants.size));
   connection.on(RoomEvent.ParticipantDisconnected,()=>setParticipants(connection.remoteParticipants.size));
   const renderRemote=(track:RemoteTrack,publication:RemoteTrackPublication,participant:RemoteParticipant)=>{
    if(!remoteVideo.current)return;
    const existing=remoteVideo.current.querySelector('[data-track="'+participant.identity+'-'+publication.trackSid+'"]');if(existing)return;
    const el=track.attach();el.setAttribute('data-track',participant.identity+'-'+publication.trackSid);
    el.style.width='100%';el.style.maxHeight='440px';el.style.objectFit='contain';
    remoteVideo.current.appendChild(el);
   };
   connection.on(RoomEvent.TrackSubscribed,renderRemote);
   connection.on(RoomEvent.TrackUnsubscribed,(track)=>track.detach().forEach(el=>el.remove()));
   connection.on(RoomEvent.Disconnected,()=>{clearDeadline();if(heartbeat.current){clearInterval(heartbeat.current);heartbeat.current=null}void attendance('left');setState('Desconectado');setRoom(null);setMic(false);setCam(false);setScreen(false)});
   await connection.connect(data.serverUrl,data.token);
   if(typeof data.endsAt!=='number'||!Number.isFinite(data.endsAt)||data.endsAt<=Date.now()){await connection.disconnect();throw Error('Sessão encerrada');}
   const checkDeadline=()=>{const remaining=data.endsAt-Date.now();if(remaining>0){deadline.current=setTimeout(checkDeadline,Math.min(remaining,2147483647));return;}void connection.disconnect();setError('A atividade terminou no horário agendado.');};
   clearDeadline();checkDeadline();
   current.current=connection;void attendance('joined');if(heartbeat.current)clearInterval(heartbeat.current);if(!tenantContext)heartbeat.current=setInterval(()=>void attendance('heartbeat'),30000);setRoom(connection);setState('Conectado');setParticipants(connection.remoteParticipants.size);
   for(const participant of connection.remoteParticipants.values())for(const pub of participant.trackPublications.values())if(pub.isSubscribed&&pub.track)renderRemote(pub.track,pub,participant);
  }catch(e){await connection.disconnect();setState('Desconectado');setError(e instanceof Error?e.message:'Falha na conexão')}
 }
 async function toggleMic(){if(!room||role!=='presenter')return;try{if(mic){await room.localParticipant.setMicrophoneEnabled(false);setMic(false)}else{await room.localParticipant.setMicrophoneEnabled(true);setMic(true)}}catch(e){setError(e instanceof Error?e.message:'Microfone indisponível')}}
 async function toggleCam(){if(!room||role!=='presenter')return;try{if(cam){await room.localParticipant.setCameraEnabled(false);if(localVideo.current)localVideo.current.srcObject=null;setCam(false)}else{await room.localParticipant.setCameraEnabled(true);const publication=room.localParticipant.getTrackPublication(Track.Source.Camera);if(publication?.track&&localVideo.current)publication.track.attach(localVideo.current);setCam(true)}}catch(e){setError(e instanceof Error?e.message:'Câmera indisponível')}}
 async function shareScreen(){if(!room||role!=='presenter')return;try{await room.localParticipant.setScreenShareEnabled(!screen);setScreen(!screen)}catch(e){setError(e instanceof Error?e.message:'Não foi possível alterar o compartilhamento da tela')}}
 async function leave(){if(heartbeat.current){clearInterval(heartbeat.current);heartbeat.current=null}await attendance('left');await room?.disconnect();current.current=null;setRoom(null);setState('Desconectado');setMic(false);setCam(false);setScreen(false);if(remoteVideo.current)remoteVideo.current.replaceChildren()}
 return <section id="video-nativo" style={{marginTop:20,border:'1px solid #d4ddeb',padding:20,borderRadius:14}}><h2>Vídeo nativo · WebRTC</h2><p role="status">{state} · {participants} participantes remotos · {role==='presenter'?'Apresentador':'Participante'}</p>{error&&<p role="alert" style={{color:'#b32c38'}}>{error}</p>}<div ref={remoteVideo} style={{background:'#101d33',minHeight:180,borderRadius:10,display:'grid',gap:8,padding:8}}/><video ref={localVideo} muted autoPlay playsInline style={{width:220,maxWidth:'100%',marginTop:10,borderRadius:8}}/><div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:14}}>{!room?<button disabled={!enabled||state==='Conectando...'} onClick={()=>void connect()}>Entrar no vídeo nativo</button>:<><button disabled={role!=='presenter'} onClick={()=>void toggleMic()}>{mic?'Desativar microfone':'Ativar microfone'}</button><button disabled={role!=='presenter'} onClick={()=>void toggleCam()}>{cam?'Desativar câmera':'Ativar câmera'}</button><button disabled={role!=='presenter'} onClick={()=>void shareScreen()}>{screen?'Parar compartilhamento':'Compartilhar tela'}</button><button onClick={()=>void leave()}>Sair da transmissão</button></>}</div>{room&&role==='presenter'&&!tenantContext&&<LiveRecorder room={room} user={user} roomId={roomId} sessionId={sessionId}/>}<p style={{fontSize:13,color:'#53617a'}}>Apenas o gestor publica áudio, vídeo e tela nesta primeira versão. Os participantes assistem. A infraestrutura LiveKit deve estar configurada para conectar.</p></section>
}
