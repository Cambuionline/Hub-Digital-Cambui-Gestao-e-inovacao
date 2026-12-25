import {ManagedHeading,ManagedCopy} from '@/components/site-presentation';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {adminDb} from '@/lib/firestore-admin';
import MemberNavigation from '@/components/member-navigation';
import OrganizationContact from '@/components/organization-contact';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const types:Record<string,string>={empresa:'Empresa',startup:'Startup',ict:'Instituição científica e tecnológica',ong:'ONG',governo:'Órgão público',investidor_institucional:'Investidor institucional',outra:'Outra'};
export default async function OrganizationProfile({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!/^[A-Za-z0-9_-]{10,120}$/.test(id))notFound();
 const doc=await adminDb().collection('organizations').doc(id).get();
 if(!doc.exists||doc.get('status')!=='approved')notFound();
 const name=String(doc.get('name')??'Organização').slice(0,160);
 const type=String(doc.get('type')??'outra');
 const description=String(doc.get('description')??'').slice(0,1000);
 const logo=String(doc.get('logoUrl')??'');
 return <main className="admin-shell"><div className="admin-panel member-dashboard">
  <MemberNavigation/><p><Link href="/diretorio">Voltar ao diretório</Link></p>
  <span className="eyebrow dark">Perfil da organização</span>
  {logo&&<img src={logo} alt={'Logomarca de '+name} style={{width:140,height:110,objectFit:'contain'}}/>}
  <ManagedHeading page="organizacao-perfil" fallback={name}/><p>{types[type]??type}</p>
  <section><h2><ManagedCopy id="organizacao-perfil.1"/></h2><p style={{whiteSpace:'pre-wrap'}}>{description||'Descrição ainda não informada.'}</p></section>
  <OrganizationContact organizationId={id}/>
 </div></main>;
}
