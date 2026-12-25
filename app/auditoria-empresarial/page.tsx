'use client';
import {ManagedHeading,ManagedCopy} from '@/components/site-presentation';

import {useEffect,useState,useRef} from 'react';
import {onAuthStateChanged,type User} from 'firebase/auth';
import Link from 'next/link';
import {createFirebaseClient} from '@/lib/firebase';
import MemberNavigation from '@/components/member-navigation';

type Organization={id:string;name:string;role:string};
type Entry={id:string;action:string;createdAt:string;actorUid:string|null;targetUid:string|null;resourceId:string|null};
export default function TenantAudit(){
 const [user,setUser]=useState<User|null>(null),[orgs,setOrgs]=useState<Organization[]>([]),[tenant,setTenant]=useState('');
 const [items,setItems]=useState<Entry[]>([]),[cursor,setCursor]=useState<string|null>(null),[message,setMessage]=useState('Verificando acesso...'),[busy,setBusy]=useState(false);
 const generation=useRef(0);
 useEffect(()=>{let live=true;const stop=onAuthStateChanged(createFirebaseClient().auth,async u=>{
  generation.current++;if(!live)return;setUser(u);setOrgs([]);setTenant('');setItems([]);setCursor(null);
  if(!u||!u.emailVerified){setMessage('Entre com um e-mail verificado.');return;}
  try{const token=await u.getIdToken();const res=await fetch('/api/tenant-memberships',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const data=await res.json() as {organizations?:Organization[];error?:string};if(!res.ok)throw Error(data.error??'Consulta indisponível.');
   if(!live)return;const list=data.organizations??[];setOrgs(list);setTenant(list[0]?.id??'');setMessage(list.length?'':'Nenhuma organização ativa.');
  }catch(e){if(live)setMessage(e instanceof Error?e.message:'Consulta indisponível.');}
 });return()=>{live=false;generation.current++;stop();};},[]);
 async function load(u:User,id:string,version:number,next?:string){
  setBusy(true);setMessage('');
  try{const token=await u.getIdToken(),params=new URLSearchParams({tenantId:id});if(next)params.set('cursor',next);
   const res=await fetch('/api/tenant-audit?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const data=await res.json() as {items?:Entry[];nextCursor?:string|null;error?:string};if(!res.ok)throw Error(data.error??'Consulta indisponível.');
   if(version!==generation.current)return;setItems(old=>next?[...old,...(data.items??[])]:data.items??[]);setCursor(data.nextCursor??null);
  }catch(e){if(version===generation.current)setMessage(e instanceof Error?e.message:'Consulta indisponível.');}
  finally{if(version===generation.current)setBusy(false);}
 }
 useEffect(()=>{const version=++generation.current;setItems([]);setCursor(null);setBusy(false);if(user&&tenant)void load(user,tenant,version);return()=>{generation.current++;};},[user,tenant]);
 return <main className="admin-shell"><section className="admin-panel member-dashboard" style={{maxWidth:900,margin:'36px auto'}}><MemberNavigation/>
 <ManagedHeading page="auditoria-empresarial"/><p><ManagedCopy id="auditoria-empresarial.1"/></p>
 <p role="status">{message}</p>{!user&&<Link href="/login">Entrar</Link>}
 {orgs.length>0&&<label>Organização<select value={tenant} onChange={e=>setTenant(e.target.value)}>{orgs.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
 {busy&&<p><ManagedCopy id="auditoria-empresarial.2"/></p>}{!busy&&tenant&&!message&&items.length===0&&<p><ManagedCopy id="auditoria-empresarial.3"/></p>}
 <div className="review-list">{items.map(e=><article className="review-item" key={e.id}><strong>{e.action}</strong><span>{new Date(e.createdAt).toLocaleString('pt-BR')}</span><p>Responsável: {e.actorUid??'Indisponível'}</p>{e.targetUid&&<p>Destinatário: {e.targetUid}</p>}{e.resourceId&&<p>Recurso: {e.resourceId}</p>}</article>)}</div>
 {cursor&&user&&<button disabled={busy} onClick={()=>void load(user,tenant,generation.current,cursor)}>Carregar mais</button>}
 </section></main>;
}
