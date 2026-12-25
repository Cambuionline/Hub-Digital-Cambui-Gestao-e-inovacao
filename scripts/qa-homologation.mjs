// Run only through Firebase emulators:exec with the demo project.
import {generateKeyPairSync} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';

const project='demo-hub-cambui';
if(process.env.GCLOUD_PROJECT!==project||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:19099'||
 process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:18080')throw Error('Homologação exige emuladores locais e projeto demo');
const app=initializeApp({projectId:project},'qa-seed'),auth=getAuth(app),db=getFirestore(app);
const password='Synthetic-QA-Password-2026!';
const users=['ownerA','ownerB','viewerQA',...Array.from({length:8},(_,i)=>'member'+i)];
const batch=db.batch();
for(const uid of users){
 await auth.createUser({uid,email:uid.toLowerCase()+'@example.invalid',password,emailVerified:true});
 batch.set(db.collection('users').doc(uid),{status:'approved',displayName:uid,email:uid.toLowerCase()+'@example.invalid',roleRequested:'usuario',disabled:false});
 const tenant=uid==='ownerB'?'tenantB1234567890123':'tenantA1234567890123';
 batch.set(db.doc('tenants/'+tenant+'/members/'+uid),{uid,tenantId:tenant,role:uid.startsWith('owner')?'owner':'member',status:'active'});
}
await auth.createUser({uid:'adminQA',email:'adminqa@example.invalid',password,emailVerified:true});
await auth.setCustomUserClaims('adminQA',{admin:true});
batch.set(db.collection('users').doc('adminQA'),{status:'approved',disabled:false});
for(const [id,ownerUid] of [['tenantA1234567890123','ownerA'],['tenantB1234567890123','ownerB']]){
 batch.set(db.doc('tenants/'+id),{organizationId:id,ownerUid,status:'active',name:id,type:'empresa'});
 batch.set(db.doc('organizations/'+id),{ownerUid,ownerEmail:ownerUid.toLowerCase()+'@example.invalid',status:'approved',name:id,type:'empresa'});
}
const activity='tenants/tenantA1234567890123/activities/activityA';
batch.set(db.doc(activity),{tenantId:'tenantA1234567890123',kind:'event',title:'Evento sintético',description:'Homologação local',
 status:'published',startDate:'2020-01-01',endDate:'2099-12-31',capacity:1,registeredCount:0,waitlistCount:0,nextWaitlistSequence:0});
batch.set(db.doc(activity+'/sessions/sessionA'),{tenantId:'tenantA1234567890123',activityId:'activityA',status:'scheduled',
 startMs:Date.now()-60000,endMs:Date.now()+1800000});
const media='tenants/tenantA1234567890123/activities/mediaActivity';
batch.set(db.doc(media),{tenantId:'tenantA1234567890123',kind:'event',status:'published'});
batch.set(db.doc(media+'/sessions/mediaSession'),{tenantId:'tenantA1234567890123',activityId:'mediaActivity',status:'scheduled',
 startMs:Date.now()-60000,endMs:Date.now()+1800000});
batch.set(db.doc(media+'/tenantActivityEnrollments/viewerQA'),{uid:'viewerQA',tenantId:'tenantA1234567890123',activityId:'mediaActivity',status:'registered'});
batch.set(db.doc('hub_live_sessions/qaNativeSession'),{room:'sala-1',title:'Workshop sintético',status:'scheduled',start:new Date(Date.now()-60000).toISOString(),end:new Date(Date.now()+1800000).toISOString()});
batch.set(db.doc('hub_live_sessions/qaNativeSession'),{room:'sala-1',title:'Workshop sintético',kind:'workshop',status:'scheduled',
 start:new Date(Date.now()-60000).toISOString(),end:new Date(Date.now()+1800000).toISOString(),capacity:10,registeredCount:1});
batch.set(db.doc('hub_live_rooms/sala-1'),{sessions:[{id:'qaNativeSession',title:'Workshop sintético',kind:'workshop',status:'scheduled',start:new Date(Date.now()-60000).toISOString(),end:new Date(Date.now()+1800000).toISOString()}]});
batch.set(db.doc('hub_live_registrations/qaNativeSession_member0'),{status:'registered'});
await batch.commit();
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
const env={...process.env,NEXT_TELEMETRY_DISABLED:'1',
 FIREBASE_ADMIN_PROJECT_ID:project,FIREBASE_ADMIN_CLIENT_EMAIL:'qa@demo-hub-cambui.iam.gserviceaccount.com',FIREBASE_ADMIN_PRIVATE_KEY:privateKey,
 NEXT_PUBLIC_FIREBASE_PROJECT_ID:project,NEXT_PUBLIC_FIREBASE_API_KEY:'synthetic-api-key',
 NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:'localhost',NEXT_PUBLIC_FIREBASE_APP_ID:'1:123:web:synthetic',
 NEXT_PUBLIC_HUB_USE_AUTH_EMULATOR:'true',HUB_TENANT_VIDEO_ENABLED:'true',
 LIVEKIT_URL:'wss://livekit.example.invalid',LIVEKIT_API_KEY:'synthetic-qa-key',LIVEKIT_API_SECRET:'synthetic-qa-secret-at-least-32-characters',
 RESEND_API_KEY:'',HUB_EMAIL_FROM:'',CLOUDINARY_API_KEY:'',CLOUDINARY_API_SECRET:'',CLOUDINARY_CLOUD_NAME:'',CRON_SECRET:''};
const mode=process.env.HUB_QA_PRODUCTION==='true'?['start']:['dev','--webpack'];
const server=spawn(process.execPath,['node_modules/next/dist/bin/next',...mode,'--hostname','127.0.0.1','--port','3219'],{env,stdio:'inherit'});
try{
 if(process.env.HUB_QA_LIVEKIT==='true'){
  let livekitReady=false;
  for(let i=0;i<60;i++){
   try{await fetch('http://127.0.0.1:17880/',{signal:AbortSignal.timeout(1000)});livekitReady=true;break;}catch{}
   await new Promise(resolve=>setTimeout(resolve,500));
  }
  if(!livekitReady)throw Error('LiveKit local indisponível na porta 17880');
 }
 let ready=false;
 for(let i=0;i<90;i++){if(server.exitCode!==null)throw Error('Servidor encerrado');try{ready=(await fetch('http://127.0.0.1:3219/api/health')).ok;}catch{}if(ready)break;await new Promise(r=>setTimeout(r,1000));}
 if(!ready)throw Error('Servidor local indisponível');
 let readyChecks=false;
 for(let attempt=0;attempt<3&&!readyChecks;attempt++){
  const readiness=spawnSync(process.execPath,['scripts/check-local-readiness.mjs','http://127.0.0.1:3219'],{env,stdio:'inherit',timeout:70000});
  readyChecks=readiness.status===0;
  if(!readyChecks)await new Promise(resolve=>setTimeout(resolve,2000));
 }
 if(!readyChecks)throw Error('Verificação local de saúde falhou');
 const pattern=process.env.HUB_QA_TEST_PATTERN;
 const tests=spawn(process.execPath,['--experimental-strip-types','--test','--test-force-exit','--test-concurrency=1',...(pattern?['--test-name-pattern='+pattern]:[]),'tests/qa/homologation.test.mjs','tests/qa/security-adversarial.test.mjs','tests/qa/recordings.test.mjs','tests/qa/recording-browser.test.mjs'],{env,stdio:'inherit'});
 const code=await new Promise((resolve,reject)=>{tests.once('error',reject);tests.once('exit',resolve);});
 if(code!==0)process.exitCode=1;
}finally{
 if(process.platform==='win32')spawnSync('taskkill.exe',['/PID',String(server.pid),'/T','/F'],{stdio:'ignore',timeout:15000});else server.kill('SIGTERM');
 await Promise.race([(async()=>{await db.terminate();await deleteApp(app);})(),new Promise(resolve=>setTimeout(resolve,5000))]);
}
