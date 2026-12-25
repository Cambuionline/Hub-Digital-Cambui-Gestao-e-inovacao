import test from 'node:test';
import {initializeApp as initializeAdminApp,deleteApp as deleteAdminApp} from 'firebase-admin/app';
import {getAuth as getAdminAuth} from 'firebase-admin/auth';
import {getFirestore as getAdminFirestore,Timestamp} from 'firebase-admin/firestore';
import assert from 'node:assert/strict';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc} from 'firebase/firestore';
import {TokenVerifier} from 'livekit-server-sdk';
import {chromium,expect} from '@playwright/test';
import {appendFileSync} from 'node:fs';
import sharp from 'sharp';
import AxeBuilder from '@axe-core/playwright';
import {fileURLToPath} from 'node:url';
import {sendResendMessage} from '../../lib/resend-provider.ts';
import {providerFailureStatus} from '../../lib/outbox-policy.ts';

const base='http://127.0.0.1:3219',project='demo-hub-cambui',tokens=new Map();
if(process.env.GCLOUD_PROJECT!==project||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:19099'||
 process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:18080')throw Error('QA requer emuladores locais');
async function token(uid){
 if(tokens.has(uid))return tokens.get(uid);
 const response=await fetch('http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic-api-key',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:uid.toLowerCase()+'@example.invalid',password:'Synthetic-QA-Password-2026!',returnSecureToken:true})});
 const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));tokens.set(uid,data.idToken);return data.idToken;
}
async function api(uid,path,method='GET',body){
 const response=await fetch(base+'/api/'+path,{method,headers:{Authorization:'Bearer '+await token(uid),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:response.status,body:await response.json()};
}
test('revoked administrator claims deny an already issued token',async()=>{
 const app=initializeAdminApp({projectId:project},'qa-revoked-claims'),auth=getAdminAuth(app);
 try{
  assert.equal((await api('adminQA','site-settings?admin=1')).status,200);
  await auth.setCustomUserClaims('adminQA',{});
  assert.equal((await api('adminQA','site-settings?admin=1')).status,403);
 }finally{
  await auth.setCustomUserClaims('adminQA',{admin:true});
  await deleteAdminApp(app);
 }
});

test('invalid settings fail closed and can be recovered by an administrator',async()=>{
 const app=initializeAdminApp({projectId:project},'qa-settings-recovery'),db=getAdminFirestore(app);
 const ref=db.doc('siteSettings/current'),initial=await api('adminQA','site-settings?admin=1');
 assert.equal(initial.status,200);
 try{
  await ref.set({revision:50,features:{messaging:true}});
  assert.equal((await fetch(base+'/api/site-settings')).status,503);
  const recovery=await api('adminQA','site-settings?admin=1');
  assert.equal(recovery.body.recoveryRequired,true);
  assert.ok(Object.values(recovery.body.settings.features).every(v=>v===false));
  const repaired=await api('adminQA','site-settings','PUT',recovery.body.settings);
  assert.equal(repaired.status,200);assert.equal(repaired.body.settings.revision,51);
 }finally{
  await ref.set(initial.body.settings);
  await deleteAdminApp(app);
 }
});

test('concurrent member requests create one connection',async()=>{
 const results=await Promise.all(Array.from({length:4},()=>api('member5','member-network','POST',{uid:'member6',action:'request'})));
 assert.equal(results.filter(r=>r.status===200).length,1,JSON.stringify(results));
 assert.ok(results.filter(r=>r.status!==200).every(r=>r.status===409),JSON.stringify(results));
});

test('synthetic Firestore documents can be restored in isolation',async()=>{
 const app=initializeAdminApp({projectId:project},'qa-restore-drill'),db=getAdminFirestore(app);
 const refs=[db.doc('qaRestoreDrill/parent'),db.doc('qaRestoreDrill/parent/items/child')];
 try{
  const stamp=Timestamp.fromMillis(1700000000000);
  const seed=db.batch();seed.set(refs[0],{label:'synthetic',at:stamp});seed.set(refs[1],{parent:'parent',count:7});await seed.commit();
  const snapshots=await db.getAll(...refs),backup=snapshots.map(s=>s.data());
  const remove=db.batch();refs.forEach(r=>remove.delete(r));await remove.commit();
  const restore=db.batch();refs.forEach((r,i)=>restore.set(r,backup[i]));await restore.commit();
  const restored=await db.getAll(...refs);
  assert.equal(restored[0].get('at').toMillis(),stamp.toMillis());assert.equal(restored[1].get('count'),7);
 }finally{const cleanup=db.batch();refs.forEach(r=>cleanup.delete(r));await cleanup.commit();await deleteAdminApp(app);}
});

test('legacy message rate limit is atomic under concurrent sends',async()=>{
 const app=initializeAdminApp({projectId:project},'qa-message-rate'),db=getAdminFirestore(app);
 const id='qaLegacyConnection00000001',connection=db.doc('connections/'+id),rate=db.doc('writeRateLimits/legacy_message_member0');
 try{
  await connection.set({status:'accepted',requesterUid:'member0',recipientUid:'member1'});
  await rate.set({start:Date.now(),count:29});
  const results=await Promise.all(Array.from({length:3},()=>api('member0','messages','POST',{connectionId:id,text:'Mensagem sintética'})));
  assert.equal(results.filter(r=>r.status===201).length,1,JSON.stringify(results));
  assert.equal(results.filter(r=>r.status===429).length,2,JSON.stringify(results));
  assert.equal((await connection.collection('messages').get()).size,1);
 }finally{
  const messages=await connection.collection('messages').get(),batch=db.batch();
  messages.docs.forEach(d=>batch.delete(d.ref));batch.delete(connection);batch.delete(rate);await batch.commit();await deleteAdminApp(app);
 }
});

test('site settings require administrator and validate assets, revision and feature access',async()=>{
 const initial=await api('adminQA','site-settings?admin=1');assert.equal(initial.status,200);
 const settings=initial.body.settings;
 assert.equal((await api('member0','site-settings?admin=1')).status,403);
 assert.equal((await api('member0','site-settings','PUT',settings)).status,403);
 assert.equal((await api('adminQA','site-settings','PUT',{...settings,primary:'url(invalid)'})).status,400);
 const tokenAdmin=await token('adminQA'),png=await sharp({create:{width:320,height:180,channels:3,background:'#123456'}}).png().toBuffer();
 const form=new FormData();form.set('kind','banner');form.set('file',new Blob([png],{type:'image/png'}),'banner.png');
 const upload=await fetch(base+'/api/site-assets',{method:'POST',headers:{Authorization:'Bearer '+tokenAdmin},body:form});
 assert.equal(upload.status,201);const asset=await upload.json();assert.equal(asset.width,1600);assert.equal(asset.height,480);
 assert.equal((await fetch(base+'/api/site-assets/'+asset.id)).status,404);
 let revision=settings.revision;
 try{
  const update={...settings,features:{...settings.features,memberNetwork:false},pages:{...settings.pages,home:{title:'',intro:'',imageId:asset.id}}};
  const published=await api('adminQA','site-settings','PUT',update);assert.equal(published.status,200);revision=published.body.settings.revision;
  assert.equal((await api('adminQA','site-settings','PUT',update)).status,409);
  const deadline=Date.now()+20000;
  let disabled=await api('member0','member-directory');
  while(disabled.status!==503&&Date.now()<deadline){
   await new Promise(resolve=>setTimeout(resolve,500));disabled=await api('member0','member-directory');
  }
  assert.equal(disabled.status,503);assert.equal(disabled.body.error,'Módulo temporariamente indisponível.');
  const image=await fetch(base+'/api/site-assets/'+asset.id);assert.equal(image.status,200);
  const metadata=await sharp(Buffer.from(await image.arrayBuffer())).metadata();assert.equal(metadata.width,1600);assert.equal(metadata.height,480);
 }finally{
  const restore=await api('adminQA','site-settings','PUT',{...settings,revision});assert.equal(restore.status,200);
  const deadline=Date.now()+15000;
  while(Date.now()<deadline){
   if((await api('member0','member-directory')).status===200)break;
   await new Promise(resolve=>setTimeout(resolve,500));
  }
 }
});

test('member network enforces consent, contact sharing and administrator scope',async()=>{
 const a='member0',b='member1',outsider='member2';
 assert.equal((await api(b,'member-network','PATCH',{bio:'Apresentação sintética',contact:'Contato profissional de teste',shareEmail:false})).status,200);
 const lookup=(who,uid,extra='')=>api(who,'member-network?uid='+uid+extra);
 const act=(who,uid,action,text)=>api(who,'member-network','POST',{uid,action,...(text?{text}:{})});
 const before=await lookup(a,b);assert.equal(before.body.card,null);
 assert.equal((await act(a,b,'send','Antes do aceite')).status,403);
 assert.equal((await act(a,b,'request')).status,200);
 assert.equal((await act(outsider,b,'accept')).status,403);
 assert.equal((await act(b,a,'accept')).status,200);
 const accepted=await lookup(a,b);assert.equal(accepted.body.status,'accepted');
 assert.equal(accepted.body.card.email,'');assert.equal(accepted.body.card.contact,'Contato profissional de teste');
 assert.equal((await act(a,b,'send','Mensagem sintética')).status,200);
 const messages=await lookup(b,a,'&messages=1');assert.equal(messages.body.messages[0].text,'Mensagem sintética');
 assert.equal((await lookup(outsider,a,'&messages=1')).status,403);
 const direct=await lookup('adminQA',b);assert.equal(direct.body.status,'direct');
 assert.equal((await act('adminQA',b,'send','Mensagem administrativa sintética')).status,200);
 assert.equal((await lookup(b,'adminQA','&messages=1')).body.messages[0].text,'Mensagem administrativa sintética');
 assert.equal((await lookup('adminQA',a,'&messages=1')).status,403);
 assert.equal((await api(b,'member-network','PATCH',{bio:'',contact:'',shareEmail:true})).status,200);
 assert.equal((await lookup(a,b)).body.card.email,'member1@example.invalid');
});

test('organization directory profile and messaging require approved connection',async()=>{
 const org='tenantB1234567890123';
 const page=await fetch(base+'/diretorio/'+org);assert.equal(page.status,200);
 const html=await page.text();assert.ok(!html.includes('ownerb@example.invalid'));
 const anonymous=await fetch(base+'/api/directory/'+org);assert.equal(anonymous.status,403);
 const profile=await api('ownerA','directory/'+org);assert.equal(profile.status,200);
 assert.equal(profile.body.organization.id,org);assert.ok(!JSON.stringify(profile.body).includes('ownerb@example.invalid'));
 const initial=await api('ownerA','connections?organizationId='+org);assert.equal(initial.body.connection,null);
 const request=await api('ownerA','connections','POST',{organizationId:org});assert.equal(request.status,201);
 const pending=await api('ownerA','connections?organizationId='+org);const id=pending.body.connection.id;
 assert.equal((await api('ownerA','messages?connectionId='+id)).status,403);
 assert.equal((await api('ownerB','connections/inbox','POST',{id,decision:'accepted'})).status,200);
 assert.equal((await api('ownerA','messages','POST',{connectionId:id,text:'Contato institucional sintético'})).status,201);
 assert.equal((await api('ownerB','messages?connectionId='+id)).body.messages[0].text,'Contato institucional sintético');
 assert.equal((await api('member2','messages?connectionId='+id)).status,403);
});

test('member network and directory browser navigation', {timeout:300000,skip:process.env.HUB_QA_UI!=='true'},async()=>{
 const progress=step=>{if(process.env.HUB_QA_PROGRESS)appendFileSync(process.env.HUB_QA_PROGRESS,step+'\n');};
 progress('launch');
 const browser=await chromium.launch({headless:true,timeout:30000,...(process.env.HUB_QA_BROWSER?{executablePath:process.env.HUB_QA_BROWSER}:{})});
 progress('launched');
 async function login(uid){
  progress('context '+uid);
  const context=await browser.newContext(),page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message.slice(0,250)));
  page.on('requestfailed',r=>{const u=new URL(r.url());errors.push('request failed '+u.origin+u.pathname+' '+r.failure()?.errorText);});
  page.on('response',r=>{const u=new URL(r.url());if(u.port==='19099'||u.hostname.includes('googleapis'))errors.push('response '+r.status()+' '+u.origin+u.pathname);});
  page.setDefaultTimeout(60000);
  progress('navigate '+uid);
  await page.goto(base+'/login',{waitUntil:'commit',timeout:30000});
  progress('committed '+uid);
  await expect(page.getByRole('button',{name:'Entrar',exact:true})).toBeEnabled({timeout:60000});
  progress('hydrated '+uid);
  await page.getByLabel('E-mail').fill(uid.toLowerCase()+'@example.invalid');
  await page.getByLabel('Senha').fill('Synthetic-QA-Password-2026!');
  progress('filled '+uid);
  await page.getByRole('button',{name:'Entrar',exact:true}).click();
  progress('submitted '+uid);
  try{await page.waitForURL('**/perfil',{timeout:30000,waitUntil:'commit'});}
  catch(e){throw Error('Login visual: '+new URL(page.url()).pathname+' | '+(await page.getByRole('status').allTextContents()).join(' ')+' | button enabled '+await page.getByRole('button',{name:'Entrar',exact:true}).isEnabled()+' | '+errors.join('; '),{cause:e});}
  progress('logged '+uid);return page;
 }
 try{
  const a=await login('member3');
  await a.getByRole('link',{name:/Conexões empresariais/}).click();
  await a.getByRole('heading',{name:'Membros do HUB'}).waitFor();
  await a.getByLabel('Buscar membro').fill('member4');
  await a.getByRole('button',{name:'Ver opções'}).click();
  await a.getByRole('button',{name:'Solicitar conexão'}).click();
  await a.getByText('Aguardando aceite.').waitFor();
  progress('requested');
  const b=await login('member4');
  await b.getByRole('link',{name:/Conexões empresariais/}).click();
  await b.getByRole('button',{name:'Abrir conexão'}).click();
  await b.getByRole('button',{name:'Aceitar conexão'}).click();
  await b.getByLabel('Mensagem',{exact:true}).fill('Mensagem visual sintética');
  await b.getByRole('button',{name:'Enviar mensagem'}).click();
  await b.getByText('Mensagem visual sintética').waitFor();
  progress('message sent');
  await a.getByRole('link',{name:/Diretório de organizações/}).click();
  await a.getByRole('link',{name:'tenantB1234567890123',exact:true}).click();
  await a.getByRole('heading',{name:'Sobre a organização'}).waitFor();
  await a.getByRole('button',{name:'Solicitar conexão para enviar mensagem'}).waitFor();
  progress('directory verified');
 }finally{progress('closing');await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,5000))]);progress('closed');}
});
test('authenticated concurrent enrollment respects capacity and tenant boundaries',async()=>{
 const results=await Promise.all(Array.from({length:8},(_,i)=>api('member'+i,'tenant-enrollments','POST',{tenantId:'tenantA1234567890123',activityId:'activityA'})));
 assert.ok(results.every(r=>r.status===201),JSON.stringify(results));
 assert.equal(results.filter(r=>r.body.status==='registered').length,1);
 assert.equal(results.filter(r=>r.body.status==='waitlisted').length,7);
 assert.equal((await api('ownerB','tenant-enrollments','POST',{tenantId:'tenantA1234567890123',activityId:'activityA'})).status,403);
 const winner=results.findIndex(r=>r.body.status==='registered');
 assert.equal((await api('member'+winner,'tenant-enrollments','DELETE',{tenantId:'tenantA1234567890123',activityId:'activityA'})).status,200);
 const statuses=await Promise.all(Array.from({length:8},(_,i)=>api('member'+i,'tenant-enrollments?tenantId=tenantA1234567890123&ids=activityA')));
 assert.equal(statuses.filter(r=>r.body.items[0]?.status==='registered').length,1);
});
test('Firestore rules deny direct access even for authenticated users',async()=>{
 const env=await initializeTestEnvironment({projectId:project,firestore:{host:'127.0.0.1',port:18080}});
 try{
  const db=env.authenticatedContext('ownerA').firestore();
  await assertFails(getDoc(doc(db,'tenants/tenantA1234567890123')));
  await assertFails(setDoc(doc(db,'tenants/tenantB1234567890123'),{status:'active'}));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),'users/ownerA')));
 }finally{await env.cleanup();}
});
test('organization review suspends and restores authenticated business access',async()=>{
 const id='tenantB1234567890123';
 assert.equal((await api('ownerB','organizations','PATCH',{id,name:'Organização revisada',type:'empresa'})).status,200);
 const pending=await api('ownerB','tenant-memberships');
 assert.equal(pending.body.organizations.some(o=>o.id===id),false);
 assert.equal((await api('ownerB','tenant-activities?tenantId='+id)).status,403);
 const review=await api('adminQA','admin/organizations/review','POST',{id,decision:'approved'});
 assert.equal(review.status,200,JSON.stringify(review.body));
 const active=await api('ownerB','tenant-memberships');
 assert.equal(active.body.organizations.find(o=>o.id===id)?.name,'Organização revisada');
});
test('blocked application profile denies access even with a valid Auth token',async()=>{
 const env=await initializeTestEnvironment({projectId:project,firestore:{host:'127.0.0.1',port:18080}});
 try{
  await token('member7');
  await env.withSecurityRulesDisabled(async context=>{await setDoc(doc(context.firestore(),'users/member7'),{status:'approved',disabled:true});});
  assert.equal((await api('member7','tenant-memberships')).status,401);
 }finally{await env.cleanup();}
});
test('LiveKit signs scoped short-lived grants and rejects another tenant',async()=>{
 const request={tenantId:'tenantA1234567890123',activityId:'activityA',sessionId:'sessionA'};
 assert.equal((await api('ownerB','tenant-video-token','POST',request)).status,403);
 const result=await api('ownerA','tenant-video-token','POST',request);
 assert.equal(result.status,200,JSON.stringify(result.body));
 const claims=await new TokenVerifier('synthetic-qa-key','synthetic-qa-secret-at-least-32-characters').verify(result.body.token);
 assert.equal(claims.sub,'ownerA');assert.equal(claims.video.room,result.body.roomName);
 assert.equal(claims.video.canPublish,true);assert.ok(claims.exp-claims.nbf<=301);
});
test('Resend contract uses idempotency and classifies provider failures without sending mail',async()=>{
 let captured;
 const transport=async(url,options)=>{captured={url,options};return new Response('{}',{status:503});};
 const response=await sendResendMessage({apiKey:'synthetic',from:'hub@example.invalid',id:'message1',
  to:'member@example.invalid',subject:'Teste',text:'Mensagem'},transport);
 assert.equal(captured.url,'https://api.resend.com/emails');
 assert.equal(captured.options.headers['Idempotency-Key'],'message1');
 assert.deepEqual(JSON.parse(captured.options.body).to,['member@example.invalid']);
 assert.equal(providerFailureStatus(response.status),'unknown');
});
test('authenticated browser navigation and WCAG automated checks', {timeout:480000},async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.HUB_QA_BROWSER?{executablePath:process.env.HUB_QA_BROWSER}:{})});
 try{
  const context=await browser.newContext();const page=await context.newPage();
  page.setDefaultTimeout(90000);
  await page.goto(base+'/login',{waitUntil:'commit',timeout:120000});
  await expect(page.getByRole('button',{name:'Entrar',exact:true})).toBeEnabled({timeout:60000});
  await page.getByLabel('E-mail').fill('ownera@example.invalid');
  await page.getByLabel('Senha').fill('Synthetic-QA-Password-2026!');
  await page.getByRole('button',{name:'Entrar',exact:true}).click({noWaitAfter:true});
  await page.waitForURL('**/perfil',{timeout:180000,waitUntil:'commit'});
  await page.getByRole('link',{name:/Agenda empresarial/}).click();
  await page.getByRole('heading',{name:'Agenda empresarial'}).waitFor();
  const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  assert.deepEqual(results.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length})),[]);
  await expect(page.getByRole('link',{name:/Convites recebidos/})).toHaveAttribute('href','/convites');
  await page.goto(base+'/convites',{waitUntil:'commit',timeout:180000});
  await page.getByRole('heading',{name:'Convites recebidos'}).waitFor();
  const invites=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  assert.deepEqual(invites.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length})),[]);
 }finally{await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,5000))]);}
});

test('local LiveKit transports synthetic video to an authorized viewer',{skip:process.env.HUB_QA_LIVEKIT!=='true',timeout:240000},async()=>{
 const request={tenantId:'tenantA1234567890123',activityId:'mediaActivity',sessionId:'mediaSession'};
 const [presenter,viewer]=await Promise.all(['ownerA','viewerQA'].map(uid=>api(uid,'tenant-video-token','POST',request)));
 assert.equal(presenter.status,200);assert.equal(viewer.status,200);
 const browserServer=await chromium.launchServer({host:'127.0.0.1',headless:true,...(process.env.HUB_QA_BROWSER?{executablePath:process.env.HUB_QA_BROWSER}:{})});
 let browser;
 async function bounded(promise,ms){
  let timer;
  try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Video test deadline exceeded')),ms);})]);}
  finally{clearTimeout(timer);}
 }
 try{
  browser=await chromium.connect(browserServer.wsEndpoint());
  const context=await browser.newContext(),page=await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(base+'/api/health',{waitUntil:'commit'});
  await page.addScriptTag({path:fileURLToPath(new URL('../../node_modules/livekit-client/dist/livekit-client.umd.js',import.meta.url))});
  const transmit=()=>page.evaluate(async({presenter,viewer})=>{
   const {Room,RoomEvent,Track}=globalThis.LivekitClient;
   const publisher=new Room(),subscriber=new Room();
   let timer,paint,stage='initial';
   async function deadline(promise,ms,label){
    let timeout;
    try{return await Promise.race([promise,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Video stage timed out: '+label)),ms);})]);}
    finally{clearTimeout(timeout);}
   }
   try{
    const subscribed=new Promise((resolve,reject)=>{
     timer=setTimeout(()=>reject(Error('Video subscription timed out')),30000);
     subscriber.on(RoomEvent.TrackSubscribed,track=>{if(track.kind===Track.Kind.Video)resolve(true);});
    });
    void subscribed.catch(()=>{});
    stage='subscriber-connect';await deadline(subscriber.connect('ws://127.0.0.1:17880',viewer),15000,stage);
    stage='publisher-connect';await deadline(publisher.connect('ws://127.0.0.1:17880',presenter),15000,stage);
    const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;
    document.body.appendChild(canvas);
    const ctx=canvas.getContext('2d');let frame=0;
    const draw=()=>{ctx.fillStyle=frame++%2?'#1573aa':'#1473aa';ctx.fillRect(0,0,320,180);};
    draw();paint=setInterval(draw,100);
    const track=canvas.captureStream(10).getVideoTracks()[0];
    stage='publish';await deadline(publisher.localParticipant.publishTrack(track,{source:Track.Source.Camera}),15000,stage);
    stage='subscribe';return await deadline(subscribed,15000,stage);
   }catch(e){throw Error(stage+': '+String(e));}
   finally{clearTimeout(timer);clearInterval(paint);void publisher.disconnect().catch(()=>{});void subscriber.disconnect().catch(()=>{});}
  },{presenter:presenter.body.token,viewer:viewer.body.token});
  let received=false;
  for(let attempt=0;attempt<3;attempt++){
   try{received=await bounded(transmit(),70000);break;}
   catch(e){if(attempt===2||!String(e).includes('signal'))throw e;await new Promise(r=>setTimeout(r,1500));}
  }
  assert.equal(received,true);
 }finally{
  if(browser)await bounded(browser.close(),3000).catch(()=>{});
  await bounded(browserServer.kill(),5000).catch(()=>{browserServer.process().kill('SIGKILL');});
 }
});
