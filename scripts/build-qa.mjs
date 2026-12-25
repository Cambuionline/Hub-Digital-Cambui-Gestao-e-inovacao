// Build a separate, synthetic-only bundle for local browser tests.
import {spawnSync} from 'node:child_process';
import {generateKeyPairSync} from 'node:crypto';
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
const env={...process.env,HUB_QA_PRODUCTION:'true',GCLOUD_PROJECT:'demo-hub-cambui',
 NEXT_TELEMETRY_DISABLED:'1',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'demo-hub-cambui',
 NEXT_PUBLIC_FIREBASE_API_KEY:'synthetic-api-key',NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:'localhost',
 NEXT_PUBLIC_FIREBASE_APP_ID:'1:123:web:synthetic',NEXT_PUBLIC_HUB_USE_AUTH_EMULATOR:'true',
 FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:19099',FIRESTORE_EMULATOR_HOST:'127.0.0.1:18080',
 FIREBASE_ADMIN_PROJECT_ID:'demo-hub-cambui',FIREBASE_ADMIN_CLIENT_EMAIL:'qa@demo-hub-cambui.iam.gserviceaccount.com',
 FIREBASE_ADMIN_PRIVATE_KEY:privateKey,GOOGLE_APPLICATION_CREDENTIALS:'',
 RESEND_API_KEY:'',HUB_EMAIL_FROM:'',CLOUDINARY_API_KEY:'',CLOUDINARY_API_SECRET:'',CLOUDINARY_CLOUD_NAME:'',
 LIVEKIT_URL:'',LIVEKIT_API_KEY:'',LIVEKIT_API_SECRET:'',CRON_SECRET:''};
const result=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build','--webpack'],{env,stdio:'inherit'});
if(result.error)throw result.error;
process.exitCode=result.status??1;
