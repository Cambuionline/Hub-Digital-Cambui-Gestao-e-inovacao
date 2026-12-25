/** Calendar date used by the HUB in São Paulo. */
const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
export function businessDate(date:Date=new Date()):string{
 const parts=formatter.formatToParts(date);
 const part=(type:Intl.DateTimeFormatPartTypes)=>parts.find(p=>p.type===type)?.value??'';
 return `${part('year')}-${part('month')}-${part('day')}`;
}
