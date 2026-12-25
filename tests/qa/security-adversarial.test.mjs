import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';

const project='demo-hub-cambui',base='http://127.0.0.1:3219';
if(process.env.GCLOUD_PROJECT!==project||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:19099'||
 process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:18080')throw Error('Somente emuladores locais');
const tokens=new Map();
async function localFetch(url,options={}){
 for(let attempt=0;;attempt++){
  try{return await fetch(url,{...options,headers:{...options.headers,Connection:'close'}});}
  catch(error){
   if(attempt>0||!['ECONNRESET','UND_ERR_SOCKET'].includes(error?.cause?.code))throw error;
   await new Promise(resolve=>setTimeout(resolve,250));
  }
 }
}
async function token(uid){
 if(tokens.has(uid))return tokens.get(uid);
 const r=await localFetch('http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic-api-key',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:uid.toLowerCase()+'@example.invalid',password:'Synthetic-QA-Password-2026!',returnSecureToken:true})});
 const data=await r.json();assert.equal(r.status,200);tokens.set(uid,data.idToken);return data.idToken;
}
async function request(path,{uid,method='GET',body,authorization}={}){
 const headers={};if(uid)headers.Authorization='Bearer '+await token(uid);if(authorization)headers.Authorization=authorization;
 if(body!==undefined)headers['Content-Type']='application/json';
 return localFetch(base+'/api/'+path,{method,headers,body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body)});
}
test('security anonymous and malformed credentials cannot access private endpoints',async()=>{
 for(const path of ['directory','directory/tenantB1234567890123','member-directory','admin/profiles']){
  assert.ok([401,403].includes((await request(path)).status),path);
  assert.ok([401,403].includes((await request(path,{authorization:'Bearer invalid-token'})).status),path);
 }
 for(const path of ['live-video/token','tenant-members']){
  const method=path==='tenant-members'?'PATCH':'POST';
  assert.ok([401,403].includes((await request(path,{method,body:'x'.repeat(100000)})).status),path);
 }
});
test('security unapproved accounts cannot browse or reserve',async()=>{
 const app=initializeApp({projectId:project},'security-pending'),db=getFirestore(app),ref=db.doc('users/member4');
 const original=(await ref.get()).data();
 try{
  await ref.update({status:'pending_review',disabled:false});
  for(const path of ['directory','directory/tenantB1234567890123','member-directory'])
   assert.equal((await request(path,{uid:'member4'})).status,403);
  for(const path of ['enrollments','live-registrations','live-video/token'])
   assert.ok([401,403].includes((await request(path,{uid:'member4',method:'POST',body:{id:'activityA',room:'sala-1',announcementId:'activityA'}})).status),path);
 }finally{await ref.set(original);await deleteApp(app);}
});

test('security pending profiles cannot use existing active tenant memberships',async()=>{
 const app=initializeApp({projectId:project},'security-tenant-profile'),db=getFirestore(app),ref=db.doc('users/ownerA');
 const original=(await ref.get()).data(),tenant='tenantA1234567890123';
 try{
  await ref.update({status:'pending_review',disabled:false});
  for(const path of ['tenant-memberships','tenant-activities?tenantId='+tenant,
   'tenant-sessions?tenantId='+tenant+'&activityId=activityA','tenant-chat?tenantId='+tenant+'&activityId=activityA',
   'tenant-connections?tenantId='+tenant,'tenant-audit?tenantId='+tenant])
   assert.ok([401,403].includes((await request(path,{uid:'ownerA'})).status),path);
  for(const path of ['tenant-enrollments','tenant-video-token','tenant-sessions'])
   assert.ok([401,403].includes((await request(path,{uid:'ownerA',method:'POST',
    body:{tenantId:tenant,activityId:'activityA',sessionId:'sessionA',room:'sala-1'}})).status),path);
 }finally{await ref.set(original);await deleteApp(app);}
});
test('security rejects oversized bodies and forged webhook signatures',async()=>{
 assert.equal((await request('live-video/token',{uid:'member0',method:'POST',body:'x'.repeat(4096)})).status,413);
 assert.equal((await request('tenant-members',{uid:'ownerA',method:'PATCH',body:'x'.repeat(4096)})).status,413);
 assert.equal((await request('messages/manager',{uid:'member0',method:'POST',body:'x'.repeat(10000)})).status,413);
 assert.equal((await request('webhooks/livekit',{method:'POST',body:{event:'participant_joined'}})).status,401);
});
test('security rejects deactivated manager destinations and rate-limits replies',async()=>{
 const app=initializeApp({projectId:project},'security-manager'),db=getFirestore(app);
 const parent=db.doc('hub_admin_messages/qaSecurityParent'),rate=db.doc('writeRateLimits/manager_message_member0');
 try{
  await parent.set({recipientUid:'member0',adminUid:'ownerB',senderUid:'ownerB',direction:'admin_to_member'});
  assert.equal((await request('messages/manager',{uid:'member0',method:'POST',body:{parentId:parent.id,text:'Teste'}})).status,409);
  await parent.update({adminUid:'adminQA',senderUid:'adminQA'});
  await rate.set({start:Date.now(),count:30});
  assert.equal((await request('messages/manager',{uid:'member0',method:'POST',body:{parentId:parent.id,text:'Teste'}})).status,429);
 }finally{const b=db.batch();b.delete(parent);b.delete(rate);await b.commit();await deleteApp(app);}
});
test('security rejects control-character links and sends baseline CSP',async()=>{
 const r=await request('announcements',{uid:'adminQA',method:'POST',body:{kind:'opportunity',title:'Teste sintético',description:'Descrição sintética',href:'/\t/evil.invalid'}});
 assert.equal(r.status,400);
 const home=await fetch(base+'/'),csp=home.headers.get('content-security-policy')??'';
 for(const directive of ["base-uri 'self'","object-src 'none'","frame-ancestors 'self'"])assert.ok(csp.includes(directive));
});
