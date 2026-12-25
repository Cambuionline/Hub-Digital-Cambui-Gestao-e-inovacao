import {NextRequest,NextResponse} from 'next/server';
import {getApps} from 'firebase-admin/app';
import {adminDb} from '@/lib/firestore-admin';
import {requireSuperadmin} from '@/lib/admin-guard';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
async function emailCheck(){
 const key=process.env.RESEND_API_KEY,from=process.env.HUB_EMAIL_FROM??'';
 if(!key||!from)return 'unconfigured';
 const address=(/<([^<>]+)>/.exec(from)?.[1]??from).trim(),domain=address.split('@')[1]?.toLowerCase();
 if(!domain)return 'unconfigured';
 try{
  const res=await fetch('https://api.resend.com/domains',{headers:{Authorization:'Bearer '+key},cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!res.ok)return 'unverified';
  const data=await res.json() as {data?:{name?:string;status?:string}[]};
  return data.data?.some(d=>d.name?.toLowerCase()===domain&&d.status==='verified')?'domain_verified':'unverified';
 }catch{return 'unverified';}
}
async function backupCheck(){
 try{
  adminDb();
  const app=getApps().find(a=>a.name==='hub-admin'),credential=app?.options.credential,project=process.env.FIREBASE_ADMIN_PROJECT_ID;
  if(!credential||!project)return {status:'unverified'};
  const token=await credential.getAccessToken();
  const headers={Authorization:'Bearer '+token.access_token};
  const base='https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(project);
  const get=(url:string)=>fetch(url,{headers,cache:'no-store',signal:AbortSignal.timeout(8000)});
  const database=await get(base+'/databases/(default)');
  if(!database.ok)return {status:'unverified'};
  const details=await database.json() as {locationId?:string};
  if(!details.locationId||!/^[a-z0-9-]+$/.test(details.locationId))return {status:'unverified'};
  const [schedules,backups]=await Promise.all([get(base+'/databases/(default)/backupSchedules'),get(base+'/locations/'+details.locationId+'/backups')]);
  if(!schedules.ok||!backups.ok)return {status:'unverified'};
  const s=await schedules.json() as {backupSchedules?:unknown[]},b=await backups.json() as {backups?:unknown[]};
  return {status:'checked',schedules:s.backupSchedules?.length??0,backups:b.backups?.length??0};
 }catch{return {status:'unverified'};}
}
export async function GET(req:NextRequest){
 try{
  if(!await requireSuperadmin(req))return reply({error:'Acesso restrito'},403);
  const [email,backup]=await Promise.all([emailCheck(),backupCheck()]);
  return reply({email,backup,checkedAt:new Date().toISOString()});
 }catch{return reply({error:'Consulta indisponível'},503);}
}
