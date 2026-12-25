import {validatePublicationDates,type PublicationKind,type PublicationDates} from './publication-dates.ts';

export const ACTIVITY_KINDS=['event','course','opportunity','workshop','mentoring','incubation','acceleration','meeting','consulting'] as const;
export type ActivityStatus='draft'|'published'|'cancelled';
export type ActivityFields={kind:PublicationKind;title:string;description:string;capacity:number|null}&PublicationDates;

export function validateTenantActivity(value:unknown):{fields?:ActivityFields;error?:string}{
  if(!value||typeof value!=='object'||Array.isArray(value))return {error:'Dados inválidos.'};
  const p=value as Record<string,unknown>;
  const title=typeof p.title==='string'?p.title.trim():'';
  const description=typeof p.description==='string'?p.description.trim():'';
  if(!ACTIVITY_KINDS.includes(p.kind as PublicationKind)||title.length<5||title.length>120||description.length<10||description.length>1000)
    return {error:'Informe tipo, título de 5 a 120 caracteres e descrição de 10 a 1000 caracteres.'};
  const dates=validatePublicationDates(p.kind as PublicationKind,p);
  if(!dates.dates)return {error:dates.error};
  if(p.capacity!==undefined&&p.capacity!==null&&p.capacity!==''&&typeof p.capacity!=='number'&&!(typeof p.capacity==='string'&&/^\d+$/.test(p.capacity)))return {error:'Capacidade inválida.'};
  const capacity=p.kind==='opportunity'||p.capacity===undefined||p.capacity===null||p.capacity===''?null:Number(p.capacity);
  if(capacity!==null&&(!Number.isSafeInteger(capacity)||capacity<1||capacity>10000))return {error:'A capacidade deve ser um inteiro entre 1 e 10000.'};
  return {fields:{kind:p.kind as PublicationKind,title,description,capacity,...dates.dates}};
}

export function canTransitionActivity(from:unknown,to:unknown):boolean{
  return (from==='draft'&&(to==='published'||to==='cancelled'))||(from==='published'&&to==='cancelled');
}
