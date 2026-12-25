import 'server-only';
import {adminDb} from '@/lib/firestore-admin';
import {defaultSettings,validateSettings,type SiteSettings} from '@/lib/site-settings';
export async function readSiteSettings():Promise<SiteSettings>{
 const doc=await adminDb().doc('siteSettings/current').get();
 if(!doc.exists)return defaultSettings();
 const settings=validateSettings(doc.data());
 if(!settings)throw Error('INVALID_SITE_SETTINGS');
 return settings;
}
export function recoverySettings(revision:unknown):SiteSettings{
 const settings=defaultSettings();
 settings.revision=Number.isSafeInteger(revision)&&Number(revision)>=0?Number(revision):0;
 for(const key of Object.keys(settings.features) as (keyof typeof settings.features)[])settings.features[key]=false;
 return settings;
}
export function referencedAssets(s:SiteSettings){
 return new Set([s.logoId,...Object.values(s.pages).map(p=>p?.imageId??'')].filter(Boolean));
}
