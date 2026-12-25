import 'server-only';
import {adminDb} from '@/lib/firestore-admin';
import {defaultSettings,validateSettings,type SiteSettings} from '@/lib/site-settings';
export async function readSiteSettings():Promise<SiteSettings>{
 const doc=await adminDb().doc('siteSettings/current').get();
 return doc.exists?(validateSettings(doc.data())??defaultSettings()):defaultSettings();
}
export function referencedAssets(s:SiteSettings){
 return new Set([s.logoId,...Object.values(s.pages).map(p=>p?.imageId??'')].filter(Boolean));
}
