import {businessDate} from './business-date.ts';
export const HUB_ROOMS=[
 {id:'sala-1',name:'SALA 1 - AUDITÓRIO PRINCIPAL'},
 {id:'sala-2',name:'SALA 2 - CAMBUÍ'},
 {id:'sala-3',name:'SALA 3 - REUNIÃO'},
 {id:'sala-4',name:'SALA 4 - CURSOS'}
] as const;
export const hubRoomName=(id:string)=>HUB_ROOMS.find(r=>r.id===id)?.name??id;
export const hubRoomId=(id:unknown):id is typeof HUB_ROOMS[number]['id']=>HUB_ROOMS.some(r=>r.id===id);
export const liveRoomName=(room:string,session:string)=>{
 if(!hubRoomId(room)||!/^[A-Za-z0-9_-]{1,150}$/.test(session))throw Error('Sala inválida');
 return 'hub-'+room+'-'+session;
};
export function agendaKind(kind:string){
 if(kind==='lecture'||kind==='live')return 'event';
 if(kind==='training')return 'course';
 return kind;
}
export function roomAnnouncement(room:string,id:string,title:string,kind:string,start:string,end:string,capacity:number|null){
 return {kind:agendaKind(kind),title,description:'Atividade em '+hubRoomName(room)+'.',href:'/salas/'+room+'/'+id,
  room,sessionId:id,startAt:start,endAt:end,startDate:businessDate(new Date(start)),endDate:businessDate(new Date(end)),
  deadline:null,capacity,registeredCount:0,waitlistCount:0,status:'published'};
}
