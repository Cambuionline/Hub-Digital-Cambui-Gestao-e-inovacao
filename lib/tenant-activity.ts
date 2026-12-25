import {validatePublicationDates,type PublicationKind,type PublicationDates} from './publication-dates.ts';

export const ACTIVITY_KINDS=['event','course','opportunity','workshop','mentoring','incubation','acceleration','meeting','consulting'] as const;
export type ActivityStatus='draft'|'published'|'cancelled';
export type ActivityFields={kind:PublicationKind;title:string;description:string}&PublicationDates;

export function validateTenantActivity(value:unknown):{fields?:ActivityFields;error?:string}{
  if(!value||typeof value!=='object'||Array.isArray(value))return {error:'Dados inválidos.'};
  const p=value as Record<string,unknown>;
  const title=typeof p.title==='string'?p.title.trim():'';
  const description=typeof p.description==='string'?p.description.trim():'';
  if(!ACTIVITY_KINDS.includes(p.kind as PublicationKind)||title.length<5||title.length>120||description.length<10||description.length>1000)
    return {error:'Informe tipo, título de 5 a 120 caracteres e descrição de 10 a 1000 caracteres.'};
  const dates=validatePublicationDates(p.kind as PublicationKind,p);
  if(!dates.dates)return {error:dates.error};
  return {fields:{kind:p.kind as PublicationKind,title,description,...dates.dates}};
}

export function canTransitionActivity(from:unknown,to:unknown):boolean{
  return (from==='draft'&&(to==='published'||to==='cancelled'))||(from==='published'&&to==='cancelled');
}
