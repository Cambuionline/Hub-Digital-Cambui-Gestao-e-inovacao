export function tenantVideoRole(input:{activeMember:boolean;manage:boolean;registered:boolean;activityStatus:unknown;sessionStatus:unknown;startMs:unknown;endMs:unknown;now:number}):'presenter'|'viewer'|null{
 const {activeMember,manage,registered,activityStatus,sessionStatus,startMs,endMs,now}=input;
 if(!activeMember||activityStatus!=='published'||sessionStatus!=='scheduled'||typeof startMs!=='number'||typeof endMs!=='number'||
  !Number.isSafeInteger(startMs)||!Number.isSafeInteger(endMs)||endMs<=startMs||now<startMs-15*60000||now>=endMs||(!manage&&!registered))return null;
 return manage?'presenter':'viewer';
}
export function videoTokenSeconds(endMs:number,now:number){return Math.max(0,Math.min(300,Math.floor((endMs-now)/1000)));}
