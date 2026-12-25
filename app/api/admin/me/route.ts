import {NextRequest,NextResponse} from 'next/server';
import {requireSuperadmin} from '@/lib/admin-guard';
export const runtime='nodejs';
export async function GET(request:NextRequest){
 try{
  const admin=await requireSuperadmin(request);
  if(!admin)return NextResponse.json({error:'Acesso não autorizado'},{status:403});
  return NextResponse.json({...admin,role:'superadmin'},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Token inválido ou serviço indisponível'},{status:401});}
}
