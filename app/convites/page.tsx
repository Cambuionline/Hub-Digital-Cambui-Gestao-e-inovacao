'use client';
import {ManagedHeading} from '@/components/site-presentation';

import {useEffect,useState} from 'react';
import {onAuthStateChanged,type User} from 'firebase/auth';
import {createFirebaseClient} from '@/lib/firebase';
import Link from 'next/link';
import MemberNavigation from '@/components/member-navigation';
type Invitation={tenantId:string;organizationName:string;role:string};
export default function Convites(){
 const [user,setUser]=useState<User|null>(null),[pending,setPending]=useState<Invitation[]>([]),[message,setMessage]=useState('Consultando convites...'),[busy,setBusy]=useState(false);
 useEffect(()=>{let live=true;const stop=onAuthStateChanged(createFirebaseClient().auth,async u=>{
  if(!live)return;setUser(u);setPending([]);
  if(!u||!u.emailVerified){setMessage('Entre com uma conta de e-mail verificado.');return;}
  try{const token=await u.getIdToken();const res=await fetch('/api/tenant-invitations',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const data=await res.json() as {invitations?:Invitation[];error?:string};if(!res.ok)throw Error(data.error??'Consulta indisponível.');
   if(live){const list=data.invitations??[];setPending(list);setMessage(list.length?'':'Nenhum convite pendente.');}
  }catch(e){if(live)setMessage(e instanceof Error?e.message:'Consulta indisponível.');}
 });return()=>{live=false;stop();};},[]);
 async function accept(tenantId:string){if(!user||busy)return;setBusy(true);setMessage('');
  try{const token=await user.getIdToken();const res=await fetch('/api/tenant-invitations',{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({tenantId})});
   const data=await res.json() as {error?:string};if(!res.ok)throw Error(data.error??'Falha ao aceitar convite.');
   setPending(list=>list.filter(i=>i.tenantId!==tenantId));setMessage('Convite aceito. A organização está disponível no contexto empresarial.');
  }catch(e){setMessage(e instanceof Error?e.message:'Falha ao aceitar convite.');}finally{setBusy(false);}
 }
 return <main className="admin-shell"><section className="admin-panel member-dashboard" style={{maxWidth:760,margin:'36px auto'}}><MemberNavigation/><ManagedHeading page="convites"/>
 <p role="status">{message}</p>{!user&&<Link href="/login">Entrar</Link>}
 <div className="review-list">{pending.map(i=><article key={i.tenantId} className="review-item"><strong>{i.organizationName}</strong><span>Função: {i.role}</span><button disabled={busy} onClick={()=>void accept(i.tenantId)}>Aceitar convite</button></article>)}</div>
 <p><Link href="/empresas">Contexto empresarial</Link> · <Link href="/organizacoes">Minhas organizações</Link></p>
 </section></main>;
}
