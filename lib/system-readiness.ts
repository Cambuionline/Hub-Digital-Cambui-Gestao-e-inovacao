export function configurationReadiness(env:Record<string,string|undefined>){
 const has=(...keys:string[])=>keys.every(key=>typeof env[key]==='string'&&!!env[key]?.trim());
 return {firebaseAdmin:has('FIREBASE_ADMIN_PROJECT_ID','FIREBASE_ADMIN_CLIENT_EMAIL','FIREBASE_ADMIN_PRIVATE_KEY'),
  cloudinary:has('CLOUDINARY_CLOUD_NAME','CLOUDINARY_API_KEY','CLOUDINARY_API_SECRET'),
  email:has('RESEND_API_KEY','HUB_EMAIL_FROM'),scheduler:has('CRON_SECRET'),
  livekit:has('LIVEKIT_URL','LIVEKIT_API_KEY','LIVEKIT_API_SECRET'),tenantVideoEnabled:env.HUB_TENANT_VIDEO_ENABLED==='true'};
}
