import {spawn,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Starts an isolated loopback server. No credentials or external services are used.
const port=31000+Math.floor(Math.random()*8000),base=`http://127.0.0.1:${port}`;
const next=fileURLToPath(new URL('../node_modules/next/dist/bin/next',import.meta.url));
const child=spawn(process.execPath,[next,'dev','--webpack','--hostname','127.0.0.1','--port',String(port)],{stdio:'ignore',env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'}});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
 let ready=false;
 for(let i=0;i<60&&!ready;i++){
  if(child.exitCode!==null)throw Error('Servidor local encerrou antes de iniciar.');
  try{const r=await fetch(base+'/api/health',{signal:AbortSignal.timeout(10000)});ready=r.status===200;}catch{}
  if(!ready)await sleep(1000);
 }
 if(!ready)throw Error('Servidor local indisponível.');
 const paths=['/api/tenant-activities?tenantId=test','/api/tenant-enrollments?tenantId=test&ids=test','/api/tenant-chat?tenantId=test&activityId=test','/api/tenant-sessions?tenantId=test&activityId=test','/api/tenant-connections?tenantId=test','/api/tenant-connection-messages?tenantId=test&id=test','/api/tenant-ownership?tenantId=test','/api/admin/readiness'];
 for(const path of paths){const r=await fetch(base+path,{signal:AbortSignal.timeout(60000)});if(![401,403].includes(r.status))throw Error(`${path}: resposta inesperada ${r.status}`);console.log(`${path}: ${r.status}`);}
 for(const path of ['/api/tenant-enrollments','/api/tenant-chat','/api/tenant-sessions','/api/tenant-video-token','/api/tenant-connections','/api/tenant-connection-messages','/api/tenant-ownership','/api/admin/email-outbox']){
  const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(60000)});
  if(![401,403].includes(r.status))throw Error(`${path}: resposta inesperada ${r.status}`);console.log(`POST ${path}: ${r.status}`);
 }
}catch(error){console.error(error instanceof Error?error.message:'Falha no teste local.');process.exitCode=1;}
finally{
 if(child.pid){if(process.platform==='win32')spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore'});else child.kill('SIGTERM');}
}
