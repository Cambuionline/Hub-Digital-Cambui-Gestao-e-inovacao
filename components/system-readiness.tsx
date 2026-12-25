'use client';
import {useState} from 'react';
import type {User} from 'firebase/auth';
type Configuration=Record<'firebaseAdmin'|'cloudinary'|'email'|'scheduler'|'livekit'|'tenantVideoEnabled',boolean>;
const labels:Record<keyof Configuration,string>={firebaseAdmin:'Firebase Admin',cloudinary:'Cloudinary',email:'Envio de e-mail',scheduler:'Segredo do agendador',livekit:'LiveKit',tenantVideoEnabled:'Vídeo empresarial habilitado'};
export default function SystemReadiness({user}:{user:User}){
 const [config,setConfig]=useState<Configuration|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function check(){setBusy(true);setMessage('');try{const token=await user.getIdToken();const res=await fetch('/api/admin/readiness',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
  const data=await res.json() as {configuration?:Configuration;error?:string};if(!res.ok||!data.configuration)throw Error(data.error??'Consulta indisponível.');setConfig(data.configuration);
 }catch(e){setConfig(null);setMessage(e instanceof Error?e.message:'Consulta indisponível.');}finally{setBusy(false);}}
 return <section><h2>Prontidão da configuração</h2><p>Verifica somente a presença de configurações no servidor. Não testa serviços externos.</p>
 <button disabled={busy} onClick={()=>void check()}>Consultar configuração</button><p role="status">{message}</p>
 {config&&<ul>{(Object.keys(labels) as (keyof Configuration)[]).map(key=><li key={key}>{labels[key]} — {key==='tenantVideoEnabled'?(config[key]?'Habilitado':'Desabilitado'):(config[key]?'Configurado':'Incompleto')}</li>)}</ul>}</section>;
}
