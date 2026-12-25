// Run on an existing machine with CRON_SECRET and HUB_SCHEDULER_ORIGIN set.
// The secret is never printed and redirects are rejected.
import {setTimeout as sleep} from 'node:timers/promises';
const secret=process.env.CRON_SECRET,origin=process.env.HUB_SCHEDULER_ORIGIN;
let url;
try{url=new URL(origin);}catch{throw Error('Origem do agendador inválida');}
if(!secret||secret.length<32||url.protocol!=='https:'||!/^hub-digital-cambui-gestao-e-inovacao-[a-z0-9-]+\.vercel\.app$/.test(url.hostname)||
 url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Configuração do agendador inválida');
let stopping=false;
process.on('SIGTERM',()=>{stopping=true;});
process.on('SIGINT',()=>{stopping=true;});
while(!stopping){
 try{
  const res=await fetch(new URL('/api/cron/close-live-rooms',url),{
   headers:{Authorization:'Bearer '+secret},redirect:'error',signal:AbortSignal.timeout(250000)
  });
  if(!res.ok)console.error(new Date().toISOString(),'Encerramento HTTP',res.status);
  else{
   const data=await res.json();
   console.log(new Date().toISOString(),'Salas encerradas',Number(data.closed)||0,'falhas',Number(data.failed)||0);
  }
 }catch{console.error(new Date().toISOString(),'Falha de comunicação com o encerramento');}
 if(!stopping)await sleep(300000);
}
