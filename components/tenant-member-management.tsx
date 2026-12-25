'use client';
import {useCallback,useEffect,useState} from 'react';
import type {User} from 'firebase/auth';
import {TENANT_ROLES,type TenantRole} from '@/lib/tenant-permissions';

type Member={uid:string;role:TenantRole;status:'active'|'suspended'|'revoked'|'invited'};
const roles=TENANT_ROLES.filter(r=>r!=='owner');
const labels:Record<TenantRole,string>={owner:'Proprietário',coordinator:'Coordenador',manager:'Gestor',finance:'Financeiro',marketing:'Marketing',sales:'Vendas',support:'Suporte',member:'Membro'};
const statuses:Record<Member['status'],string>={active:'Ativo',suspended:'Suspenso',revoked:'Revogado',invited:'Convite pendente'};

export default function TenantMemberManagement({tenantId,user}:{tenantId:string;user:User}){
 const [members,setMembers]=useState<Member[]>([]),[drafts,setDrafts]=useState<Record<string,TenantRole>>({}),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[cursor,setCursor]=useState<string|null>(null);
 const load=useCallback(async(next?:string)=>{
  const token=await user.getIdToken();
  const params=new URLSearchParams({tenantId});if(next)params.set('cursor',next);
  const res=await fetch('/api/tenant-members?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
  const data=await res.json() as {members?:Member[];nextCursor?:string|null;error?:string};
  if(!res.ok)throw Error(data.error??'Falha ao consultar membros.');
  const list=data.members??[];
  setMembers(old=>next?[...old,...list]:list);setDrafts(old=>({...((next)?old:{}),...Object.fromEntries(list.map(m=>[m.uid,m.role]))}));setCursor(data.nextCursor??null);
 },[tenantId,user]);
 useEffect(()=>{let live=true;setLoading(true);void load().catch(e=>{if(live)setMessage(e instanceof Error?e.message:'Consulta indisponível.');}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[load]);
 async function change(m:Member,status:'active'|'suspended'|'revoked',role:TenantRole){
  if(busy||m.role==='owner'||m.status==='revoked'||m.status==='invited')return;
  if(status==='revoked'&&!window.confirm('Revogar o acesso deste membro? Esta ação não poderá ser desfeita por esta tela.'))return;
  setBusy(true);setMessage('');
  try{
   const token=await user.getIdToken();
   const res=await fetch('/api/tenant-members',{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({tenantId,uid:m.uid,role,status})});
   const data=await res.json() as {error?:string};
   if(!res.ok)throw Error(data.error??'Falha ao atualizar membro.');
   await load();setMessage('Vínculo atualizado.');
  }catch(e){setMessage(e instanceof Error?e.message:'Falha ao atualizar membro.');}finally{setBusy(false);}
 }
 async function cancel(m:Member){
  if(busy||!window.confirm('Cancelar este convite pendente?'))return;
  setBusy(true);setMessage('');
  try{
   const token=await user.getIdToken();
   const res=await fetch('/api/tenant-invitations',{method:'DELETE',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({tenantId,uid:m.uid})});
   const data=await res.json() as {error?:string};
   if(!res.ok)throw Error(data.error??'Falha ao cancelar convite.');
   await load();setMessage('Convite cancelado.');
  }catch(e){setMessage(e instanceof Error?e.message:'Falha ao cancelar convite.');}finally{setBusy(false);}
 }
 return <section style={{marginTop:28}}><h2>Membros e convites</h2>
 <p role="status">{message}</p>{loading?<p>Carregando membros...</p>:members.length===0?<p>Nenhum membro encontrado.</p>:<div className="review-list">{members.map(m=><article key={m.uid} className="review-item">
 <strong>Identificador {m.uid}</strong><span>{labels[m.role]??m.role} · {statuses[m.status]??m.status}</span>
 {m.role!=='owner'&&(m.status==='active'||m.status==='suspended')&&<>
 <label>Função<select value={drafts[m.uid]??m.role} disabled={busy} onChange={e=>setDrafts(d=>({...d,[m.uid]:e.target.value as TenantRole}))}>{roles.map(r=><option key={r} value={r}>{labels[r]}</option>)}</select></label>
 <button type="button" disabled={busy||drafts[m.uid]===m.role} onClick={()=>void change(m,m.status==='active'?'active':'suspended',drafts[m.uid]??m.role)}>Salvar função</button>
 <button type="button" disabled={busy} onClick={()=>void change(m,m.status==='active'?'suspended':'active',m.role)}>{m.status==='active'?'Suspender':'Reativar'}</button>
 <button type="button" disabled={busy} onClick={()=>void change(m,'revoked',m.role)}>Revogar acesso</button></>}
 {m.status==='invited'&&<button type="button" disabled={busy} onClick={()=>void cancel(m)}>Cancelar convite</button>}
 </article>)}</div>}
 {cursor&&<button type="button" disabled={busy} onClick={()=>{setBusy(true);void load(cursor).catch(e=>setMessage(e instanceof Error?e.message:'Consulta indisponível.')).finally(()=>setBusy(false));}}>Carregar mais membros</button>}
 </section>;
}
