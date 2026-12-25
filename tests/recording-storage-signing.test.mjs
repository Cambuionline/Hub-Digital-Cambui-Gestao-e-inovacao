import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {initializeApp,cert,deleteApp} from 'firebase-admin/app';
import {getStorage} from 'firebase-admin/storage';
import {MAX_RECORDING_BYTES,recordingObject} from '../lib/recording-policy.ts';
test('private upload policy and versioned playback URL can be signed locally',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'}});
 const app=initializeApp({projectId:'demo-hub-cambui',credential:cert({projectId:'demo-hub-cambui',
  clientEmail:'qa@demo-hub-cambui.iam.gserviceaccount.com',privateKey})},'recording-signing-qa');
 try{
  const bucket=getStorage(app).bucket('synthetic-private-bucket'),object=recordingObject('session','recording','video/webm');
  const [policy]=await bucket.file(object).generateSignedPostPolicyV4({expires:Date.now()+60000,
   fields:{'Content-Type':'video/webm'},conditions:[['content-length-range',1,MAX_RECORDING_BYTES]]});
  const decoded=JSON.parse(Buffer.from(policy.fields.policy,'base64').toString());
  assert.ok(decoded.conditions.some(c=>Array.isArray(c)&&c[0]==='content-length-range'&&c[2]===MAX_RECORDING_BYTES));
  assert.equal(policy.fields.key,object);
  const [url]=await bucket.file(object,{generation:'12345'}).getSignedUrl({version:'v4',action:'read',expires:Date.now()+60000,queryParams:{generation:'12345'}});
  assert.equal(new URL(url).searchParams.get('generation'),'12345');
 }finally{await deleteApp(app);}
});
