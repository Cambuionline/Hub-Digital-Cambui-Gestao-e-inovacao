import {NextRequest,NextResponse} from 'next/server';
import {assetId} from '@/lib/site-settings';
import {readSiteSettings,referencedAssets} from '@/lib/site-settings-store';
import {adminDb} from '@/lib/firestore-admin';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(_req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{
  const {id}=await params;
  if(!assetId(id)||!referencedAssets(await readSiteSettings()).has(id))return new NextResponse(null,{status:404});
  const doc=await adminDb().doc('siteAssets/'+id).get();
  if(!doc.exists)return new NextResponse(null,{status:404});
  return new NextResponse(new Uint8Array(Buffer.from(String(doc.get('data')),'base64')),{headers:{'Content-Type':'image/webp','Cache-Control':'public, max-age=60','X-Content-Type-Options':'nosniff'}});
 }catch{return new NextResponse(null,{status:503});}
}
