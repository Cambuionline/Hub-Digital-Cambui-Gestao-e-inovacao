import {spawnSync} from 'node:child_process';
const build=spawnSync(process.execPath,['scripts/build-qa.mjs'],{stdio:'inherit'});
if(build.error)throw build.error;
if(build.status!==0)process.exit(build.status??1);
const qa=spawnSync(process.execPath,[
 'node_modules/firebase-tools/lib/bin/firebase.js','emulators:exec','--only','auth,firestore',
 '--project','demo-hub-cambui','--config','firebase.qa.json','node scripts/qa-homologation.mjs'
],{stdio:'inherit',env:{...process.env,HUB_QA_PRODUCTION:'true'}});
if(qa.error)throw qa.error;
process.exitCode=qa.status??1;
