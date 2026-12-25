export type ConnectionState='pending'|'accepted'|'rejected'|'cancelled'|'revoked';
export function connectionTransition(state:unknown,side:'source'|'target',decision:unknown):ConnectionState|null{
 if(state==='pending'&&side==='target'&&(decision==='accepted'||decision==='rejected'))return decision;
 if(state==='pending'&&side==='source'&&decision==='cancelled')return decision;
 if(state==='accepted'&&decision==='revoked')return decision;
 return null;
}
export function connectionSide(data:Record<string,unknown>,tenantId:string):'source'|'target'|null{
 if(data.sourceTenantId===data.targetTenantId)return null;
 return data.sourceTenantId===tenantId?'source':data.targetTenantId===tenantId?'target':null;
}
