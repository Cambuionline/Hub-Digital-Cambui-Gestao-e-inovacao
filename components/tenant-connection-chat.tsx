'use client';
import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';
type Message={id:string;fromTenantId:string;text:string;createdAt:string};
export default function TenantConnectionChat({user,tenantId,id,canSend,onClose}:{user:User;tenantId:string;id:string;canSend:boolean;onClose:()=>void}){
 const [messages,setMessages]=useState<Message[]>([]),[cursor,setCursor]=useState<string|null>(null),[text,setText]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 async function load(next?:string){const token=await user.getIdToken(),q=new URLSearchParams({tenantId,id});if(next)q.set('cursor',next);
  const res=await fetch('/api/tenant-connection-messages?'+q,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
  const d=await res.json() as {items?:Message[];nextCursor?:string|null;error?:string};if(!res.ok)throw Error(d.error??'Consulta indisponível.');
  const page=[...(d.items??[])].reverse();setMessages(old=>next?[...page,...old]:page);setCursor(d.nextCursor??null);
 }
 useEffect(()=>{let live=true;setBusy(true);void load().catch(e=>{if(live)setNotice(e instanceof Error?e.message:'Consulta indisponível.');}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[user,tenantId,id]);
 async function refresh(next?:string){if(busy)return;setBusy(true);setNotice('');try{await load(next);}catch(e){setNotice(e instanceof Error?e.message:'Consulta indisponível.');}finally{setBusy(false);}}
 async function send(){if(busy||!text.trim())return;setBusy(true);setNotice('');try{const token=await user.getIdToken();const res=await fetch('/api/tenant-connection-messages',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({tenantId,id,text})});const d=await res.json() as {error?:string};if(!res.ok)throw Error(d.error??'Falha ao enviar.');setText('');await load();setNotice('Mensagem enviada.');}catch(e){setNotice(e instanceof Error?e.message:'Falha ao enviar.');}finally{setBusy(false);}}
 return <section className="review-item"><h3>Conversa entre organizações</h3><button onClick={onClose}>Fechar</button> <button disabled={busy} onClick={()=>void refresh()}>Atualizar</button>
 {cursor&&<button disabled={busy} onClick={()=>void refresh(cursor)}>Mensagens anteriores</button>}
 <div aria-live="polite">{messages.map(m=><article key={m.id}><small>{m.fromTenantId===tenantId?'Sua organização':'Outra organização'} · {new Date(m.createdAt).toLocaleString('pt-BR')}</small><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{m.text}</p></article>)}</div>
 {canSend&&<form onSubmit={e=>{e.preventDefault();void send();}}><label>Mensagem<textarea required maxLength={2000} value={text} onChange={e=>setText(e.target.value)}/></label><button disabled={busy||!text.trim()}>Enviar</button></form>}<p role="status">{notice}</p></section>;
}
