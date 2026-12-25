// Read-only checks against a loopback instance. Never sends credentials.
const base=new URL(process.argv[2]??'http://127.0.0.1:3219');
if(!['127.0.0.1','localhost','[::1]'].includes(base.hostname)||!['http:','https:'].includes(base.protocol))
 throw Error('Informe uma URL de loopback.');
const checks=[];
async function check(name,path,verify){
 try{
  const response=await fetch(new URL(path,base),{redirect:'error',signal:AbortSignal.timeout(15000)});
  checks.push({name,ok:!!await verify(response)});
 }catch{checks.push({name,ok:false});}
}
await check('health','/api/health',async r=>r.ok&&(await r.json()).status==='ok');
await check('public-settings','/api/site-settings',async r=>r.ok&&!!(await r.json()).settings?.features);
await check('admin-denied','/api/site-settings?admin=1',r=>r.status===403);
await check('security-headers','/',r=>r.ok&&r.headers.get('x-content-type-options')==='nosniff'&&!!r.headers.get('x-frame-options'));
process.stdout.write(JSON.stringify({checkedAt:new Date().toISOString(),checks},null,2)+'\n');
if(checks.some(c=>!c.ok))process.exitCode=1;
