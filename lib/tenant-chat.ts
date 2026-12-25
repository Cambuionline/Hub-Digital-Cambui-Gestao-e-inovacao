export function validateChatMessage(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const text=value.trim();
 if(!text||text.length>2000||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text))return null;
 return text;
}
export function chatAllowed(input:{activeMember:boolean;manage:boolean;registered:boolean;activityStatus:unknown;endDate:unknown;today:string;write:boolean}){
 if(!input.activeMember||typeof input.activityStatus!=='string')return false;
 if(input.write)return input.activityStatus==='published'&&typeof input.endDate==='string'&&input.endDate>=input.today&&(input.manage||input.registered);
 return (input.manage&&['draft','published','cancelled'].includes(input.activityStatus))||
  (input.registered&&['published','cancelled'].includes(input.activityStatus));
}
