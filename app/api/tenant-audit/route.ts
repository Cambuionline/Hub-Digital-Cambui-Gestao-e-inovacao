import {NextRequest,NextResponse} from 'next/server';
import {FieldPath} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {requireTenantPermission} from '@/lib/tenant-guard';
import {auditEntry} from '@/lib/tenant-audit';

export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
export async function GET(req:NextRequest){
 try{
  const tenantId=req.nextUrl.searchParams.get('tenantId'),cursor=req.nextUrl.searchParams.get('cursor');
  if(!validId(tenantId)||(cursor!==null&&!validId(cursor)))return reply({error:'Parâmetros inválidos'},400);
  const access=await requireTenantPermission(req,tenantId,'audit.read');
  if(!access)return reply({error:'Acesso negado'},403);
  const collection=adminDb().collection('tenants').doc(tenantId).collection('auditLogs');
  let query=collection.orderBy('createdAt','desc').orderBy(FieldPath.documentId(),'desc').limit(51);
  if(cursor){const doc=await collection.doc(cursor).get();if(!doc.exists||!doc.get('createdAt'))return reply({error:'Cursor inválido'},400);query=query.startAfter(doc);}
  const snap=await query.get(),page=snap.docs.slice(0,50);
  return reply({items:page.flatMap(d=>{const entry=auditEntry(d.id,d.data());return entry?[entry]:[];}),nextCursor:snap.size>50?page[page.length-1].id:null});
 }catch{return reply({error:'Consulta de auditoria indisponível'},503);}
}
