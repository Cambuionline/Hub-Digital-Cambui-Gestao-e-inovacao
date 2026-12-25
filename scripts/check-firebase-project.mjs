import {createPrivateKey} from 'node:crypto';

const client=process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const admin=process.env.FIREBASE_ADMIN_PROJECT_ID;
const email=process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const key=process.env.FIREBASE_ADMIN_PRIVATE_KEY;
let keyFormat='missing';
if(key){
  try{createPrivateKey(key.replace(/\\n/g,'\n'));keyFormat='valid';}
  catch{keyFormat='invalid';}
}
console.info('FIREBASE_PRECHECK',JSON.stringify({
  projectAlignment:client&&admin?(client===admin?'match':'mismatch'):'missing',
  clientEmailConfigured:!!email,
  privateKeyFormat:keyFormat
}));
