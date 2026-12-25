import {businessDate} from './business-date.ts';
const wallClock=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
export function parseHubLocalTime(value:unknown):number|null{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return null;
 const target=Date.parse(value+'Z');if(!Number.isFinite(target)||new Date(target).toISOString().slice(0,16)!==value)return null;
 let candidate=target;
 for(let i=0;i<4;i++){
  const parts=wallClock.formatToParts(new Date(candidate)),get=(t:Intl.DateTimeFormatPartTypes)=>Number(parts.find(p=>p.type===t)?.value);
  const represented=Date.UTC(get('year'),get('month')-1,get('day'),get('hour'),get('minute'),get('second'));
  const delta=target-represented;if(delta===0)return candidate;candidate+=delta;
 }
 return null;
}
export type RoomSlot={sessionId:string;activityId:string;startMs:number;endMs:number};
export function scheduleWindow(start:unknown,end:unknown,now:number,startDate:unknown,endDate:unknown){
 const startMs=parseHubLocalTime(start),endMs=parseHubLocalTime(end);
 if(startMs===null||endMs===null||startMs<=now||endMs<=startMs||endMs-startMs>8*3600000)return null;
 const day=businessDate(new Date(startMs));
 if(day!==businessDate(new Date(endMs))||typeof startDate!=='string'||typeof endDate!=='string'||day<startDate||day>endDate)return null;
 return {day,startMs,endMs};
}
export function overlaps(a:{startMs:number;endMs:number},b:{startMs:number;endMs:number}){return a.startMs<b.endMs&&a.endMs>b.startMs;}
export function validRoomSlots(value:unknown):value is RoomSlot[]{
 return Array.isArray(value)&&value.length<=100&&value.every(s=>s&&typeof s.sessionId==='string'&&typeof s.activityId==='string'&&Number.isSafeInteger(s.startMs)&&Number.isSafeInteger(s.endMs)&&s.endMs>s.startMs);
}
