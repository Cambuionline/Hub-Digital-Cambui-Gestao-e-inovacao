'use client';
import {useEffect,useState} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import Link from 'next/link';
import {createFirebaseClient} from '@/lib/firebase';
import {ManagedCopy,ManagedHeading} from '@/components/site-presentation';
import MemberNavigation from '@/components/member-navigation';
import OrganizationContact from '@/components/organization-contact';
type Organization={id:string;name:string;type:string;description:string;logoUrl:string};
const types:Record<string,string>={empresa:'Empresa',startup:'Startup',ict:'Instituição científica e tecnológica',ong:'ONG',governo:'Órgão público',investidor_institucional:'Investidor institucional',outra:'Outra'};
export default function OrganizationProfileView({id}:{id:string}){
 const [org,setOrg]=useState<Organization|null>(null),[message,setMessage]=useState('Verificando acesso...');
 useEffect(()=>{
  let active=true,generation=0;
  const unsubscribe=onAuthStateChanged(createFirebaseClient().auth,async user=>{
   const current=++generation;setOrg(null);
   if(!user){setMessage('Entre com uma conta aprovada para consultar o perfil.');return;}
   try{
    const token=await user.getIdToken();
    const response=await fetch('/api/directory/'+encodeURIComponent(id),{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    const data=await response.json() as {organization?:Organization;error?:string};
    if(!active||current!==generation)return;
    if(!response.ok||!data.organization){setMessage(data.error??'Perfil indisponível.');return;}
    setOrg(data.organization);setMessage('');
   }catch{if(active&&current===generation)setMessage('Consulta indisponível.');}
  });
  return()=>{active=false;unsubscribe();};
 },[id]);
 return <main className="admin-shell"><div className="admin-panel member-dashboard">
  <MemberNavigation/><p><Link href="/diretorio">Voltar ao diretório</Link></p>
  {message&&<p role="status">{message}</p>}
  {org&&<><span className="eyebrow dark">Perfil da organização</span>
   {org.logoUrl&&<img src={org.logoUrl} alt={'Logomarca de '+org.name} style={{width:140,height:110,objectFit:'contain'}}/>}
   <ManagedHeading page="organizacao-perfil" fallback={org.name}/><p>{types[org.type]??org.type}</p>
   <section><h2><ManagedCopy id="organizacao-perfil.1"/></h2><p style={{whiteSpace:'pre-wrap'}}>{org.description||'Descrição ainda não informada.'}</p></section>
   <OrganizationContact organizationId={id}/></>}
 </div></main>;
}
