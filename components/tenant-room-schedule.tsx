'use client';
import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';
import dynamic from 'next/dynamic';
const NativeVideo=dynamic(()=>import('@/components/native-live-video'),{ssr:false});
type Session={id:string;room:string;startMs:number;endMs:number;status:string};
const format=(ms:number)=>new Date(ms).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'});
export default function TenantRoomSchedule({tenantId,activityId,user,manage,onClose}:{tenantId:string;activityId:string;user:User;manage:boolean;onClose:()=>void}){
 const [sessions,setSessions]=useState<Session[]>([]),[cursor,setCursor]=useState<string|null>(null),[room,setRoom]=useState('sala-1');
 const [start,setStart]=useState(''),[end,setEnd]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [video,setVideo]=useState('');
 async function load(next?:string){const token=await user.getIdToken(),q=new URLSearchParams({tenantId,activityId});if(next)q.set('cursor',next);
  const res=await fetch('/api/tenant-sessions?'+q,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
  const d=await res.json() as {items?:Session[];nextCursor?:string|null;error?:string};if(!res.ok)throw Error(d.error??'Consulta indisponível.');
  setSessions(old=>next?[...old,...(d.items??[])]:d.items??[]);setCursor(d.nextCursor??null);
 }
 useEffect(()=>{let live=true;setBusy(true);void load().catch(e=>{if(live)setNotice(e instanceof Error?e.message:'Consulta indisponível.');}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[tenantId,activityId,user]);
 async function change(cancelId?:string){if(busy)return;if(cancelId&&!window.confirm('Cancelar esta reserva de sala?'))return;setBusy(true);setNotice('');
  try{const token=await user.getIdToken(),res=await fetch('/api/tenant-sessions',{method:cancelId?'DELETE':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({tenantId,activityId,sessionId:cancelId,room,start,end})});
   const d=await res.json() as {error?:string};if(!res.ok)throw Error(d.error??'Falha na reserva.');if(!cancelId){setStart('');setEnd('');}await load();setNotice(cancelId?'Reserva cancelada.':'Sala reservada.');
  }catch(e){setNotice(e instanceof Error?e.message:'Falha na reserva.');}finally{setBusy(false);}}
 return <section className="review-item" aria-label="Reservas de salas"><h3>Reservas de salas</h3><p>Horários de São Paulo. A reserva não inicia uma transmissão.</p><button type="button" onClick={onClose}>Fechar reservas</button>
 {manage&&<form onSubmit={e=>{e.preventDefault();void change();}} style={{display:'grid',gap:8,marginTop:12}}>
 <label>Sala<select value={room} onChange={e=>setRoom(e.target.value)}>{[1,2,3,4].map(n=><option key={n} value={'sala-'+n}>Sala {n}</option>)}</select></label>
 <label>Início<input type="datetime-local" required value={start} onChange={e=>setStart(e.target.value)}/></label>
 <label>Término<input type="datetime-local" required value={end} onChange={e=>setEnd(e.target.value)}/></label><button className="button" disabled={busy}>Reservar</button></form>}
 <div className="review-list">{sessions.map(s=><article key={s.id}><strong>{s.room}</strong><p>{format(s.startMs)} até {format(s.endMs)}</p><span>{s.status==='scheduled'?'Reservada':'Cancelada'}</span>
 {manage&&s.status==='scheduled'&&s.startMs>Date.now()&&<button disabled={busy} type="button" onClick={()=>void change(s.id)}>Cancelar reserva</button>}
 {s.status==='scheduled'&&Date.now()>=s.startMs-15*60000&&Date.now()<s.endMs&&<button type="button" onClick={()=>setVideo(video===s.id?'':s.id)}>Acessar vídeo</button>}
 {video===s.id&&<NativeVideo user={user} roomId={s.room} sessionId={s.id} enabled tenantContext={{tenantId,activityId}}/>}</article>)}</div>
 {cursor&&<button type="button" disabled={busy} onClick={()=>{setBusy(true);void load(cursor).catch(e=>setNotice(e instanceof Error?e.message:'Consulta indisponível.')).finally(()=>setBusy(false));}}>Carregar mais</button>}
 <p role="status">{notice}</p></section>;
}
