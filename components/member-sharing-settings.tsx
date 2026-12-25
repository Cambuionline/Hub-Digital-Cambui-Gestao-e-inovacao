'use client';
import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';
import {networkRequest} from '@/components/approved-members';

export default function MemberSharingSettings({user}:{user:User}){
 const [bio,setBio]=useState(''),[contact,setContact]=useState(''),[shareEmail,setShareEmail]=useState(false);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{
  let active=true;
  void networkRequest(user,new URLSearchParams({settings:'1'})).then(d=>{
   if(!active)return;setBio(d.settings.bio);setContact(d.settings.contact);setShareEmail(d.settings.shareEmail);setReady(true);
  }).catch(e=>{if(active)setMessage(e.message);});
  return()=>{active=false};
 },[user]);
 async function save(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setMessage('');
  try{await networkRequest(user,new URLSearchParams(),'PATCH',{bio,contact,shareEmail});setMessage('Preferências salvas.');}
  catch(e){setMessage(e instanceof Error?e.message:'Falha ao salvar.');}
  finally{setBusy(false);}
 }
 return <section><h2>Perfil e contatos compartilhados</h2>
  <p>Estas informações ficam disponíveis para conexões aceitas e para o superadministrador.</p>
  <form onSubmit={e=>void save(e)} style={{display:'grid',gap:12}}>
   <label>Apresentação<textarea maxLength={500} value={bio} onChange={e=>setBio(e.target.value)}/></label>
   <label>Contato profissional opcional<input maxLength={200} value={contact} onChange={e=>setContact(e.target.value)} placeholder="Telefone ou outro contato"/></label>
   <label><input type="checkbox" checked={shareEmail} onChange={e=>setShareEmail(e.target.checked)}/> Compartilhar meu e-mail da conta</label>
   <button disabled={!ready||busy}>{busy?'Salvando...':'Salvar preferências'}</button>
  </form><p role="status">{message}</p>
 </section>;
}
