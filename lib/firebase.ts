import {getApp,getApps,initializeApp} from 'firebase/app';
import {getAuth,connectAuthEmulator} from 'firebase/auth';
let emulatorConnected=false;
export function createFirebaseClient(){
 const config={apiKey:process.env.NEXT_PUBLIC_FIREBASE_API_KEY,authDomain:process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,projectId:process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,appId:process.env.NEXT_PUBLIC_FIREBASE_APP_ID};
 if(!config.apiKey||!config.authDomain||!config.projectId||!config.appId) throw new Error('Firebase não configurado');
 const app=getApps().length?getApp():initializeApp(config);
 const auth=getAuth(app);
 if(process.env.NEXT_PUBLIC_HUB_USE_AUTH_EMULATOR==='true'&&!emulatorConnected){
  if(config.projectId!=='demo-hub-cambui'||typeof window==='undefined'||!['localhost','127.0.0.1'].includes(window.location.hostname))throw new Error('Emulador permitido apenas na homologação local');
  connectAuthEmulator(auth,'http://127.0.0.1:19099',{disableWarnings:true});emulatorConnected=true;
 }
 return {app,auth};
}
