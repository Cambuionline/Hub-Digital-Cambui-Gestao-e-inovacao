'use client';
import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';

type Member={id:string;name:string;role:string};
const roles:Record<string,string>={usuario:'Usuário',empreendedor:'Empreendedor',investidor:'Investidor',mentor:'Mentor',prestador_servicos:'Prestador de serviços'};

export default function ApprovedMembers({user}:{user:User}){
 const [members,setMembers]=useState<Member[]>([]);
 const [cursor,setCursor]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [search,setSearch]=useState('');
 useEffect(()=>{
  let active=true;
  setMembers([]);setCursor(null);setLoading(true);setError('');
  void (async()=>{
   try{
    let next:string|null=null;
    do{
     const token=await user.getIdToken();
     const params=new URLSearchParams();if(next)params.set('cursor',next);
     const response=await fetch('/api/member-directory?'+params,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
     const data=await response.json() as {members?:Member[];nextCursor?:string|null;error?:string};
     if(!response.ok)throw Error(data.error??'Consulta indisponível.');
     if(!active)return;
     setMembers(old=>[...old,...(data.members??[])]);
     next=data.nextCursor??null;setCursor(next);
    }while(next&&active);
   }catch(e){if(active)setError(e instanceof Error?e.message:'Consulta indisponível.');}
   finally{if(active)setLoading(false);}
  })();
  return()=>{active=false;};
 },[user]);
 const needle=search.trim().toLocaleLowerCase('pt-BR');
 const visible=members.filter(m=>(m.name+' '+(roles[m.role]??m.role)).toLocaleLowerCase('pt-BR').includes(needle));
 return <section aria-label="Membros aprovados do HUB">
  <h2>Membros aprovados do HUB</h2>
  <label>Buscar membro<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Nome ou perfil"/></label>
  {loading&&<p role="status">Carregando membros...</p>}
  {error&&<p role="alert">{error}</p>}
  {!loading&&!error&&visible.length===0&&<p>Nenhum membro encontrado.</p>}
  <div className="directory-grid">{visible.map(m=><article className="directory-card" key={m.id}>
   <h3>{m.name}</h3><p>{roles[m.role]??m.role}</p><span>Perfil aprovado</span>
  </article>)}</div>
 </section>;
}
