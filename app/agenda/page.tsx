'use client';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import {onAuthStateChanged,type User} from 'firebase/auth';
import {createFirebaseClient} from '@/lib/firebase';
import {hubRoomName} from '@/lib/hub-rooms';
import {businessDate} from '@/lib/business-date';
import {ManagedHeading,ManagedCopy} from '@/components/site-presentation';
import MemberNavigation from '@/components/member-navigation';
type Announcement={id:string;kind:string;title:string;description:string;room:string|null;sessionId:string|null;startAt:string|null;endAt:string|null;startDate:string|null;endDate:string|null;deadline:string|null;capacity:number|null;registeredCount:number;waitlistCount:number};
const labels:Record<string,string>={event:'Evento',course:'Curso',opportunity:'Oportunidade',workshop:'Workshop',mentoring:'Mentoria',incubation:'Incubação',acceleration:'Aceleração',meeting:'Reunião',consulting:'Consultoria'};
const date=(v:string|null)=>v?new Date(v+'T12:00:00-03:00').toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Não informado';
const time=(v:string)=>new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'});
export default function AgendaHub(){
 const [user,setUser]=useState<User|null>(null),[items,setItems]=useState<Announcement[]>([]),[cursor,setCursor]=useState<string|null>(null);
 const [enrollments,setEnrollments]=useState<Record<string,string>>({}),[busy,setBusy]=useState(''),[status,setStatus]=useState('Carregando publicações...');
 const [feedback,setFeedback]=useState(''),[filter,setFilter]=useState('all'),[search,setSearch]=useState('');
 const paged=useRef(false),version=useRef(0),inFlight=useRef(false);
 useEffect(()=>onAuthStateChanged(createFirebaseClient().auth,u=>{version.current++;inFlight.current=false;paged.current=false;setUser(u);setItems([]);setCursor(null);setEnrollments({});if(!u)setStatus('Faça login para consultar a agenda.');}),[]);
 const load=useCallback(async(after:string|null=null,quiet=false)=>{
  if(!user||inFlight.current)return;
  inFlight.current=true;const current=version.current;
  if(!quiet)setStatus(after?'Carregando mais atividades...':'Carregando publicações...');
  try{
   const token=await user.getIdToken(),headers={Authorization:'Bearer '+token};
   const res=await fetch('/api/announcements'+(after?'?cursor='+encodeURIComponent(after):''),{headers,cache:'no-store'});
   if(!res.ok)throw Error('Consulta indisponível ('+res.status+'). Atualize a agenda.');
   const data=await res.json() as {items:Announcement[];nextCursor:string|null};
   if(current!==version.current)return;
   setItems(old=>after?[...old,...data.items.filter(a=>!old.some(b=>b.id===a.id))]:data.items);
   setCursor(data.nextCursor);if(after)paged.current=true;else paged.current=false;
   setStatus('');
   const r=await fetch('/api/enrollments',{headers,cache:'no-store'});
   if(r.ok&&current===version.current){const rows=await r.json() as {items:{announcementId:string;status:string}[]};setEnrollments(Object.fromEntries(rows.items.map(x=>[x.announcementId,x.status])));}
  }catch(e){if(current===version.current)setStatus(e instanceof Error?e.message:'Falha ao consultar a agenda.');}
  finally{if(current===version.current)inFlight.current=false;}
 },[user]);
 useEffect(()=>{
  if(!user)return;
  void load();
  const refresh=()=>{if(document.visibilityState==='visible'&&!paged.current)void load(null,true);};
  const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);
  return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);};
 },[user,load]);
 async function toggle(id:string,remove:boolean){
  if(!user)return;setBusy(id);setFeedback('');
  try{
   const token=await user.getIdToken(),res=await fetch('/api/enrollments',{method:remove?'DELETE':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({announcementId:id})});
   const data=await res.json();if(!res.ok)throw Error(data.error??'Falha na inscrição');
   setEnrollments(old=>({...old,[id]:remove?'cancelled':data.status}));
   setItems(old=>old.map(a=>a.id!==id?a:{...a,registeredCount:Math.max(0,a.registeredCount+(remove?(enrollments[id]==='registered'?-1:0):(data.status==='registered'?1:0))),waitlistCount:Math.max(0,a.waitlistCount+(remove?(enrollments[id]==='waitlisted'?-1:0):(data.status==='waitlisted'?1:0)))}));
   setFeedback(remove?'Inscrição cancelada.':data.status==='waitlisted'?'Inscrição na lista de espera.':'Inscrição confirmada.');
  }catch(e){setFeedback(e instanceof Error?e.message:'Falha na inscrição.');}finally{setBusy('');}
 }
 const filtered=items.filter(a=>(filter==='all'||a.kind===filter)&&(a.title+' '+a.description+' '+(a.room?hubRoomName(a.room):'')).toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
 return <main className="admin-shell"><div className="admin-panel member-dashboard"><MemberNavigation/><span className="eyebrow dark">HUB DIGITAL CAMBUÍ</span><ManagedHeading page="agenda"/><p><ManagedCopy id="agenda.1"/></p>
  <div style={{display:'flex',gap:12,flexWrap:'wrap',margin:'20px 0'}}>
   <label>Categoria <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todas</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <label>Pesquisar <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Título, descrição ou sala"/></label>
   <button disabled={!user||status.startsWith('Carregando')} onClick={()=>void load()}>Atualizar agenda</button>
  </div>
  {status&&<p role="status">{status}</p>}{feedback&&<p role="status">{feedback}</p>}
  {!status&&!filtered.length&&<p><ManagedCopy id="agenda.2"/></p>}
  <div className="review-list">{filtered.map(a=>{
   const end=a.kind==='opportunity'?a.deadline:a.endDate,expired=!!end&&end<businessDate();
   const enrolled=enrollments[a.id],remove=enrolled==='registered'||enrolled==='waitlisted';
   return <article className="review-item" key={a.id}><div><strong>{a.title}</strong><p>{labels[a.kind]??'Atividade'} · {expired?'Prazo encerrado':'Publicado'}</p><p>{a.description}</p>
    {a.room&&<p><strong>{hubRoomName(a.room)}</strong></p>}
    {a.startAt&&a.endAt?<p>{time(a.startAt)} até {time(a.endAt)} · horário de Brasília</p>:<p>{a.kind==='opportunity'?'Prazo final: '+date(a.deadline):'De '+date(a.startDate)+' até '+date(a.endDate)}</p>}
    {a.capacity!=null&&<p>Vagas: {a.registeredCount}/{a.capacity} · Lista de espera: {a.waitlistCount}</p>}
    {enrolled&&<p>Sua inscrição: {enrolled==='registered'?'Confirmada':enrolled==='waitlisted'?'Lista de espera':enrolled==='cancelled'?'Cancelada':enrolled}</p>}
   </div><div className="review-actions"><Link className="button" href={'/agenda/'+encodeURIComponent(a.id)}>Ver informações</Link>
    {a.room&&a.sessionId&&<Link className="button" href={'/salas/'+encodeURIComponent(a.room)+'/'+encodeURIComponent(a.sessionId)}>Abrir sala</Link>}
    {a.kind!=='opportunity'&&<button disabled={!!busy||(expired&&!remove)} onClick={()=>void toggle(a.id,remove)}>{busy===a.id?'Processando...':remove?'Cancelar inscrição':expired?'Encerrado':'Inscrever-me'}</button>}
   </div></article>;
  })}</div>
  {cursor&&<button disabled={status.startsWith('Carregando')} onClick={()=>void load(cursor)}>Carregar mais atividades</button>}
  <p><Link href="/perfil">Voltar ao perfil</Link></p></div></main>;
}
