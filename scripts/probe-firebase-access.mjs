import {randomUUID} from 'node:crypto';

// Read only randomly generated, nonexistent identifiers in the approved Preview.
if(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='feat/admin-security-phase2'){
 const projectId=process.env.FIREBASE_ADMIN_PROJECT_ID;
 const clientEmail=process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
 const privateKey=process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g,'\n');
 const safeCode=error=>{
  const code=String(error?.code??'');
  if(['7','permission-denied','auth/insufficient-permission'].includes(code))return 'permission-denied';
  if(['16','unauthenticated','app/invalid-credential','auth/invalid-credential'].includes(code))return 'invalid-credential';
  if(['14','unavailable'].includes(code))return 'unavailable';
  return 'service-error';
 };
 const timeout=()=>new Promise(resolve=>setTimeout(()=>resolve('timeout'),15000));
 let result={auth:'not-configured',firestore:'not-configured'};
 if(projectId&&clientEmail&&privateKey){
  try{
   const {cert,initializeApp}=await import('firebase-admin/app');
   const {getAuth}=await import('firebase-admin/auth');
   const {getFirestore}=await import('firebase-admin/firestore');
   const app=initializeApp({credential:cert({projectId,clientEmail,privateKey})},'hub-access-check');
   const id='hub-diagnostic-'+randomUUID();
   const authCheck=async()=>{
    try{await getAuth(app).getUser(id);return 'ok';}
    catch(error){return error?.code==='auth/user-not-found'?'ok':safeCode(error);}
   };
   const firestoreCheck=async()=>{
    try{await getFirestore(app).collection('users').doc(id).get();return 'ok';}
    catch(error){return safeCode(error);}
   };
   const [auth,firestore]=await Promise.all([
    Promise.race([authCheck(),timeout()]),
    Promise.race([firestoreCheck(),timeout()])
   ]);
   result={auth,firestore};
  }catch{result={auth:'configuration-error',firestore:'configuration-error'};}
 }
 console.info('FIREBASE_ACCESS_CHECK',JSON.stringify(result));
 process.exit(0);
}
