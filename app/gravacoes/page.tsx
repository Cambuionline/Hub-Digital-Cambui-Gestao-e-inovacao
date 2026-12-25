'use client';
import {useEffect,useState} from 'react';
import {onAuthStateChanged,type User} from 'firebase/auth';
import {createFirebaseClient} from '@/lib/firebase';
import MemberNavigation from '@/components/member-navigation';
import LocalRecordingRecovery from '@/components/local-recording-recovery';
type Item={id:string;title:string;room:string;sessionId:string;createdAt:string|null};
export default function Recordings(){
 const [user,setUser]=useState<User|null>(null),[items,setItems]=useState<Item[]>([]),[cursor,setCursor]=useState<string|null>(null);
 const [video,setVideo]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(u:User,next?:string){
  setBusy(true);setError('');try{
   const token=await u.getIdToken(),res=await fetch('/api/live-recordings'+(next?'?cursor='+encodeURIComponent(next):''),{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const data=await res.json();if(!res.ok)throw Error(data.error);
   setItems(old=>next?[...old,...data.items]:data.items);setCursor(data.nextCursor);
  }catch(e){setError(e instanceof Error?e.message:'Falha ao consultar gravações');}finally{setBusy(false);}
 }
 useEffect(()=>onAuthStateChanged(createFirebaseClient().auth,u=>{setUser(u);setVideo('');setItems([]);setCursor(null);if(u)void load(u);}),[]);
 async function open(id:string){
  if(!user)return;setBusy(true);setError('');setVideo('');
  try{const token=await user.getIdToken(),res=await fetch('/api/live-recordings/'+encodeURIComponent(id),{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const data=await res.json();if(!res.ok)throw Error(data.error);setVideo(data.url);
  }catch(e){setError(e instanceof Error?e.message:'Falha ao abrir gravação');}finally{setBusy(false);}
 }
 return <main className="admin-shell"><div className="admin-panel member-dashboard"><MemberNavigation/>
  <h1>Gravações de atividades</h1><p>Workshops, cursos e palestras disponibilizados para o seu perfil.</p>
  {!user&&<p>Entre na plataforma para consultar as gravações.</p>}{error&&<p role="alert">{error}</p>}
  {user&&<LocalRecordingRecovery key={user.uid} user={user}/>}
  {video&&<section><video controls playsInline src={video} style={{width:'100%',maxWidth:900}}/><button onClick={()=>setVideo('')}>Fechar vídeo</button></section>}
  {user&&items.length===0&&!busy&&<p>Nenhuma gravação disponível nesta página.</p>}
  {items.map(item=><article key={item.id} className="review-item"><strong>{item.title}</strong> <button disabled={busy} onClick={()=>void open(item.id)}>Assistir</button></article>)}
  {cursor&&<button disabled={busy||!user} onClick={()=>user&&void load(user,cursor)}>Carregar mais</button>}
 </div></main>;
}
