import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
if(process.env.GCLOUD_PROJECT!=='demo-hub-cambui'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:19099'||
 process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:18080')throw Error('Somente emuladores locais');
const base='http://127.0.0.1:3219',tokens=new Map();
async function token(uid){
 if(tokens.has(uid))return tokens.get(uid);
 const response=await fetch('http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic-api-key',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:uid.toLowerCase()+'@example.invalid',password:'Synthetic-QA-Password-2026!',returnSecureToken:true})});
 const data=await response.json();assert.equal(response.status,200);tokens.set(uid,data.idToken);return data.idToken;
}
async function request(uid,path,body){
 return fetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{...(uid?{Authorization:'Bearer '+await token(uid)}:{}),
  ...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
}
test('recordings enforce session membership, consent and private storage',async()=>{
 const app=initializeApp({projectId:'demo-hub-cambui'},'qa-recordings'),db=getFirestore(app);
 const session=db.doc('hub_live_sessions/qaRecordingSession'),enrollment=db.doc('hub_live_registrations/qaRecordingSession_member0');
 const recording=db.doc('hub_recordings/qaRecordingDraft'),presence=db.doc('hub_recording_presence/qaRecordingSession');
 const scope={room:'sala-1',sessionId:session.id};
 try{
  const seed=db.batch();
  seed.set(session,{room:'sala-1',title:'Curso sintético',status:'scheduled',start:new Date(Date.now()-60000).toISOString(),end:new Date(Date.now()+600000).toISOString()});
  seed.set(enrollment,{status:'registered'});
  seed.set(recording,{...scope,title:'Curso sintético',status:'draft',visibility:'enrolled',mime:'video/webm',bytes:1024,generation:'12345',createdAt:FieldValue.serverTimestamp(),createdBy:'adminQA'});
  await seed.commit();
  assert.equal((await request(null,'live-recordings')).status,403);
  assert.equal((await request('member0','live-recordings',{...scope,action:'start',consent:true})).status,403);
  assert.equal((await request('adminQA','live-recordings',{...scope,action:'start'})).status,400);
  assert.equal((await request('adminQA','live-recordings',{...scope,action:'start',consent:true})).status,200);
  const live='live-recordings?live=1&room=sala-1&sessionId='+session.id;
  assert.equal((await (await request('member0',live)).json()).active,true);
  assert.equal((await request('member1',live)).status,403);
  assert.equal((await request('member0','live-recordings/'+recording.id)).status,403);
  assert.equal((await request('adminQA','live-recordings',{...scope,action:'init',mime:'video/webm',consent:true})).status,503);
  assert.equal((await request('adminQA','live-recordings',{...scope,action:'publish',id:recording.id,reviewed:false,visibility:'hub'})).status,400);
  assert.equal((await request('adminQA','live-recordings',{...scope,action:'stop'})).status,200);
  assert.equal((await (await request('member0',live)).json()).active,false);
 }finally{const b=db.batch();for(const ref of [session,enrollment,recording,presence])b.delete(ref);await b.commit();await deleteApp(app);}
});
