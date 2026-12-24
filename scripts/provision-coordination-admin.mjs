/** Execute locally with Firebase Admin credentials. Never commit passwords or links. */
import {cert,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {randomBytes} from 'node:crypto';
const email='coordenacaocambuionline@gmail.com';
if(process.env.CONFIRM_PROVISION_ADMIN!==email)throw Error('Confirme o e-mail autorizado em CONFIRM_PROVISION_ADMIN');
const {FIREBASE_ADMIN_PROJECT_ID:projectId,FIREBASE_ADMIN_CLIENT_EMAIL:clientEmail,FIREBASE_ADMIN_PRIVATE_KEY:key}=process.env;
if(!projectId||!clientEmail||!key||projectId!=='hub-digital-cambui')throw Error('Credenciais ou projeto Firebase inválidos');
const app=initializeApp({credential:cert({projectId,clientEmail,privateKey:key.replace(/\\n/g,'\n')})});
const auth=getAuth(app);
let user;
try{user=await auth.getUserByEmail(email);console.log('Conta existente encontrada; senha e claims preservadas.')}catch(e){if(e?.code!=='auth/user-not-found')throw e;user=await auth.createUser({email,emailVerified:false,disabled:false,password:randomBytes(48).toString('base64url'),displayName:'Coordenação Cambuí Online'});console.log('Conta criada com senha aleatória inacessível ao operador.');}
if(user.disabled)throw Error('Conta desabilitada: interrompido');
if(!user.emailVerified){const link=await auth.generateEmailVerificationLink(email);console.log('Envie o link de verificação por canal seguro, sem publicar em logs persistentes:');console.log(link);console.log('Após confirmação, execute grant-initial-admin.mjs com CONFIRM_INITIAL_ADMIN='+email);}
else {console.log('E-mail verificado. Execute grant-initial-admin.mjs com CONFIRM_INITIAL_ADMIN='+email);}
console.log('Usuário deverá usar a opção Esqueci minha senha para definir senha forte antes do primeiro acesso.');
