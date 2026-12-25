import {NextRequest,NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {AccessToken} from 'livekit-server-sdk';
import {adminDb} from '@/lib/firestore-admin';
import {requireApprovedMember as requireMember} from '@/lib/approved-member';
import {tenantProfileApproved} from '@/lib/tenant-profile';
import {limitedBody,BodyTooLarge} from '@/lib/limited-body';
import {canAccessTenantResource,type Membership} from '@/lib/tenant-permissions';
import {tenantVideoRole,videoTokenSeconds} from '@/lib/tenant-video';

export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const valid=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
export async function POST(req:NextRequest){
 try{
  const actor=await requireMember(req);if(!actor)return reply({error:'Autenticação necessária'},401);
  if(process.env.HUB_TENANT_VIDEO_ENABLED!=='true')return reply({error:'Vídeo empresarial desabilitado até homologação'},503);
  if(Number(req.headers.get('content-length')??0)>1024)return reply({error:'Dados excedem limite'},413);
  let raw:string;try{raw=new TextDecoder().decode(await limitedBody(req,1024));}
  catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem limite'},413);throw e;}
  let p:unknown;try{p=JSON.parse(raw);}catch{return reply({error:'JSON inválido'},400);}
  if(!p||typeof p!=='object'||Array.isArray(p))return reply({error:'Dados inválidos'},400);
  const {tenantId,activityId,sessionId}=p as Record<string,unknown>;
  if(!valid(tenantId)||!valid(activityId)||!valid(sessionId))return reply({error:'Dados inválidos'},400);
  const tenant=adminDb().collection('tenants').doc(tenantId),activity=tenant.collection('activities').doc(activityId);
  const decision=await adminDb().runTransaction(async tx=>{
   if(!await tenantProfileApproved(tx,actor.uid))return null;
   const [t,m,a,s,e]=await Promise.all([tx.get(tenant),tx.get(tenant.collection('members').doc(actor.uid)),tx.get(activity),tx.get(activity.collection('sessions').doc(sessionId)),tx.get(activity.collection('tenantActivityEnrollments').doc(actor.uid))]);
   if(!t.exists||t.get('status')!=='active'||!m.exists||!a.exists||a.get('tenantId')!==tenantId||!s.exists||s.get('tenantId')!==tenantId||s.get('activityId')!==activityId)return null;
   const membership=m.data() as Membership;
   const activeMember=canAccessTenantResource({actorUid:actor.uid,tenantId,permission:'sessions.read',membership});
   const manage=canAccessTenantResource({actorUid:actor.uid,tenantId,permission:'sessions.manage',membership});
   const registered=e.exists&&e.get('uid')===actor.uid&&e.get('tenantId')===tenantId&&e.get('activityId')===activityId&&e.get('status')==='registered';
   const now=Date.now(),endMs=s.get('endMs');
   const role=tenantVideoRole({activeMember,manage,registered,activityStatus:a.get('status'),sessionStatus:s.get('status'),startMs:s.get('startMs'),endMs,now});
   return role&&typeof endMs==='number'?{role,endMs}:null;
  },{readOnly:true});
  if(!decision)return reply({error:'Acesso à sessão negado'},403);
  const host=process.env.LIVEKIT_URL??'',key=process.env.LIVEKIT_API_KEY??'',secret=process.env.LIVEKIT_API_SECRET??'';
  let url:URL;try{url=new URL(host);}catch{return reply({error:'Vídeo indisponível'},503);}
  if(url.protocol!=='wss:'||url.username||url.password||url.search||url.hash||!key||!secret)return reply({error:'Vídeo indisponível'},503);
  const ttl=videoTokenSeconds(decision.endMs,Date.now());if(ttl<1)return reply({error:'Sessão encerrada'},403);
  const roomName='hub-tenant-'+createHash('sha256').update(JSON.stringify([tenantId,activityId,sessionId])).digest('hex');
  const token=new AccessToken(key,secret,{identity:actor.uid,name:decision.role==='presenter'?'Gestor':'Participante',ttl});
  token.addGrant({roomJoin:true,room:roomName,canPublish:decision.role==='presenter',canPublishData:decision.role==='presenter',canSubscribe:true});
  return reply({serverUrl:host,token:await token.toJwt(),roomName,endsAt:decision.endMs,role:decision.role});
 }catch{return reply({error:'Não foi possível autorizar o vídeo'},503);}
}
