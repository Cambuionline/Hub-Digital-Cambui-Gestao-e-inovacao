'use client';
import {useEffect,useState} from 'react';
import {onAuthStateChanged,type User} from 'firebase/auth';
import {createFirebaseClient} from '@/lib/firebase';
type Organization={id:string;name:string;type:string;role:string};
export default function Empresas(){
 const [user,setUser]=useState<User|null>(null),[email,setEmail]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[invites,setInvites]=useState<Array<{tenantId:string;organizationName:string;role:string}>>([]);
 const [items,setItems]=useState<Organization[]>([]),[selected,setSelected]=useState(''),[message,setMessage]=useState('Verificando seus vínculos empresariais...');
 useEffect(()=>{let cancelled=false;const {auth}=createFirebaseClient();const stop=onAuthStateChanged(auth,async user=>{if(!cancelled)setUser(user);if(!user){if(!cancelled)setMessage('Faça login para consultar suas organizações.');return;}try{const token=await user.getIdToken();const pending=await fetch('/api/tenant-invitations',{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(pending.ok&&!cancelled){const data=await pending.json();setInvites(data.invitations??[]);}const res=await fetch('/api/tenant-memberships',{headers:{Authorization:'Bearer '+token},cache:'no-store'});const data=await res.json() as {organizations?:Organization[];error?:string};if(!res.ok)throw Error(data.error??'Consulta indisponível');if(cancelled)return;const valid=data.organizations??[];setItems(valid);const previous=window.sessionStorage.getItem('hub_active_tenant');const next=valid.find(x=>x.id===previous)?.id??valid[0]?.id??'';setSelected(next);if(next)window.sessionStorage.setItem('hub_active_tenant',next);else window.sessionStorage.removeItem('hub_active_tenant');setMessage(valid.length?'Selecione a organização em que deseja trabalhar.':'Nenhuma organização ativa vinculada ao seu usuário.');}catch(e){if(!cancelled)setMessage(e instanceof Error?e.message:'Falha na consulta.');}});return()=>{cancelled=true;stop()};},[]);
 function choose(id:string){if(!items.some(item=>item.id===id))return;setSelected(id);window.sessionStorage.setItem('hub_active_tenant',id)}
 async function invitation(method:'POST'|'PATCH',tenantId:string){
  if(!user||busy)return;
  setBusy(true);setNotice('');
  try{
   const token=await user.getIdToken();
   const res=await fetch('/api/tenant-invitations',{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(method==='POST'?{tenantId,email:email.trim(),role:'member'}:{tenantId})});
   const data=await res.json();
   if(!res.ok)throw Error(data.error??'Não foi possível processar o convite.');
   if(method==='POST'){setEmail('');setNotice('Convite criado. A pessoa deve entrar e aceitar em Contexto empresarial.');}
   else{setInvites(v=>v.filter(i=>i.tenantId!==tenantId));setNotice('Convite aceito. Recarregue a página para selecionar a organização.');}
  }catch(e){setNotice(e instanceof Error?e.message:'Falha ao processar convite.');}finally{setBusy(false);}
 }
 const selectedOrg=items.find(item=>item.id===selected);
 return <main className="admin-shell"><section className="admin-panel" style={{maxWidth:760,margin:'36px auto'}}><span className="eyebrow dark">HUB DIGITAL CAMBUÍ</span><h1>Contexto empresarial</h1><p role="status">{message}</p>
 {items.length>0&&<><label htmlFor="organization">Organização ativa</label><select id="organization" value={selected} onChange={e=>choose(e.target.value)} style={{display:'block',width:'100%',padding:12,marginTop:8}}>{items.map(item=><option key={item.id} value={item.id}>{item.name} — {item.role}</option>)}</select><p>Esta seleção é apenas de interface. Cada operação deve validar novamente sua associação e permissões no servidor.</p></>}
 {selectedOrg?.role==='owner'&&<section><h2>Convidar membro</h2><p>O destinatário precisa ter uma conta ativa com e-mail verificado. O acesso básico será ativado após aceitar o convite.</p><form onSubmit={e=>{e.preventDefault();void invitation('POST',selectedOrg.id)}}><label>E-mail do convidado<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} style={{display:'block',width:'100%',padding:12}}/></label><p>Função — Membro</p><button className="button" disabled={busy} type="submit">Criar convite</button></form></section>}
 {invites.length>0&&<section><h2>Convites recebidos</h2>{invites.map(i=><p key={i.tenantId}>{i.organizationName} — {i.role} <button disabled={busy} onClick={()=>void invitation('PATCH',i.tenantId)}>Aceitar convite</button></p>)}</section>}
 <p role="status">{notice}</p><p><a href="/perfil">Voltar ao perfil</a></p></section></main>
}
