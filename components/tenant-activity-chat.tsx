'use client';
import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';
type Message={id:string;uid:string;text:string;createdAt:string};
export default function TenantActivityChat({tenantId,activityId,user,onClose}:{tenantId:string;activityId:string;user:User;onClose:()=>void}){
 const [messages,setMessages]=useState<Message[]>([]),[cursor,setCursor]=useState<string|null>(null),[text,setText]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 async function fetchPage(next?:string){
  const token=await user.getIdToken(),q=new URLSearchParams({tenantId,activityId});if(next)q.set('cursor',next);
  const res=await fetch('/api/tenant-chat?'+q,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
  const data=await res.json() as {items?:Message[];nextCursor?:string|null;error?:string};if(!res.ok)throw Error(data.error??'Consulta indisponível.');
  const page=[...(data.items??[])].reverse();setMessages(old=>next?[...page,...old]:page);setCursor(data.nextCursor??null);
 }
 useEffect(()=>{let live=true;setBusy(true);void fetchPage().catch(e=>{if(live)setNotice(e instanceof Error?e.message:'Consulta indisponível.');}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[tenantId,activityId,user]);
 async function refresh(next?:string){if(busy)return;setBusy(true);setNotice('');try{await fetchPage(next);}catch(e){setNotice(e instanceof Error?e.message:'Consulta indisponível.');}finally{setBusy(false);}}
 async function send(){if(busy||!text.trim())return;setBusy(true);setNotice('');try{
  const token=await user.getIdToken(),res=await fetch('/api/tenant-chat',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({tenantId,activityId,text})});
  const data=await res.json() as {error?:string};if(!res.ok)throw Error(data.error??'Falha ao enviar.');setText('');await fetchPage();setNotice('Mensagem enviada.');
 }catch(e){setNotice(e instanceof Error?e.message:'Falha ao enviar.');}finally{setBusy(false);}}
 return <section aria-label="Conversa da atividade" className="review-item"><h3>Conversa da atividade</h3><p>Visível a inscritos confirmados e gestores autorizados.</p>
 <button type="button" onClick={onClose}>Fechar conversa</button> <button type="button" disabled={busy} onClick={()=>void refresh()}>Atualizar</button>
 {cursor&&<button type="button" disabled={busy} onClick={()=>void refresh(cursor)}>Mensagens anteriores</button>}
 <div aria-live="polite">{messages.map(m=><article key={m.id} style={{padding:8,borderBottom:'1px solid #ddd'}}><small>{m.uid===user.uid?'Você':m.uid} · {new Date(m.createdAt).toLocaleString('pt-BR')}</small><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{m.text}</p></article>)}</div>
 <form onSubmit={e=>{e.preventDefault();void send();}}><label>Mensagem<textarea maxLength={2000} required value={text} onChange={e=>setText(e.target.value)}/></label><button className="button" disabled={busy||!text.trim()}>Enviar</button></form><p role="status">{notice}</p></section>;
}
