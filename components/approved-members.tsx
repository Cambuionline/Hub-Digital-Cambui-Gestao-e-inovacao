'use client';
import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';

type Member={id:string;name:string;role:string};
type Card={name:string;role:string;bio:string;email:string;contact:string};
type Detail={name:string;card:Card|null;hasConversation:boolean;status:'direct'|'accepted'|'incoming'|'pending'|'none'|'rejected'};
type Thread={uid:string;name:string;status:string;incoming:boolean};
type Message={id:string;text:string;mine:boolean;createdAt:string|null};
const roles:Record<string,string>={usuario:'Usuário',empreendedor:'Empreendedor',investidor:'Investidor',mentor:'Mentor',prestador_servicos:'Prestador de serviços'};
export async function networkRequest(user:User,query:URLSearchParams,method='GET',body?:object){
 const token=await user.getIdToken();
 const r=await fetch('/api/member-network?'+query,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const data=await r.json();if(!r.ok)throw Error(data.error??'Operação indisponível.');return data;
}
export default function ApprovedMembers({user}:{user:User}){
 const [members,setMembers]=useState<Member[]>([]),[threads,setThreads]=useState<Thread[]>([]);
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[search,setSearch]=useState('');
 const [selected,setSelected]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{
  let active=true;setMembers([]);setThreads([]);setLoading(true);setError('');
  void (async()=>{
   try{
    let cursor:string|null=null;
    do{
     const token=await user.getIdToken(),params=new URLSearchParams();if(cursor)params.set('cursor',cursor);
     const response=await fetch('/api/member-directory?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
     const data=await response.json() as {members?:Member[];nextCursor?:string|null;error?:string};
     if(!response.ok)throw Error(data.error??'Consulta indisponível.');
     if(!active)return;
     setMembers(old=>[...old,...(data.members??[])]);cursor=data.nextCursor??null;
    }while(cursor&&active);
    cursor=null;
    do{
     const params=new URLSearchParams({inbox:'1'});if(cursor)params.set('cursor',cursor);
     const data=await networkRequest(user,params) as {threads:Thread[];nextCursor:string|null};
     if(!active)return;
     setThreads(old=>[...old,...data.threads]);cursor=data.nextCursor;
    }while(cursor&&active);
   }catch(e){if(active)setError(e instanceof Error?e.message:'Consulta indisponível.');}
   finally{if(active)setLoading(false);}
  })();
  return()=>{active=false;};
 },[user,revision]);
 const needle=search.trim().toLocaleLowerCase('pt-BR');
 const visible=members.filter(m=>m.id!==user.uid&&(m.name+' '+(roles[m.role]??m.role)).toLocaleLowerCase('pt-BR').includes(needle));
 return <section aria-label="Membros do HUB">
  <h2>Membros do HUB</h2>
  <label>Buscar membro<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nome ou perfil"/></label>
  {loading&&<p role="status">Carregando membros...</p>}
  {error&&<p role="alert">{error}</p>}
  {selected&&<MemberDetail key={selected} user={user} uid={selected} onClose={()=>setSelected('')} onChange={()=>setRevision(n=>n+1)}/>}
  {!loading&&!error&&visible.length===0&&<p>Nenhum membro encontrado.</p>}
  <div className="directory-grid">{visible.map(m=><article className="directory-card" key={m.id}>
   <h3>{m.name}</h3><p>{roles[m.role]??m.role}</p>
   <button type="button" onClick={()=>setSelected(m.id)}>Ver opções</button>
  </article>)}</div>
  <h3>Solicitações e conexões</h3>
  {threads.map(t=><article className="directory-card" key={t.uid}><strong>{t.name}</strong>
   <p>{t.status==='pending'?(t.incoming?'Solicitação recebida':'Aguardando aceite'):t.status==='accepted'?'Conexão aceita':'Solicitação encerrada'}</p>
   <button type="button" onClick={()=>setSelected(t.uid)}>Abrir conexão</button>
  </article>)}
 </section>;
}

function MemberDetail({user,uid,onClose,onChange}:{user:User;uid:string;onClose:()=>void;onChange:()=>void}){
 const [detail,setDetail]=useState<Detail|null>(null),[messages,setMessages]=useState<Message[]>([]);
 const [text,setText]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(){
  const d=await networkRequest(user,new URLSearchParams({uid})) as Detail;setDetail(d);
  if(d.hasConversation){
   const m=await networkRequest(user,new URLSearchParams({uid,messages:'1'})) as {messages:Message[]};setMessages(m.messages);
  }else setMessages([]);
 }
 useEffect(()=>{let active=true;void load().catch(e=>{if(active)setError(e.message)});return()=>{active=false};},[uid,user]);
 async function action(action:'request'|'accept'|'reject'|'send'){
  if(busy)return;setBusy(true);setError('');
  try{await networkRequest(user,new URLSearchParams(),'POST',{uid,action,...(action==='send'?{text}:{})});if(action==='send')setText('');await load();onChange();}
  catch(e){setError(e instanceof Error?e.message:'Operação indisponível.');}
  finally{setBusy(false);}
 }
 return <section className="directory-card" aria-label="Conexão com membro">
  <button type="button" onClick={onClose}>Fechar</button>
  {error&&<p role="alert">{error}</p>}
  {detail&&<><h3>{detail.name}</h3>
   {detail.status==='none'&&<button disabled={busy} onClick={()=>void action('request')}>Solicitar conexão</button>}
   {detail.status==='pending'&&<p>Aguardando aceite.</p>}
   {detail.status==='rejected'&&<p>Solicitação recusada.</p>}
   {detail.status==='incoming'&&<><p>Solicitação recebida.</p><button disabled={busy} onClick={()=>void action('accept')}>Aceitar conexão</button> <button disabled={busy} onClick={()=>void action('reject')}>Recusar</button></>}
   {detail.card&&<><h4>Perfil</h4><p>{roles[detail.card.role]??detail.card.role}</p>{detail.card.bio&&<p>{detail.card.bio}</p>}
    <h4>Contatos disponíveis</h4>{detail.card.email&&<p>E-mail: {detail.card.email}</p>}{detail.card.contact&&<p>{detail.card.contact}</p>}
    {!detail.card.email&&!detail.card.contact&&<p>Nenhum contato compartilhado.</p>}
    <h4>Mensagens</h4>{messages.map(m=><article key={m.id}><strong>{m.mine?'Você':detail.name}</strong><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{m.text}</p></article>)}
    {detail.hasConversation&&<button type="button" disabled={busy} onClick={()=>void load().catch(e=>setError(e.message))}>Atualizar mensagens</button>}
    <form onSubmit={e=>{e.preventDefault();void action('send');}}><label>Mensagem<textarea value={text} maxLength={2000} required onChange={e=>setText(e.target.value)}/></label><button disabled={busy||!text.trim()}>Enviar mensagem</button></form>
   </>}
  </>}
 </section>;
}
