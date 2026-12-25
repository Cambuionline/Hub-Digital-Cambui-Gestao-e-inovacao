'use client';
import {useEffect,useRef,useState} from 'react';
import type {User} from 'firebase/auth';
import {defaultSettings,features,homeTexts,pages,type Feature,type HomeText,type PageKey,type SiteSettings} from '@/lib/site-settings';
import {pageCopy} from '@/lib/site-copy';

type Tab='features'|'privacy'|'health'|'audit'|'visual'|'content';
type Audit={id:string;action:string;resource:string;actor:string;createdAt:string|null};
const tabs:Record<Tab,string>={features:'Funcionalidades',privacy:'Segurança e LGPD',health:'Saúde do sistema',audit:'Auditoria',visual:'Layout e comunicação visual',content:'Textos e páginas'};
const homeLabels:Record<HomeText,string>={eyebrow:'Chamada superior',title:'Título principal',emphasis:'Destaque do título',intro:'Apresentação',
 ecosystemTitle:'Título do ecossistema',ecosystemIntro:'Descrição do ecossistema',opportunityTitle:'Título de oportunidades',opportunityIntro:'Descrição de oportunidades',
 aboutTitle:'Título sobre o HUB',aboutIntro:'Descrição sobre o HUB',entrepreneurTitle:'Título de empreendedores',entrepreneurIntro:'Descrição de empreendedores',
 investorTitle:'Título de investidores',investorIntro:'Descrição de investidores',institutionTitle:'Título de instituições',institutionIntro:'Descrição de instituições',
 mentorTitle:'Título de mentores',mentorIntro:'Descrição de mentores'};
export default function SiteSettingsManager({user}:{user:User}){
 const [tab,setTab]=useState<Tab>('features'),[draft,setDraft]=useState<SiteSettings>(defaultSettings);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [recovery,setRecovery]=useState(false);
 const [page,setPage]=useState<PageKey>('home'),[health,setHealth]=useState<Record<string,unknown>|null>(null);
 const [audit,setAudit]=useState<Audit[]>([]),[cursor,setCursor]=useState<string|null>(null);
 const [previews,setPreviews]=useState<Record<string,string>>({});
 const urls=useRef<string[]>([]);
 async function request(path:string,init:RequestInit={}){
  const token=await user.getIdToken();
  const r=await fetch(path,{...init,headers:{...init.headers,Authorization:'Bearer '+token},cache:'no-store'});
  const d=await r.json();if(!r.ok)throw Error(d.error??'Operação indisponível.');return d;
 }
 async function reload(){
  setBusy(true);setMessage('');
  try{const d=await request('/api/site-settings?admin=1');setDraft(d.settings);setRecovery(d.recoveryRequired===true);setReady(true);setPreviews({});}
  catch(e){setMessage(e instanceof Error?e.message:'Falha na consulta.');}
  finally{setBusy(false);}
 }
 useEffect(()=>{void reload();return()=>{urls.current.forEach(URL.revokeObjectURL);};},[user]);
 function update<K extends keyof SiteSettings>(key:K,value:SiteSettings[K]){setDraft(old=>({...old,[key]:value}));}
 function updatePage(key:PageKey,patch:Partial<{title:string;intro:string;imageId:string}>){
  setDraft(old=>({...old,pages:{...old.pages,[key]:{title:'',intro:'',imageId:'',...old.pages[key],...patch}}}));
 }
 async function upload(file:File|undefined,kind:'banner'|'logo'){
  if(!file)return;
  if(!['image/jpeg','image/png'].includes(file.type)||file.size>3000000){setMessage('Selecione JPG ou PNG de até 3 MB.');return;}
  setBusy(true);setMessage('');
  try{
   const form=new FormData();form.set('file',file);form.set('kind',kind);
   const d=await request('/api/site-assets',{method:'POST',body:form});
   const url=URL.createObjectURL(file);urls.current.push(url);setPreviews(old=>({...old,[d.id]:url}));
   if(kind==='logo')update('logoId',d.id);else updatePage(page,{imageId:d.id});
   setMessage('Imagem otimizada. Publique as alterações para disponibilizá-la.');
  }catch(e){setMessage(e instanceof Error?e.message:'Falha no upload.');}
  finally{setBusy(false);}
 }
 async function save(){
  if(!window.confirm('Publicar estas configurações para todo o HUB?'))return;
  setBusy(true);setMessage('');
  try{
   const d=await request('/api/site-settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});
   setDraft(d.settings);setRecovery(false);setMessage('Configurações publicadas.');window.dispatchEvent(new Event('site-settings-updated'));
  }catch(e){setMessage(e instanceof Error?e.message:'Falha ao publicar.');}
  finally{setBusy(false);}
 }
 async function checkHealth(){setBusy(true);setMessage('');try{setHealth(await request('/api/admin/site-health'));}catch(e){setMessage(e instanceof Error?e.message:'Falha na verificação.');}finally{setBusy(false);}}
 async function loadAudit(next?:string){setBusy(true);setMessage('');try{
  const d=await request('/api/admin/site-audit'+(next?'?cursor='+encodeURIComponent(next):''));
  setAudit(old=>next?[...old,...d.items]:d.items);setCursor(d.nextCursor);
 }catch(e){setMessage(e instanceof Error?e.message:'Falha na auditoria.');}finally{setBusy(false);}}
 const current=draft.pages[page]??{title:'',intro:'',imageId:''};
 const image=(id:string)=>previews[id]??'/api/site-assets/'+id;
 return <section aria-label="Configurações do sistema"><h2>Configurações</h2>
  <nav aria-label="Áreas de configuração" style={{display:'flex',gap:8,flexWrap:'wrap'}}>
   {(Object.keys(tabs) as Tab[]).map(t=><button key={t} type="button" aria-pressed={tab===t} onClick={()=>{setTab(t);setMessage('');}}>{tabs[t]}</button>)}
  </nav>
  <p role="status">{message}</p>
  {recovery&&<p role="alert">A configuração armazenada é inválida. Revise a configuração de recuperação, com módulos desativados, antes de publicar.</p>}
  {tab==='features'&&<section><h3>Funcionalidades</h3><p>A desativação suspende o acesso ao módulo para todos os participantes.</p>
   {(Object.keys(features) as Feature[]).map(k=><p key={k}><label><input type="checkbox" checked={draft.features[k]} disabled={!ready||busy} onChange={e=>update('features',{...draft.features,[k]:e.target.checked})}/> {features[k]}</label></p>)}
  </section>}
  {tab==='privacy'&&<section><h3>Segurança e LGPD</h3>
   <p>Autenticação, verificação de e-mail, autorização administrativa e auditoria permanecem obrigatórias.</p>
   <label>Contato público de privacidade<input type="email" maxLength={254} value={draft.privacyContact} onChange={e=>update('privacyContact',e.target.value)}/></label>
   <label>Aviso de privacidade<textarea maxLength={10000} rows={8} value={draft.privacyNotice} onChange={e=>update('privacyNotice',e.target.value)}/></label>
   <p><a href="/privacidade">Consultar página de privacidade</a></p>
  </section>}
  {tab==='health'&&<section><h3>Saúde do sistema</h3><p>Verifica a conexão com o Firestore e a presença de configurações no servidor. Provedores externos não são acionados.</p>
   <button disabled={busy} onClick={()=>void checkHealth()}>Verificar saúde</button>
   {health&&<><p>Consulta Firestore {String(health.firestoreMs)} ms · {String(health.checkedAt)}</p>
    <ul>{Object.entries((health.configuration??{}) as Record<string,boolean>).map(([k,v])=><li key={k}>{k} — {v?'Configurado':'Ausente ou desabilitado'}</li>)}</ul></>}
  </section>}
  {tab==='audit'&&<section><h3>Auditoria</h3><button disabled={busy} onClick={()=>void loadAudit()}>Consultar registros</button>
   <ul>{audit.map(a=><li key={a.id}>{a.createdAt?new Date(a.createdAt).toLocaleString('pt-BR'):''} · {a.action} · {a.resource} · {a.actor}</li>)}</ul>
   {cursor&&<button disabled={busy} onClick={()=>void loadAudit(cursor)}>Carregar anteriores</button>}
  </section>}
  {tab==='visual'&&<section><h3>Layout e comunicação visual</h3>
   <label>Cor principal <input type="color" value={draft.primary} onChange={e=>update('primary',e.target.value)}/></label>
   <label>Cor de destaque <input type="color" value={draft.accent} onChange={e=>update('accent',e.target.value)}/></label>
   <p>Logomarca JPG ou PNG, até 3 MB. Ajuste automático para 400 × 400.</p>
   <input aria-label="Enviar logomarca" type="file" accept="image/jpeg,image/png" disabled={busy} onChange={e=>void upload(e.target.files?.[0],'logo')}/>
   {draft.logoId&&<><img src={image(draft.logoId)} alt="Prévia da logomarca" width={100} height={100} style={{objectFit:'contain'}}/> <button onClick={()=>update('logoId','')}>Remover logomarca</button></>}
  </section>}
  {tab==='content'&&<section><h3>Textos e páginas</h3>
   <label>Página<select value={page} onChange={e=>setPage(e.target.value as PageKey)}>{(Object.keys(pages) as PageKey[]).map(k=><option key={k} value={k}>{pages[k]}</option>)}</select></label>
   {page!=='home'&&<><label>Título personalizado<input maxLength={160} placeholder={pages[page]} value={current.title} onChange={e=>updatePage(page,{title:e.target.value})}/></label>
   <label>Texto de apresentação<textarea maxLength={2000} value={current.intro} onChange={e=>updatePage(page,{intro:e.target.value})}/></label></>}
   {Object.entries(pageCopy).filter(([,v])=>v.page===page).map(([id,v],i)=><label key={id}>Texto da página {i+1}<textarea maxLength={2000} placeholder={v.fallback} value={draft.copy?.[id]??''} onChange={e=>update('copy',{...draft.copy,[id]:e.target.value})}/></label>)}
   {page==='home'&&(Object.keys(homeTexts) as HomeText[]).map(k=><label key={k}>{homeLabels[k]}<textarea maxLength={2000} placeholder={homeTexts[k]} value={draft.home[k]??''} onChange={e=>update('home',{...draft.home,[k]:e.target.value})}/></label>)}
   <p>Imagem da página JPG ou PNG, até 3 MB. Ajuste automático para 1600 × 480 com corte central.</p>
   <input aria-label="Enviar imagem da página" type="file" accept="image/jpeg,image/png" disabled={busy} onChange={e=>void upload(e.target.files?.[0],'banner')}/>
   {current.imageId&&<><img src={image(current.imageId)} alt="Prévia da página" style={{width:'100%',aspectRatio:'1600/480',objectFit:'cover'}}/> <button onClick={()=>updatePage(page,{imageId:''})}>Remover imagem</button></>}
  </section>}
  {['features','privacy','visual','content'].includes(tab)&&<div style={{display:'flex',gap:12,marginTop:24,flexWrap:'wrap'}}>
   <button type="button" disabled={!ready||busy} onClick={()=>void save()}>Publicar configurações</button>
   <button type="button" disabled={busy} onClick={()=>{if(window.confirm('Descartar alterações não publicadas e recarregar?'))void reload();}}>Recarregar</button>
  </div>}
 </section>;
}
