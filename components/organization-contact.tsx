'use client';
import {useEffect,useState} from 'react';
import {onAuthStateChanged,type User} from 'firebase/auth';
import Link from 'next/link';
import {createFirebaseClient} from '@/lib/firebase';

type Contact={id:string;status:string};
export default function OrganizationContact({organizationId}:{organizationId:string}){
 const [user,setUser]=useState<User|null>(null),[connection,setConnection]=useState<Contact|null>(null);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 async function request(u:User,path:string,body?:object){
  const token=await u.getIdToken();
  const r=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const d=await r.json();if(!r.ok)throw Error(d.error??'Operação indisponível.');return d;
 }
 async function load(u:User){
  const d=await request(u,'/api/connections?organizationId='+encodeURIComponent(organizationId)) as {connection:Contact|null;own:boolean};
  setConnection(d.connection);if(d.own)setNotice('Esta organização pertence à sua conta.');
 }
 useEffect(()=>{
  let active=true;
  const stop=onAuthStateChanged(createFirebaseClient().auth,async u=>{
   if(!active)return;setUser(u);setConnection(null);setReady(false);setNotice('');
   if(u&&u.emailVerified){try{await load(u);}catch(e){if(active)setNotice(e instanceof Error?e.message:'Consulta indisponível.');}}
   if(active)setReady(true);
  });
  return()=>{active=false;stop();};
 },[organizationId]);
 async function connect(){
  if(!user||busy)return;setBusy(true);setNotice('');
  try{await request(user,'/api/connections',{organizationId});await load(user);setNotice('Solicitação enviada. A mensagem estará disponível após o aceite.');}
  catch(e){setNotice(e instanceof Error?e.message:'Falha ao solicitar conexão.');}
  finally{setBusy(false);}
 }
 return <section><h2>Contato</h2><p role="status">{notice}</p>
  {ready&&!user&&<Link href="/login">Entrar para enviar mensagem</Link>}
  {user&&ready&&connection?.status==='accepted'&&<Link className="button" href={'/mensagens?connectionId='+encodeURIComponent(connection.id)}>Enviar mensagem</Link>}
  {user&&ready&&connection?.status==='pending'&&<p>Solicitação aguardando aceite.</p>}
  {user&&ready&&connection?.status==='rejected'&&<p>Solicitação recusada.</p>}
  {user&&ready&&!connection&&!notice&&<button type="button" disabled={busy} onClick={()=>void connect()}>{busy?'Enviando...':'Solicitar conexão para enviar mensagem'}</button>}
 </section>;
}
