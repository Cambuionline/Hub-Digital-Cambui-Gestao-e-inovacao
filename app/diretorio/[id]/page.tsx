import {notFound} from 'next/navigation';
import OrganizationProfileView from '@/components/organization-profile-view';
export default async function OrganizationProfile({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!/^[A-Za-z0-9_-]{10,120}$/.test(id))notFound();
 return <OrganizationProfileView id={id}/>;
}
