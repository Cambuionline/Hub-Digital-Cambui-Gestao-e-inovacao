import {planTenantProvisioning} from './tenant-provisioning.ts';

type RecordData=Record<string,unknown>;
const object=(v:unknown):v is RecordData=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function reconcileOrganizations(input:unknown){
 if(!Array.isArray(input))throw Error('A entrada deve ser uma lista.');
 const counts=new Map<string,number>();
 for(const item of input)if(object(item)&&typeof item.organizationId==='string')counts.set(item.organizationId,(counts.get(item.organizationId)??0)+1);
 const report={total:input.length,complete:0,createTenant:0,createOwner:0,blocked:0,reasons:{} as Record<string,number>};
 function block(reason:string){report.blocked++;report.reasons[reason]=(report.reasons[reason]??0)+1;}
 for(const item of input){
  if(!object(item)||typeof item.organizationId!=='string'||(item.tenant!==null&&!object(item.tenant))||(item.ownerMembership!==null&&!object(item.ownerMembership))){block('INVALID_INPUT');continue;}
  if((counts.get(item.organizationId)??0)>1){block('DUPLICATE_ORGANIZATION');continue;}
  const plan=planTenantProvisioning({organizationId:item.organizationId,ownerUid:item.ownerUid,ownerVerified:item.ownerVerified===true,ownerProfileApproved:item.ownerProfileApproved===true,tenant:item.tenant as RecordData|null,ownerMembership:item.ownerMembership as RecordData|null});
  if(!plan.ok){block(plan.reason);continue;}
  if(!plan.createTenant&&!plan.createOwner)report.complete++;
  if(plan.createTenant)report.createTenant++;
  if(plan.createOwner)report.createOwner++;
 }
 return report;
}
