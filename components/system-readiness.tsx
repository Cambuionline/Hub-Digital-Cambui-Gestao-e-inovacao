'use client';
import {useState} from 'react';
import type {User} from 'firebase/auth';
type Configuration=Record<'firebaseAdmin'|'cloudinary'|'email'|'scheduler'|'livekit'|'tenantVideoEnabled',boolean>;
const labels:Record<keyof Configuration,string>={firebaseAdmin:'Firebase Admin',cloudinary:'Cloudinary',email:'Envio de e-mail',scheduler:'Segredo do agendador',livekit:'LiveKit',tenantVideoEnabled:'Vídeo empresarial habilitado'};
export default function SystemReadiness({user}:{user:User}){
 const [config,setConfig]=useState<Configuration|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [liveStatus,setLiveStatus]=useState('');
 const [providerStatus,setProviderStatus]=useState('');
 async function checkProviders(){
  setBusy(true);setProviderStatus('Consultando provedores...');
  try{
   const token=await user.getIdToken(),res=await fetch('/api/admin/provider-checks',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const data=await res.json();if(!res.ok)throw Error();
   const email=data.email==='domain_verified'?'Domínio Resend verificado':data.email==='unconfigured'?'E-mail não configurado':'Domínio Resend não confirmado';
   const backup=data.backup?.status==='checked'?'Agendas de backup: '+data.backup.schedules+' · backups encontrados: '+data.backup.backups:'Backup não confirmado com as permissões atuais';
   setProviderStatus(email+'. '+backup+'. A entrega de e-mail e a restauração exigem testes próprios.');
  }catch{setProviderStatus('Não foi possível consultar os provedores.');}finally{setBusy(false);}
 }
 async function checkLive(){
  setBusy(true);setLiveStatus('Consultando LiveKit...');
  try{
   const token=await user.getIdToken(),res=await fetch('/api/admin/livekit-check',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const data=await res.json();
   setLiveStatus(data.status==='api_verified'?'API LiveKit autenticada. A mídia ainda depende de teste em dois dispositivos.':
    data.status==='unconfigured'?'Configuração LiveKit incompleta.':data.error??'LiveKit indisponível.');
  }catch{setLiveStatus('Não foi possível consultar o LiveKit.');}finally{setBusy(false);}
 }
 async function check(){setBusy(true);setMessage('');try{const token=await user.getIdToken();const res=await fetch('/api/admin/readiness',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
  const data=await res.json() as {configuration?:Configuration;error?:string};if(!res.ok||!data.configuration)throw Error(data.error??'Consulta indisponível.');setConfig(data.configuration);
 }catch(e){setConfig(null);setMessage(e instanceof Error?e.message:'Consulta indisponível.');}finally{setBusy(false);}}
 return <section><h2>Prontidão da configuração</h2><p>Verifica somente a presença de configurações no servidor. Não testa serviços externos.</p>
 <button disabled={busy} onClick={()=>void check()}>Consultar configuração</button> <button disabled={busy} onClick={()=>void checkLive()}>Testar API LiveKit</button> <button disabled={busy} onClick={()=>void checkProviders()}>Consultar e-mail e backups</button><p role="status">{message}</p><p role="status">{liveStatus}</p><p role="status">{providerStatus}</p>
 {config&&<ul>{(Object.keys(labels) as (keyof Configuration)[]).map(key=><li key={key}>{labels[key]} — {key==='tenantVideoEnabled'?(config[key]?'Habilitado':'Desabilitado'):(config[key]?'Configurado':'Incompleto')}</li>)}</ul>}</section>;
}
