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
  {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
  {key:'Permissions-Policy',value:'camera=(self), microphone=(self), geolocation=()'}
 ]}];}
};
export default config;
