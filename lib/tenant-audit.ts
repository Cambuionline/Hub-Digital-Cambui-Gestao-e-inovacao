export const AUDIT_ACTIONS=['tenant.provisioned','member.invited','member.invitation_accepted','member.invitation_cancelled','member.updated','activity.created','activity.edit','activity.publish','activity.cancel','enrollment.registered','enrollment.waitlisted','enrollment.cancelled','enrollment.promoted','enrollment.expired_membership','activity.message_sent','session.scheduled','session.cancelled','connection.requested','connection.accepted','connection.rejected','connection.cancelled','connection.revoked','connection.message_sent','ownership.requested','ownership.cancelled','ownership.accepted'] as const;
export function auditEntry(id:string,data:Record<string,unknown>){
 if(typeof data.action!=='string'||!AUDIT_ACTIONS.includes(data.action as typeof AUDIT_ACTIONS[number]))return null;
 const timestamp=data.createdAt as {toDate?:()=>Date}|undefined;
 const date=timestamp&&typeof timestamp.toDate==='function'?timestamp.toDate():null;
 if(!date||!Number.isFinite(date.getTime()))return null;
 const identifier=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v)?v:null;
 return {id,action:data.action,createdAt:date.toISOString(),actorUid:identifier(data.actorUid),targetUid:identifier(data.targetUid),resourceId:identifier(data.resourceId)};
}
