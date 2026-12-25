#!/usr/bin/env node
/**
 * Non-destructive Preview smoke test: checks that protected APIs deny anonymous requests.
 * Usage: HUB_PREVIEW_URL=https://<deployment>.vercel.app npm run test:preview-security
 * No Firebase credentials or production data writes are used.
 */
import assert from 'node:assert/strict';
const base=process.env.HUB_PREVIEW_URL;
if(!base||!/^https:\/\/[a-z0-9.-]+\.vercel\.app\/?$/i.test(base)){
 console.error('Set HUB_PREVIEW_URL to the exact HTTPS Vercel Preview hostname.');
 process.exit(2);
}
const checks=[
 ['/api/profile',401],
 ['/api/tenant-invitations',401],
 ['/api/tenant-memberships',401],
 ['/api/tenant-members?tenantId=smoke-test',[401,403]],
 ['/api/directory',[401,403]],
 ['/api/directory/smoke-test',[401,403]]
];
let failed=false;
for(const [path,expected] of checks){
 try{
  const response=await fetch(new URL(path,base),{redirect:'manual',headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)});
  const type=response.headers.get('content-type')??'';
  assert.ok((Array.isArray(expected)?expected:[expected]).includes(response.status),`Unexpected status for ${path}: ${response.status}`);
  assert.match(type,/application\/json/i,`Non-JSON response for ${path}`);
  assert.match(response.headers.get('cache-control')??'',/no-store/i,`Missing no-store for ${path}`);
  console.log('PASS',path,response.status);
 }catch(error){failed=true;console.error('FAIL',path,error instanceof Error?error.message:String(error));}
}
if(failed)process.exitCode=1;
