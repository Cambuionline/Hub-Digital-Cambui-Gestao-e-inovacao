/** @type {import('next').NextConfig} */
const qaProduction=process.env.HUB_QA_PRODUCTION==='true';
if(qaProduction&&(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!=='demo-hub-cambui'||process.env.GCLOUD_PROJECT!=='demo-hub-cambui'))
 throw Error('Build de homologação exige projeto demo-hub-cambui');
const config={
 distDir:qaProduction?'.next-qa':'.next',
 typescript:{tsconfigPath:qaProduction?'tsconfig.qa.json':'tsconfig.json'},
 agentRules:false,
 experimental:{agentUpgrade:false},
 async headers(){return [{source:'/:path*',headers:[
  {key:'X-Content-Type-Options',value:'nosniff'},
  {key:'X-Frame-Options',value:'SAMEORIGIN'},
  {key:'Content-Security-Policy',value:"base-uri 'self'; object-src 'none'; frame-ancestors 'self'"},
  {key:'Content-Security-Policy-Report-Only',value:"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://res.cloudinary.com; media-src 'self' blob:; connect-src 'self' https: wss:; frame-src 'self' https://accounts.google.com https://*.firebaseapp.com; base-uri 'self'; object-src 'none'; frame-ancestors 'self'"},
  {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
  {key:'Permissions-Policy',value:'camera=(self), microphone=(self), geolocation=()'}
 ]}];}
};
export default config;
