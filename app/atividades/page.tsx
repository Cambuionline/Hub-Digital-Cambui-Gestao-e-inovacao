'use client';
import {ManagedHeading,ManagedCopy} from '@/components/site-presentation';

import {useEffect,useState,useCallback,useRef} from 'react';
import {onAuthStateChanged,type User} from 'firebase/auth';
import Link from 'next/link';
import {createFirebaseClient} from '@/lib/firebase';
import {ACTIVITY_KINDS,type ActivityStatus} from '@/lib/tenant-activity';
import type {PublicationKind} from '@/lib/publication-dates';
import MemberNavigation from '@/components/member-navigation';
import TenantActivityChat from '@/components/tenant-activity-chat';
import TenantRoomSchedule from '@/components/tenant-room-schedule';

type Organization={id:string;name:string;role:string};
type Activity={id:string;kind:PublicationKind;title:string;description:string;status:ActivityStatus;startDate:string|null;endDate:string|null;deadline:string|null;capacity:number|null;registeredCount:number;waitlistCount:number};
const labels:Record<PublicationKind,string>={event:'Evento',course:'Curso',opportunity:'Oportunidade',workshop:'Oficina',mentoring:'Mentoria',incubation:'Incubação',acceleration:'Aceleração',meeting:'Reunião',consulting:'Consultoria'};
const statusLabels:Record<ActivityStatus,string>={draft:'Rascunho',published:'Publicada',cancelled:'Cancelada'};
export default function TenantActivities(){
 const requestVersion=useRef(0);
 const [user,setUser]=useState<User|null>(null),[orgs,setOrgs]=useState<Organization[]>([]),[tenant,setTenant]=useState('');
 const [items,setItems]=useState<Activity[]>([]),[cursor,setCursor]=useState<string|null>(null),[message,setMessage]=useState('Verificando acesso...');
 const [kind,setKind]=useState<PublicationKind>('event'),[title,setTitle]=useState(''),[description,setDescription]=useState('');
 const [startDate,setStart]=useState(''),[endDate,setEnd]=useState(''),[deadline,setDeadline]=useState(''),[editing,setEditing]=useState(''),[busy,setBusy]=useState(false);
 const [capacity,setCapacity]=useState(''),[enrollments,setEnrollments]=useState<Record<string,string>>({});
 const [chat,setChat]=useState('');
 const [schedule,setSchedule]=useState('');
 useEffect(()=>{
  let live=true;const stop=onAuthStateChanged(createFirebaseClient().auth,async u=>{
   if(!live)return;setUser(u);setOrgs([]);setTenant('');
   if(!u||!u.emailVerified){setMessage('Entre com um e-mail verificado.');return;}
   try{const token=await u.getIdToken();const res=await fetch('/api/tenant-memberships',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    const data=await res.json() as {organizations?:Organization[];error?:string};if(!res.ok)throw Error(data.error??'Falha na consulta.');
    if(!live)return;const list=data.organizations??[];setOrgs(list);
    const previous=window.sessionStorage.getItem('hub_active_tenant');setTenant(list.find(o=>o.id===previous)?.id??list[0]?.id??'');
    setMessage(list.length?'':'Nenhuma organização ativa.');
   }catch(e){if(live)setMessage(e instanceof Error?e.message:'Falha na consulta.');}
  });return()=>{live=false;stop();};
 },[]);
 const load=useCallback(async(next?:string)=>{
  if(!user||!tenant)return;
  const version=requestVersion.current;
  const token=await user.getIdToken();const params=new URLSearchParams({tenantId:tenant});if(next)params.set('cursor',next);
  const res=await fetch('/api/tenant-activities?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
  const data=await res.json() as {items?:Activity[];nextCursor?:string|null;error?:string};
  if(!res.ok)throw Error(data.error??'Falha ao consultar atividades.');
  const ids=(data.items??[]).filter(a=>a.status==='published'&&a.kind!=='opportunity').map(a=>a.id);
  let statuses:Record<string,string>={};
  if(ids.length){const q=new URLSearchParams({tenantId:tenant,ids:ids.join(',')});const r=await fetch('/api/tenant-enrollments?'+q,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const d=await r.json() as {items?:{activityId:string;status:string}[];error?:string};if(!r.ok)throw Error(d.error??'Falha ao consultar inscrições.');statuses=Object.fromEntries((d.items??[]).map(i=>[i.activityId,i.status]));}
  if(version!==requestVersion.current)return;
  setItems(old=>next?[...old,...(data.items??[])]:data.items??[]);setEnrollments(old=>next?{...old,...statuses}:statuses);setCursor(data.nextCursor??null);
 },[user,tenant]);
 useEffect(()=>{
  let live=true;requestVersion.current++;setItems([]);setEnrollments({});setChat('');setSchedule('');setCursor(null);setEditing('');setTitle('');setDescription('');setStart('');setEnd('');setDeadline('');setCapacity('');setBusy(false);
  if(user&&tenant){setBusy(true);void load().catch(e=>{if(live)setMessage(e instanceof Error?e.message:'Consulta indisponível.');}).finally(()=>{if(live)setBusy(false);});}
  return()=>{live=false;requestVersion.current++;};
 },[load,user,tenant]);
 const current=orgs.find(o=>o.id===tenant),manage=!!current&&['owner','coordinator','manager'].includes(current.role);
 function reset(){setEditing('');setTitle('');setDescription('');setKind('event');setStart('');setEnd('');setDeadline('');setCapacity('');}
 async function mutate(action:'create'|'edit'|'publish'|'cancel',id?:string){
  if(!user||!tenant||busy)return;
  if(action==='cancel'&&!window.confirm('Cancelar esta atividade? A ação é definitiva.'))return;
  setBusy(true);setMessage('');
  try{
   const token=await user.getIdToken();
   const payload={tenantId:tenant,id:id??editing,action,kind,title,description,startDate,endDate,deadline,capacity};
   const res=await fetch('/api/tenant-activities',{method:action==='create'?'POST':'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const data=await res.json() as {error?:string};if(!res.ok)throw Error(data.error??'Falha ao salvar.');
   if(action==='create'||action==='edit')reset();
   await load();setMessage('Atividade atualizada.');
  }catch(e){setMessage(e instanceof Error?e.message:'Falha ao salvar.');}finally{setBusy(false);}
 }
 async function enroll(id:string,cancel:boolean){if(!user||!tenant||busy)return;if(cancel&&!window.confirm('Cancelar sua inscrição?'))return;setBusy(true);setMessage('');
  try{const token=await user.getIdToken();const res=await fetch('/api/tenant-enrollments',{method:cancel?'DELETE':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({tenantId:tenant,activityId:id})});
   const data=await res.json() as {error?:string;status?:string};if(!res.ok)throw Error(data.error??'Falha na inscrição.');await load();setMessage(data.status==='waitlisted'?'Inscrição na lista de espera.':cancel?'Inscrição cancelada.':'Inscrição confirmada.');
  }catch(e){setMessage(e instanceof Error?e.message:'Falha na inscrição.');}finally{setBusy(false);}}
 function edit(a:Activity){setEditing(a.id);setKind(a.kind);setTitle(a.title);setDescription(a.description);setStart(a.startDate??'');setEnd(a.endDate??'');setDeadline(a.deadline??'');setCapacity(a.capacity==null?'':String(a.capacity));}
 return <main className="admin-shell"><section className="admin-panel member-dashboard" style={{maxWidth:900,margin:'36px auto'}}><MemberNavigation/><ManagedHeading page="atividades"/><p><ManagedCopy id="atividades.1"/></p>
 <p role="status">{message}</p>{!user&&<Link href="/login">Entrar</Link>}
 {orgs.length>0&&<label>Organização<select value={tenant} disabled={busy} onChange={e=>{setTenant(e.target.value);window.sessionStorage.setItem('hub_active_tenant',e.target.value);}}>{orgs.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
 {manage&&<form onSubmit={e=>{e.preventDefault();void mutate(editing?'edit':'create');}} style={{display:'grid',gap:12,marginTop:24}}>
 <h2>{editing?'Editar rascunho':'Nova atividade'}</h2>
 <label>Tipo<select value={kind} onChange={e=>setKind(e.target.value as PublicationKind)}>{ACTIVITY_KINDS.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label>
 <label>Título<input required minLength={5} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label>
 <label>Descrição<textarea required minLength={10} maxLength={1000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
 {kind==='opportunity'?<label>Data limite<input type="date" required value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>:<><label>Início<input type="date" required value={startDate} onChange={e=>setStart(e.target.value)}/></label><label>Encerramento<input type="date" required value={endDate} onChange={e=>setEnd(e.target.value)}/></label></>}
 {kind!=='opportunity'&&<label>Capacidade (vazio para ilimitada)<input type="number" min="1" max="10000" step="1" value={capacity} onChange={e=>setCapacity(e.target.value)}/></label>}
 <button className="button" disabled={busy} type="submit">{editing?'Salvar rascunho':'Criar rascunho'}</button>{editing&&<button type="button" onClick={reset}>Cancelar edição</button>}</form>}
 {tenant&&<><h2><ManagedCopy id="atividades.2"/></h2>{items.length===0?<p><ManagedCopy id="atividades.3"/></p>:<div className="review-list">{items.map(a=><article key={a.id} className="review-item"><strong>{a.title}</strong><span>{labels[a.kind]} · {statusLabels[a.status]}</span><p>{a.description}</p><p>{a.deadline??[a.startDate,a.endDate].filter(Boolean).join(' até ')}</p>
 {manage&&a.status==='draft'&&<><button disabled={busy} onClick={()=>edit(a)}>Editar</button><button disabled={busy} onClick={()=>void mutate('publish',a.id)}>Publicar</button></>}
 {a.status==='published'&&a.kind!=='opportunity'&&<><p>Inscritos: {a.registeredCount} / {a.capacity??'ilimitado'} · Espera: {a.waitlistCount}</p>
 {enrollments[a.id]==='registered'||enrollments[a.id]==='waitlisted'?<><p>{enrollments[a.id]==='registered'?'Inscrição confirmada':'Na lista de espera'}</p><button disabled={busy} onClick={()=>void enroll(a.id,true)}>Cancelar inscrição</button></>:<button disabled={busy} onClick={()=>void enroll(a.id,false)}>Inscrever-se</button>}</>}
 {a.kind!=='opportunity'&&a.status==='published'&&(manage||enrollments[a.id]==='registered')&&<button type="button" onClick={()=>setChat(chat===a.id?'':a.id)}>Conversa</button>}
 {chat===a.id&&user&&<TenantActivityChat key={JSON.stringify([user.uid,tenant,a.id])} tenantId={tenant} activityId={a.id} user={user} onClose={()=>setChat('')}/>}
 {a.kind!=='opportunity'&&a.status==='published'&&(manage||enrollments[a.id]==='registered')&&<button type="button" onClick={()=>setSchedule(schedule===a.id?'':a.id)}>Reservas de salas</button>}
 {schedule===a.id&&user&&<TenantRoomSchedule key={JSON.stringify([user.uid,tenant,a.id])} tenantId={tenant} activityId={a.id} user={user} manage={manage} onClose={()=>setSchedule('')}/>}
 {manage&&a.status!=='cancelled'&&<button disabled={busy} onClick={()=>void mutate('cancel',a.id)}>Cancelar atividade</button>}</article>)}</div>}
 {cursor&&<button disabled={busy} onClick={()=>{setBusy(true);void load(cursor).catch(e=>setMessage(e instanceof Error?e.message:'Falha na consulta.')).finally(()=>setBusy(false));}}>Carregar mais</button>}</>}
 <p><Link href="/empresas">Contexto empresarial</Link></p></section></main>;
}
