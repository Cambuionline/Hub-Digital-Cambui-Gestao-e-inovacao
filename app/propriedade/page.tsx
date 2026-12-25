'use client';
import {useEffect,useState} from 'react';
import {onAuthStateChanged,type User} from 'firebase/auth';
import Link from 'next/link';
import {createFirebaseClient} from '@/lib/firebase';
import MemberNavigation from '@/components/member-navigation';
type Organization={id:string;name:string;role:string};
type Transfer={status:string;targetUid:string;expiresAtMs:number};
export default function OwnershipPage(){
 const [user,setUser]=useState<User|null>(null),[orgs,setOrgs]=useState<Organization[]>([]),[tenant,setTenant]=useState(''),[notice,setNotice]=useState('Verificando acesso...');
 useEffect(()=>{let live=true;const stop=onAuthStateChanged(createFirebaseClient().auth,async u=>{if(!live)return;setUser(u);setOrgs([]);setTenant('');
  if(!u||!u.emailVerified){setNotice('Entre com uma conta verificada.');return;}
  try{const token=await u.getIdToken(),r=await fetch('/api/tenant-memberships',{headers:{Authorization:'Bearer '+token},cache:'no-store'});const d=await r.json() as {organizations?:Organization[];error?:string};if(!r.ok)throw Error(d.error??'Consulta indisponível.');
   if(live){const list=d.organizations??[];setOrgs(list);setTenant(list[0]?.id??'');setNotice(list.length?'':'Nenhuma organização ativa.');}
  }catch(e){if(live)setNotice(e instanceof Error?e.message:'Consulta indisponível.');}
 });return()=>{live=false;stop();};},[]);
 const org=orgs.find(o=>o.id===tenant);
 return <main className="admin-shell"><section className="admin-panel member-dashboard" style={{maxWidth:800,margin:'36px auto'}}><MemberNavigation/><h1>Propriedade empresarial</h1><p role="status">{notice}</p>
 {!user&&<Link href="/login">Entrar</Link>}{orgs.length>0&&<label>Organização<select value={tenant} onChange={e=>setTenant(e.target.value)}>{orgs.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
 {user&&org&&<TransferPanel key={JSON.stringify([user.uid,org.id])} user={user} tenantId={org.id}/>}</section></main>;
}
function TransferPanel({user,tenantId}:{user:User;tenantId:string}){
 const [owner,setOwner]=useState(false),[transfer,setTransfer]=useState<Transfer|null>(null),[target,setTarget]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 async function request(init?:RequestInit){const token=await user.getIdToken(),r=await fetch('/api/tenant-ownership'+(init?'':'?'+new URLSearchParams({tenantId})),{...init,headers:{...init?.headers,Authorization:'Bearer '+token},cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error??'Operação indisponível.');return d;}
 async function load(){const d=await request() as {owner:boolean;transfer:Transfer|null};setOwner(d.owner);setTransfer(d.transfer);}
 useEffect(()=>{let live=true;setBusy(true);void load().catch(e=>{if(live)setNotice(e instanceof Error?e.message:'Consulta indisponível.');}).finally(()=>{if(live)setBusy(false);});return()=>{live=false;};},[tenantId,user]);
 async function change(action:'propose'|'accept'|'cancel'){if(busy)return;
  const prompt=action==='accept'?'Aceitar a propriedade desta organização?':action==='propose'?'Propor a transferência de propriedade para este membro? Após o aceite, você será gestor.':'Cancelar a solicitação de transferência?';
  if(!window.confirm(prompt))return;setBusy(true);setNotice('');try{await request({method:action==='propose'?'POST':'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(action==='propose'?{tenantId,targetUid:target.trim()}:{tenantId,action})});setTarget('');await load();setNotice('Operação registrada.');}catch(e){setNotice(e instanceof Error?e.message:'Falha na operação.');}finally{setBusy(false);}}
 const pending=transfer?.status==='pending'&&transfer.expiresAtMs>Date.now();
 return <section><p>Uma transferência exige proposta do proprietário e aceite do membro designado. Ambos precisam ter entrado na conta nos últimos 10 minutos.</p><p>O proprietário anterior passa a gestor após o aceite.</p>
 {pending&&<p>Solicitação pendente até {new Date(transfer!.expiresAtMs).toLocaleString('pt-BR')}. Destinatário — {transfer!.targetUid}</p>}
 {owner&&pending&&<button disabled={busy} onClick={()=>void change('cancel')}>Cancelar proposta</button>}
 {pending&&transfer?.targetUid===user.uid&&<button disabled={busy} onClick={()=>void change('accept')}>Aceitar propriedade</button>}
 {owner&&!pending&&<form onSubmit={e=>{e.preventDefault();void change('propose');}}><label>Identificador do membro ativo<input required maxLength={150} value={target} onChange={e=>setTarget(e.target.value)}/></label><button disabled={busy||!target.trim()}>Propor transferência</button></form>}
 <p role="status">{notice}</p><Link href="/organizacoes">Minhas organizações</Link></section>;
}
