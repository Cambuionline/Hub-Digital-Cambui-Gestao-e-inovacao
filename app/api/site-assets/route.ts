import {NextRequest,NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
import sharp,{type Sharp} from 'sharp';
import {FieldValue} from 'firebase-admin/firestore';
import {requireSuperadmin} from '@/lib/admin-guard';
import {adminDb} from '@/lib/firestore-admin';
import {BodyTooLarge,limitedBody} from '@/lib/limited-body';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:NextRequest){
 try{
  const admin=await requireSuperadmin(req);if(!admin)return reply({error:'Acesso restrito.'},403);
  let body:ArrayBuffer;
  try{body=await limitedBody(req,3200000);}
  catch(e){if(e instanceof BodyTooLarge)return reply({error:'Imagem excede 3 MB.'},413);throw e;}
  const contentType=req.headers.get('content-type')??'';
  if(!contentType.toLowerCase().startsWith('multipart/form-data;'))return reply({error:'Formato inválido.'},415);
  const data=await new Response(body,{headers:{'Content-Type':contentType}}).formData(),file=data.get('file'),kind=data.get('kind');
  if(!(file instanceof File)||!['image/jpeg','image/png'].includes(file.type)||!['banner','logo'].includes(String(kind)))
   return reply({error:'Envie uma imagem JPG ou PNG válida.'},415);
  if(file.size>3000000||file.size<100)return reply({error:'Imagem deve ter até 3 MB.'},413);
  const input=Buffer.from(await file.arrayBuffer());
  let image:Sharp;
  try{
   image=sharp(input,{limitInputPixels:20000000,failOn:'error'}).rotate();
   const meta=await image.metadata();
   if(!['jpeg','png'].includes(meta.format??'')||(file.type==='image/png')!==(meta.format==='png'))throw Error('FORMAT');
  }catch{return reply({error:'Conteúdo de imagem inválido.'},415);}
  const logo=kind==='logo',width=logo?400:1600,height=logo?400:480;
  let output=await image.resize(width,height,{fit:logo?'contain':'cover',background:{r:255,g:255,b:255,alpha:0}}).webp({quality:82}).toBuffer();
  if(output.length>650000)output=await sharp(output).webp({quality:55}).toBuffer();
  if(output.length>650000)return reply({error:'Não foi possível otimizar a imagem.'},413);
  const db=adminDb(),id=randomUUID(),batch=db.batch();
  batch.create(db.doc('siteAssets/'+id),{data:output.toString('base64'),kind,width,height,createdAt:FieldValue.serverTimestamp()});
  batch.create(db.collection('auditLogs').doc(),{actorUid:admin.uid,action:'site.asset.uploaded',resource:'siteAssets/'+id,createdAt:FieldValue.serverTimestamp()});
  await batch.commit();return reply({id,width,height},201);
 }catch{return reply({error:'Falha ao processar a imagem.'},503);}
}
