import {NextRequest,NextResponse} from 'next/server';
import {FieldValue} from 'firebase-admin/firestore';
import {requireSuperadmin,requireRecentSuperadmin} from '@/lib/admin-guard';
import {adminDb} from '@/lib/firestore-admin';
import {defaultSettings,validateSettings} from '@/lib/site-settings';
import {readSiteSettings,referencedAssets,recoverySettings} from '@/lib/site-settings-store';
import {BodyTooLarge,limitedBody} from '@/lib/limited-body';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:NextRequest){
 try{
  if(req.nextUrl.searchParams.get('admin')==='1'){
   if(!await requireSuperadmin(req))return reply({error:'Acesso restrito.'},403);
   const doc=await adminDb().doc('siteSettings/current').get();
   const settings=doc.exists?validateSettings(doc.data()):null;
   if(doc.exists&&!settings)return reply({settings:recoverySettings(doc.get('revision')),recoveryRequired:true});
   return reply({settings:settings??defaultSettings()});
  }
  return reply({settings:await readSiteSettings()});
 }catch{return reply({error:'Configurações indisponíveis.'},503);}
}
export async function PUT(req:NextRequest){
 try{
  const admin=await requireRecentSuperadmin(req);if(!admin)return reply({error:'Acesso restrito. Entre novamente para confirmar sua identidade.'},403);
  let raw:string;
  try{raw=new TextDecoder().decode(await limitedBody(req,700000));}
  catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem o limite.'},413);throw e;}
  let data:unknown;try{data=JSON.parse(raw);}catch{return reply({error:'JSON inválido.'},400);}
  const settings=validateSettings(data);if(!settings)return reply({error:'Configurações inválidas.'},400);
  const db=adminDb(),ref=db.doc('siteSettings/current'),assets=[...referencedAssets(settings)];
  await db.runTransaction(async tx=>{
   const current=await tx.get(ref);
   const revision=current.exists?recoverySettings(current.get('revision')).revision:0;
   if(revision!==settings.revision)throw Error('CONFLICT');
   if(assets.length){const docs=await tx.getAll(...assets.map(id=>db.doc('siteAssets/'+id)));if(docs.some(d=>!d.exists))throw Error('ASSET');}
   tx.set(ref,{...settings,revision:settings.revision+1,updatedAt:FieldValue.serverTimestamp()});
   tx.create(db.collection('auditLogs').doc(),{actorUid:admin.uid,action:'site.settings.published',resource:'siteSettings/current',revision:settings.revision+1,createdAt:FieldValue.serverTimestamp()});
  });
  return reply({settings:{...settings,revision:settings.revision+1}});
 }catch(e){const code=e instanceof Error?e.message:'';
  return reply({error:code==='CONFLICT'?'Configurações alteradas por outro gestor. Recarregue antes de salvar.':code==='ASSET'?'Imagem não encontrada.':'Falha ao publicar configurações.'},code==='CONFLICT'?409:code==='ASSET'?400:503);}
}
