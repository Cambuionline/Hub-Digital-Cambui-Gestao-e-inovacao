import {pageCopy} from '@/lib/site-copy';
export const pages={
 home:'Página inicial',login:'Acesso ao HUB',cadastro:'Criar conta',perfil:'Meu perfil',
 propriedade:'Propriedade empresarial','conexoes-empresariais':'Conexões empresariais',
 empresas:'Contexto empresarial',convites:'Convites recebidos','auditoria-empresarial':'Auditoria empresarial',
 diretorio:'Diretório de organizações',organizacoes:'Minhas organizações',atividades:'Agenda empresarial',
 mensagens:'Central de mensagens',conexoes:'Minhas conexões',agenda:'Agenda e oportunidades',
 salas:'Salas virtuais',equipe:'Equipe',admin:'Painel Gestor',
 'admin-salas':'Salas virtuais · HUB Digital Cambuí','admin-relatorios':'Relatórios das salas virtuais',
 'admin-indicadores':'Indicadores da transmissão','organizacao-membros':'Convidar membro',
 'organizacao-perfil':'Perfil da organização','agenda-detalhe':'Agenda e oportunidades',
 'sala-detalhe':'Sala virtual',privacidade:'Privacidade'
} as const;
export type PageKey=keyof typeof pages;
export const features={memberNetwork:'Conexões entre membros',organizationDirectory:'Diretório de organizações',
 businessAgenda:'Agenda empresarial',messaging:'Mensagens',video:'Salas virtuais'} as const;
export type Feature=keyof typeof features;
export const homeTexts={
 eyebrow:'ECOSSISTEMA DE INOVAÇÃO • BRASIL & MUNDO',title:'Onde conexões se transformam em',
 emphasis:'oportunidades.',intro:'Um ambiente digital para aproximar empreendedores, startups, investidores, empresas, instituições e profissionais que impulsionam a inovação.',
 ecosystemTitle:'Um HUB para diferentes protagonistas',ecosystemIntro:'Integração entre negócios, conhecimento, investimento e desenvolvimento econômico.',
 opportunityTitle:'Conexões, capacitações, eventos e experiências ao vivo.',
 opportunityIntro:'O HUB reunirá networking profissional, oportunidades de negócios, mentorias, formação e ambientes de transmissão e interação.',
 aboutTitle:'Inovação que aproxima pessoas e instituições.',
 aboutIntro:'O HUB Digital Cambuí Gestão & Inovação é uma iniciativa de articulação e desenvolvimento de negócios em escala nacional e internacional.',
 entrepreneurTitle:'Empreendedores e startups',entrepreneurIntro:'Visibilidade, capacitação, conexões e oportunidades de crescimento.',
 investorTitle:'Investidores e empresas',investorIntro:'Encontre soluções, parceiros e oportunidades de inovação.',
 institutionTitle:'Instituições e governo',institutionIntro:'Conecte demandas públicas, ICTs e ecossistemas de desenvolvimento econômico.',
 mentorTitle:'Mentores e especialistas',mentorIntro:'Compartilhe conhecimento e participe de projetos transformadores.'
} as const;
export type HomeText=keyof typeof homeTexts;
export type PageSetting={title:string;intro:string;imageId:string};
export type SiteSettings={revision:number;primary:string;accent:string;logoId:string;privacyContact:string;privacyNotice:string;
 features:Record<Feature,boolean>;pages:Partial<Record<PageKey,PageSetting>>;home:Partial<Record<HomeText,string>>;copy:Record<string,string>};
export function defaultSettings():SiteSettings{return {revision:0,primary:'#071b35',accent:'#dba24c',logoId:'',privacyContact:'',privacyNotice:'',
 features:{memberNetwork:true,organizationDirectory:true,businessAgenda:true,messaging:true,video:true},pages:{},home:{},copy:{}};}
export const assetId=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
export const color=(v:unknown):v is string=>typeof v==='string'&&/^#[0-9a-fA-F]{6}$/.test(v);
export function validateSettings(input:unknown):SiteSettings|null{
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const x=input as Record<string,unknown>;
 if(!Number.isSafeInteger(x.revision)||Number(x.revision)<0||!color(x.primary)||!color(x.accent)||
  !(x.logoId===''||assetId(x.logoId))||typeof x.privacyContact!=='string'||x.privacyContact.length>254||
  (x.privacyContact!==''&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.privacyContact))||
  typeof x.privacyNotice!=='string'||x.privacyNotice.length>10000||!x.features||!x.pages||!x.home)return null;
 const result=defaultSettings();result.revision=Number(x.revision);result.primary=x.primary;result.accent=x.accent;
 result.logoId=x.logoId;result.privacyContact=x.privacyContact.trim();result.privacyNotice=x.privacyNotice;
 const flags=x.features as Record<string,unknown>;
 for(const k of Object.keys(features) as Feature[]){if(typeof flags[k]!=='boolean')return null;result.features[k]=flags[k] as boolean;}
 const entries=x.pages as Record<string,unknown>;
 for(const k of Object.keys(pages) as PageKey[]){
  if(entries[k]===undefined)continue;
  const p=entries[k] as Record<string,unknown>;
  if(!p||typeof p.title!=='string'||p.title.length>160||typeof p.intro!=='string'||p.intro.length>2000||!(p.imageId===''||assetId(p.imageId)))return null;
  result.pages[k]={title:p.title,intro:p.intro,imageId:p.imageId};
 }
 const h=x.home as Record<string,unknown>;
 for(const k of Object.keys(homeTexts) as HomeText[]){if(h[k]===undefined)continue;if(typeof h[k]!=='string'||(h[k] as string).length>2000)return null;result.home[k]=h[k] as string;}
 if(x.copy!==undefined){
  if(!x.copy||typeof x.copy!=='object'||Array.isArray(x.copy))return null;
  const copy=x.copy as Record<string,unknown>;
  for(const key of Object.keys(pageCopy)){if(copy[key]===undefined)continue;if(typeof copy[key]!=='string'||(copy[key] as string).length>2000)return null;result.copy[key]=copy[key] as string;}
 }
 return result;
}
