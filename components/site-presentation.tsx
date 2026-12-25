'use client';
import {createContext,useContext,useEffect,useState,type CSSProperties,type ReactNode} from 'react';
import {defaultSettings,homeTexts,pages,type HomeText,type PageKey,type SiteSettings} from '@/lib/site-settings';
import {pageCopy} from '@/lib/site-copy';
const Context=createContext<SiteSettings>(defaultSettings());
export const useSiteSettings=()=>useContext(Context);
export function SitePresentation({children}:{children:ReactNode}){
 const [settings,setSettings]=useState(defaultSettings);
 useEffect(()=>{let active=true;const load=()=>{void fetch('/api/site-settings',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{if(active&&d?.settings)setSettings(d.settings);}).catch(()=>{});};load();window.addEventListener('site-settings-updated',load);return()=>{active=false;window.removeEventListener('site-settings-updated',load);};},[]);
 const style={'--site-primary':settings.primary,'--site-accent':settings.accent} as CSSProperties;
 return <Context.Provider value={settings}><div className="site-presentation" style={style}>{children}</div></Context.Provider>;
}
export function ManagedHeading({page,fallback}:{page:PageKey;fallback?:string}){
 const s=useSiteSettings(),p=s.pages[page];
 return <><ManagedBanner page={page}/><h1>{p?.title||fallback||pages[page]}</h1>{p?.intro&&<p className="managed-intro">{p.intro}</p>}</>;
}
export function ManagedBanner({page}:{page:PageKey}){
 const id=useSiteSettings().pages[page]?.imageId;
 return id?<img className={'managed-banner'+(page==='home'?' managed-home-banner':'')} src={'/api/site-assets/'+id} alt=""/>:null;
}
export function ManagedText({field}:{field:HomeText}){
 const s=useSiteSettings();return <>{s.home[field]||homeTexts[field]}</>;
}
export function ManagedCopy({id}:{id:string}){
 const s=useSiteSettings();return <>{s.copy[id]||pageCopy[id]?.fallback||''}</>;
}
export function ManagedLogo({fallback}:{fallback:ReactNode}){
 const id=useSiteSettings().logoId;return id?<img className="managed-logo" src={'/api/site-assets/'+id} alt="Logomarca do HUB"/>:<>{fallback}</>;
}
