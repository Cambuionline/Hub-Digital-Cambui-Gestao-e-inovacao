import {NextRequest,NextResponse} from 'next/server';
import {featureForPath} from '@/lib/site-features';
import {readSiteSettings} from '@/lib/site-settings-store';
import type {SiteSettings} from '@/lib/site-settings';
let cached:{value:SiteSettings;until:number}|null=null;
export async function proxy(req:NextRequest){
 const path=req.nextUrl.pathname,feature=featureForPath(path);
 if(!feature)return NextResponse.next();
 try{
  const now=Date.now();
  if(!cached||cached.until<=now)cached={value:await readSiteSettings(),until:Date.now()+10000};
  const settings=cached.value;
  if(settings.features[feature])return NextResponse.next();
  if(path.startsWith('/api/'))return NextResponse.json({error:'Módulo temporariamente indisponível.'},{status:503});
  return NextResponse.redirect(new URL('/modulo-indisponivel',req.url));
 }catch{
  if(path.startsWith('/api/'))return NextResponse.json({error:'Configuração do módulo indisponível.'},{status:503});
  return NextResponse.redirect(new URL('/modulo-indisponivel',req.url));
 }
}
export const config={matcher:['/conexoes-empresariais/:path*','/conexoes/:path*','/diretorio/:path*','/atividades/:path*','/agenda/:path*','/mensagens/:path*','/salas/:path*',
 '/api/member-directory/:path*','/api/member-network/:path*','/api/tenant-connections/:path*','/api/connections/:path*','/api/directory/:path*',
 '/api/tenant-activities/:path*','/api/tenant-enrollments/:path*','/api/enrollments/:path*','/api/messages/:path*','/api/tenant-chat/:path*',
 '/api/tenant-connection-messages/:path*','/api/tenant-video-token/:path*','/api/tenant-sessions/:path*',
 '/api/live-registrations/:path*','/api/live-video/:path*']};
