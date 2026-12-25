'use client';
import {ManagedHeading,ManagedCopy} from '@/components/site-presentation';

import {useEffect,useState} from 'react';
import {onAuthStateChanged,type User} from 'firebase/auth';
import Link from 'next/link';
import {createFirebaseClient} from '@/lib/firebase';
import MemberNavigation from '@/components/member-navigation';
import TenantConnectionChat from '@/components/tenant-connection-chat';
import ApprovedMembers from '@/components/approved-members';
type Organization={id:string;name:string;role:string};
type Connection={id:string;side:'source'|'target';status:string;otherTenantId:string;otherName:string};
type DirectoryItem={id:string;name:string};
const labels:Record<string,string>={pending:'Pendente',accepted:'Aceita',rejected:'Recusada',cancelled:'Cancelada',revoked:'Encerrada'};
export default function Page(){
 const [user,setUser]=useState<User|null>(null),[orgs,setOrgs]=useState<Organization[]>([]),[tenant,setTenant]=useState(''),[notice,setNotice]=useState('Verificando acesso...');
 useEffect(()=>{let live=true;const stop=onAuthStateChanged(createFirebaseClient().auth,async u=>{
  if(!live)return;setUser(u);setOrgs([]);setTenant('');
  if(!u||!u.emailVerified){setNotice('Entre com uma conta verificada.');return;}
  try{const token=await u.getIdToken(),r=await fetch('/api/tenant-memberships',{headers:{Authorization:'Bearer '+token},cache:'no-store'});const d=await r.json() as {organizations?:Organization[];error?:string};if(!r.ok)throw Error(d.error??'Consulta indisponível.');
   if(live){const list=d.organizations??[];setOrgs(list);setTenant(list[0]?.id??'');setNotice('');}
  }catch(e){if(live)setNotice(e instanceof Error?e.message:'Consulta indisponível.');}
 });return()=>{live=false;stop();};},[]);
 const org=orgs.find(o=>o.id===tenant);
 return <main className="admin-shell"><section className="admin-panel member-dashboard" style={{maxWidth:900,margin:'36px auto'}}><MemberNavigation/><ManagedHeading page="conexoes-empresariais"/><p role="status">{notice}</p>{!user&&<Link href="/login">Entrar</Link>}
 {orgs.length>0&&<label>Organização<select value={tenant} onChange={e=>setTenant(e.target.value)}>{orgs.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
 {user?.emailVerified&&<ApprovedMembers key={user.uid} user={user}/>}
 {user&&org&&<Connections key={JSON.stringify([user.uid,org.id])} user={user} org={org}/>}</section></main>;
}
function Connections({user,org}:{user:User;org:Organization}){
 const [items,setItems]=useState<Connection[]>([]),[cursor,setCursor]=useState<string|null>(null),[query,setQuery]=useState(''),[results,setResults]=useState<DirectoryItem[]>([]);
 const [directoryCursor,setDirectoryCursor]=useState<string|null>(null);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[chat,setChat]=useState('');
 const manage=['owner','manager','sales'].includes(org.role);
 async function request(url:string,init?:RequestInit){const token=await user.getIdToken(),r=await fetch(url,{...init,headers:{...init?.headers,Authorization:'Bearer '+token},cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error??'Operação indisponível.');return d;}
 async function load(next?:string){const q=new URLSearchParams({tenantId:org.id});if(next)q.set('cursor',next);const d=await request('/api/tenant-connections?'+q) as {items:Connection[];nextCursor:string|null};setItems(old=>next?[...old,...d.items]:d.items);setCursor(d.nextCursor);}
 useEffect(()=>{let live=true;setBusy(true);void load().catch(e=>{if(live)setMessage(e instanceof Error?e.message:'Consulta indisponível.');}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[]);
 async function search(next?:string){if(busy||!query.trim())return;setBusy(true);setMessage('');try{const params=new URLSearchParams({q:query.trim()});if(next)params.set('cursor',next);const r=await fetch('/api/directory?'+params);const d=await r.json() as {organizations?:DirectoryItem[];items?:DirectoryItem[];nextCursor?:string|null;error?:string};if(!r.ok)throw Error(d.error??'Busca indisponível.');const found=(d.organizations??d.items??[]).filter(x=>x.id!==org.id);setResults(old=>next?[...old,...found]:found);setDirectoryCursor(d.nextCursor??null);}catch(e){setMessage(e instanceof Error?e.message:'Busca indisponível.');}finally{setBusy(false);}}
 async function change(action:'request'|'accepted'|'rejected'|'cancelled'|'revoked',id:string){if(busy)return;if(action!=='request'&&!window.confirm('Confirmar esta alteração na conexão?'))return;setBusy(true);setMessage('');try{
  await request('/api/tenant-connections',{method:action==='request'?'POST':'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(action==='request'?{tenantId:org.id,targetTenantId:id}:{tenantId:org.id,id,decision:action})});
  setChat('');await load();setMessage('Conexão atualizada.');
 }catch(e){setMessage(e instanceof Error?e.message:'Operação indisponível.');}finally{setBusy(false);}}
 return <><p role="status">{message}</p>{manage&&<form onSubmit={e=>{e.preventDefault();void search();}}><label>Buscar organização no diretório<input maxLength={100} required value={query} disabled={busy} onChange={e=>{setQuery(e.target.value);setResults([]);setDirectoryCursor(null);}}/></label><button disabled={busy}>Pesquisar</button></form>}
 {results.map(o=><article key={o.id} className="review-item"><strong>{o.name}</strong> <button disabled={busy} onClick={()=>void change('request',o.id)}>Solicitar conexão</button></article>)}
 {directoryCursor&&<button disabled={busy} onClick={()=>void search(directoryCursor)}>Buscar mais organizações</button>}
 <h2><ManagedCopy id="conexoes-empresariais.1"/></h2>{items.length===0&&<p><ManagedCopy id="conexoes-empresariais.2"/></p>}
 <div className="review-list">{items.map(c=><article key={c.id} className="review-item"><strong>{c.otherName||'Organização'}</strong><span>{labels[c.status]??c.status} · {c.side==='source'?'Enviada':'Recebida'}</span>
 {manage&&c.status==='pending'&&(c.side==='target'?<><button disabled={busy} onClick={()=>void change('accepted',c.id)}>Aceitar</button><button disabled={busy} onClick={()=>void change('rejected',c.id)}>Recusar</button></>:<button disabled={busy} onClick={()=>void change('cancelled',c.id)}>Cancelar solicitação</button>)}
 {c.status==='accepted'&&<><button onClick={()=>setChat(chat===c.id?'':c.id)}>Conversa</button>{manage&&<button disabled={busy} onClick={()=>void change('revoked',c.id)}>Encerrar conexão</button>}</>}
 {chat===c.id&&<TenantConnectionChat user={user} tenantId={org.id} id={c.id} canSend={manage} onClose={()=>setChat('')}/>}</article>)}</div>
 {cursor&&<button disabled={busy} onClick={()=>{setBusy(true);void load(cursor).catch(e=>setMessage(e instanceof Error?e.message:'Consulta indisponível.')).finally(()=>setBusy(false));}}>Carregar mais</button>}</>;
}
