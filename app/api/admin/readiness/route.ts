import {NextRequest,NextResponse} from 'next/server';
import {requireSuperadmin} from '@/lib/admin-guard';
import {configurationReadiness} from '@/lib/system-readiness';
export const runtime='nodejs';
export async function GET(req:NextRequest){
 try{
  if(!await requireSuperadmin(req))return NextResponse.json({error:'Acesso restrito'},{status:403,headers:{'Cache-Control':'no-store'}});
  return NextResponse.json({configuration:configurationReadiness(process.env),checkedAt:new Date().toISOString()},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Consulta indisponível'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
