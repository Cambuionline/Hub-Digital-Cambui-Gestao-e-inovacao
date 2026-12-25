'use client';
import {ManagedHeading,ManagedCopy} from '@/components/site-presentation';

import {useEffect,useState} from 'react';
import {useParams} from 'next/navigation';
import Link from 'next/link';
import {onAuthStateChanged,type User} from 'firebase/auth';
import {createFirebaseClient} from '@/lib/firebase';
import MemberNavigation from '@/components/member-navigation';
import TenantMemberManagement from '@/components/tenant-member-management';
type Organization={id:string;name:string;role:string};
export default function MembersPage(){
 const {id}=useParams<{id:string}>();
 const [user,setUser]=useState<User|null>(null),[org,setOrg]=useState<Organization|null>(null),[email,setEmail]=useState(''),[message,setMessage]=useState('Verificando acesso...'),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let current=true;
  const {auth}=createFirebaseClient();
  const stop=onAuthStateChanged(auth,async u=>{
   if(!current)return;
   setUser(u);setOrg(null);
   if(!u||!u.emailVerified){setMessage('Entre com uma conta de e-mail verificado.');return;}
   try{
    const token=await u.getIdToken();
    const res=await fetch('/api/tenant-memberships',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    const data=await res.json() as {organizations?:Organization[];error?:string};
    if(!res.ok)throw Error(data.error??'Falha ao consultar vínculos.');
    if(!current)return;
    const match=data.organizations?.find(o=>o.id===id&&o.role==='owner')??null;
    setOrg(match);setMessage(match?'':'Somente o proprietário de uma organização ativa pode convidar membros.');
   }catch(e){if(current)setMessage(e instanceof Error?e.message:'Falha ao verificar acesso.');}
  });
  return()=>{current=false;stop();};
 },[id]);
 async function invite(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(!user||!org||busy)return;
  setBusy(true);setMessage('');
  try{
   const token=await user.getIdToken();
   const res=await fetch('/api/tenant-invitations',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({tenantId:org.id,email:email.trim(),role:'member'})});
   const data=await res.json() as {error?:string};
   if(!res.ok)throw Error(data.error??'Não foi possível criar o convite.');
   setEmail('');setMessage('Convite criado. A pessoa convidada pode aceitá-lo em Contexto empresarial.');
  }catch(e){setMessage(e instanceof Error?e.message:'Falha ao criar convite.');}finally{setBusy(false);}
 }
 return <main className="admin-shell"><section className="admin-panel member-dashboard" style={{maxWidth:760,margin:'36px auto'}}><MemberNavigation/><ManagedHeading page="organizacao-membros"/>
 {org&&<><p>Organização — {org.name}</p><p><ManagedCopy id="organizacao-membros.1"/></p><form onSubmit={e=>void invite(e)} style={{display:'grid',gap:14}}><label>E-mail do convidado<input type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} style={{display:'block',width:'100%',padding:12}}/></label><p><ManagedCopy id="organizacao-membros.2"/></p><button type="submit" className="button" disabled={busy}>{busy?'Criando...':'Criar convite'}</button></form></>}
 {!user&&<p><Link href="/login">Entrar</Link></p>}<p role="status">{message}</p>{org&&user&&<TenantMemberManagement tenantId={org.id} user={user}/>}<p><Link href="/organizacoes">Voltar a Minhas organizações</Link></p></section></main>;
}
