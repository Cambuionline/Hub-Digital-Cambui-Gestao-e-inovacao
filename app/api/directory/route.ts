import {NextRequest,NextResponse} from 'next/server';
import {FieldPath} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {directoryPage,type DirectoryEntry} from '@/lib/directory-search';
export const runtime='nodejs';
export async function GET(req:NextRequest){
 try{
  const q=(req.nextUrl.searchParams.get('q')??'').trim(),category=req.nextUrl.searchParams.get('category')??'',cursor=req.nextUrl.searchParams.get('cursor');
  if(q.length>100||category.length>50||(cursor!==null&&!/^[A-Za-z0-9_-]{1,150}$/.test(cursor)))return NextResponse.json({error:'Filtro inválido'},{status:400});
  let query=adminDb().collection('organizations').where('status','==','approved').orderBy(FieldPath.documentId()).limit(101);
  if(cursor)query=query.startAfter(cursor);
  const snap=await query.get();
  const entries:DirectoryEntry[]=snap.docs.slice(0,100).map(d=>({id:d.id,name:String(d.get('name')??'').slice(0,160),type:String(d.get('type')??'').slice(0,50),description:String(d.get('description')??'').slice(0,1000),logoUrl:String(d.get('logoUrl')??'')}));
  const page=directoryPage(entries,q,category,snap.size>100);
  return NextResponse.json({organizations:page.items,nextCursor:page.nextCursor,limit:50},{headers:{'Cache-Control':'public, max-age=30'}});
 }catch{return NextResponse.json({error:'Diretório indisponível'},{status:503});}
}
