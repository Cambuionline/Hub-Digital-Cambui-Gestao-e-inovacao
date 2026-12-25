'use client';
import {ManagedHeading,ManagedCopy} from '@/components/site-presentation';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {createFirebaseClient} from '@/lib/firebase';
import type {DirectoryEntry} from '@/lib/directory-search';
import MemberNavigation from '@/components/member-navigation';
type Connection={id:string;organizationId:string;status:string};
const categories=[['','Todas as categorias'],['empresa','Empresas'],['startup','Startups'],['ict','ICTs'],['ong','ONGs'],['governo','Governo'],['investidor_institucional','Investidores'],['outra','Outras']];
export default function Directory(){
 const [query,setQuery]=useState(''),[category,setCategory]=useState(''),[items,setItems]=useState<DirectoryEntry[]>([]),[cursor,setCursor]=useState<string|null>(null);
 const [message,setMessage]=useState(''),[loading,setLoading]=useState(true),[sending,setSending]=useState(''),[inbox,setInbox]=useState<Connection[]>([]);
 const generation=useRef(0);
 async function load(next?:string,version=generation.current){
  const params=new URLSearchParams({q:query,category});if(next)params.set('cursor',next);
  const auth=createFirebaseClient().auth;await auth.authStateReady();const user=auth.currentUser;
  if(!user)throw Error('Entre com uma conta aprovada para consultar o diretório.');
  const token=await user.getIdToken();
  const r=await fetch('/api/directory?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store'});const d=await r.json() as {organizations?:DirectoryEntry[];nextCursor?:string|null;error?:string};
  if(!r.ok)throw Error(d.error??'Erro ao pesquisar.');if(version!==generation.current)return;
  setItems(old=>next?[...old,...(d.organizations??[])]:d.organizations??[]);setCursor(d.nextCursor??null);
 }
 useEffect(()=>{const version=++generation.current;setItems([]);setCursor(null);setLoading(true);setMessage('');
  const timer=setTimeout(()=>{void load(undefined,version).catch(e=>{if(version===generation.current)setMessage(e instanceof Error?e.message:'Erro ao pesquisar.');}).finally(()=>{if(version===generation.current)setLoading(false);});},300);
  return()=>{clearTimeout(timer);generation.current++;};
 },[query,category]);
 async function more(){const version=generation.current;setLoading(true);try{await load(cursor??undefined,version);}catch(e){if(version===generation.current)setMessage(e instanceof Error?e.message:'Erro ao pesquisar.');}finally{if(version===generation.current)setLoading(false);}}
 async function authRequest(path:string,body?:object){const user=createFirebaseClient().auth.currentUser;if(!user)throw Error('Entre na sua conta para continuar.');const token=await user.getIdToken();
  const r=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error??'Operação indisponível.');return d;}
 async function loadInbox(){try{const d=await authRequest('/api/connections/inbox') as {connections?:Connection[]};setInbox(d.connections??[]);}catch(e){setMessage(e instanceof Error?e.message:'Consulta indisponível.');}}
 async function decide(id:string,decision:'accepted'|'rejected'){setSending(id);try{await authRequest('/api/connections/inbox',{id,decision});await loadInbox();setMessage('Solicitação analisada.');}catch(e){setMessage(e instanceof Error?e.message:'Falha na decisão.');}finally{setSending('');}}
 async function connect(id:string){setSending(id);try{await authRequest('/api/connections',{organizationId:id});setMessage('Solicitação pessoal registrada.');}catch(e){setMessage(e instanceof Error?e.message:'Falha na conexão.');}finally{setSending('');}}
 return <main className="admin-shell"><div className="admin-panel member-dashboard"><MemberNavigation/><span className="eyebrow dark">HUB DIGITAL CAMBUÍ</span><ManagedHeading page="diretorio"/>
 <p><ManagedCopy id="diretorio.1"/></p><p><Link href="/conexoes-empresariais">Acessar conexões empresariais</Link></p>
 <div className="directory-filters"><label>Pesquisar<input value={query} onChange={e=>setQuery(e.target.value)} maxLength={100} placeholder="Nome, setor ou palavra-chave"/></label><label>Categoria<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></div>
 <p role="status">{message}</p>{loading&&<p><ManagedCopy id="diretorio.2"/></p>}{!loading&&items.length===0&&<p><ManagedCopy id="diretorio.3"/></p>}
 <div className="directory-grid">{items.map(org=><article key={org.id} className="directory-card">{org.logoUrl&&<img src={org.logoUrl} alt={`Logomarca de ${org.name}`} style={{width:110,height:90,objectFit:'contain'}}/>}<span className="eyebrow dark">{org.type.replaceAll('_',' ')}</span><h2><Link href={'/diretorio/'+encodeURIComponent(org.id)}>{org.name}</Link></h2><p>{org.description||'Perfil institucional aprovado'}</p><Link className="button" href={'/diretorio/'+encodeURIComponent(org.id)}>Ver perfil e contato</Link></article>)}</div>
 {cursor&&<button disabled={loading} onClick={()=>void more()}>Buscar mais resultados</button>}
 <section><h2><ManagedCopy id="diretorio.4"/></h2><button onClick={()=>void loadInbox()}>Consultar solicitações</button>{inbox.filter(c=>c.status==='pending').map(c=><article key={c.id} className="directory-card"><p>Solicitação para organização {c.organizationId}</p><button disabled={!!sending} onClick={()=>void decide(c.id,'accepted')}>Aceitar</button> <button disabled={!!sending} onClick={()=>void decide(c.id,'rejected')}>Recusar</button></article>)}</section>
 <p><Link href="/organizacoes">Cadastrar minha organização</Link></p></div></main>;
}
