import {NextRequest,NextResponse} from 'next/server';
import {FieldValue} from 'firebase-admin/firestore';
import {requireMember,type MemberDenial} from '@/lib/member-guard';
import {adminDb} from '@/lib/firestore-admin';
import {validateProfile} from '@/lib/profile-validation';
export const runtime='nodejs';
const noStore={'Cache-Control':'no-store'};
function reply(body:object,status=200){return NextResponse.json(body,{status,headers:noStore});}
const identity=requireMember;
export async function GET(req:NextRequest){
 let stage:'identity'|'profile-read'='identity';
 const diagnostic:{reason?:MemberDenial}={};
 try{const user=await identity(req,reason=>{diagnostic.reason=reason;console.warn('hub.profile.denied',{reason})});
 if(!user){
  if(diagnostic.reason==='profile-disabled'||diagnostic.reason==='profile-deleted'||diagnostic.reason==='invalid-uid')
   return reply({error:'Acesso ao perfil restrito.',code:diagnostic.reason},403);
  return reply({error:'Autenticação e e-mail verificado são obrigatórios.'},401);
 }
 stage='profile-read';
 const doc=await adminDb().collection('users').doc(user.uid).get();
 return reply({profile:doc.exists?doc.data():null});
 }catch(error){
 const code=error&&typeof error==='object'&&'code' in error?String(error.code):'';
 const reason=['7','permission-denied'].includes(code)?'permission-denied':['16','unauthenticated'].includes(code)?'unauthenticated':['14','unavailable'].includes(code)?'unavailable':error instanceof Error&&error.message==='Firebase Admin SDK não configurado'?'configuration-missing':'service-error';
 console.error('hub.profile.failure',{stage,reason});
 return reply({error:'Não foi possível consultar o perfil.'},503)}
}
export async function POST(req:NextRequest){
 try{
  const user=await identity(req);if(!user)return reply({error:'Autenticação e e-mail verificado são obrigatórios.'},401);
  if(Number(req.headers.get('content-length')??'0')>4096)return reply({error:'Dados excedem o limite.'},413);
  const raw=await req.text();if(raw.length>4096)return reply({error:'Dados excedem o limite.'},413);
  let payload:unknown;try{payload=JSON.parse(raw)}catch{return reply({error:'JSON inválido.'},400)}
  if(!payload||typeof payload!=='object'||Array.isArray(payload))return reply({error:'Dados inválidos.'},400);
  const p=payload as Record<string,unknown>;
  const validation=validateProfile({displayName:typeof p.displayName==='string'?p.displayName:'',role:typeof p.role==='string'?p.role:'',organizationName:typeof p.organizationName==='string'?p.organizationName:undefined,organizationType:typeof p.organizationType==='string'?p.organizationType:undefined,description:typeof p.description==='string'?p.description:undefined});
  if(!validation.valid)return reply({errors:validation.errors},400);
  const ref=adminDb().collection('users').doc(user.uid);
  const outcome=await adminDb().runTransaction(async tx=>{const existing=await tx.get(ref);
   if(existing.exists)return {created:false};
   tx.create(ref,{uid:user.uid,email:user.email,displayName:validation.normalized.displayName,roleRequested:validation.normalized.role,status:'pending_review',organizationName:validation.normalized.organizationName,organizationType:validation.normalized.organizationType,description:validation.normalized.description,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});return {created:true};
  });
  return reply({ok:true,created:outcome.created,status:outcome.created?'pending_review':'already_exists'},outcome.created?201:200);
 }catch{return reply({error:'Não foi possível salvar o perfil. Verifique a configuração do servidor.'},503)}
}
