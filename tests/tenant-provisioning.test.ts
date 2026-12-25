import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {planTenantProvisioning,type ProvisioningInput} from '../lib/tenant-provisioning.ts';

const base:ProvisioningInput={organizationId:'org1234567890',ownerUid:'owner123',ownerVerified:true,
  ownerProfileApproved:true,tenant:null,ownerMembership:null};
const tenant={organizationId:base.organizationId,ownerUid:base.ownerUid,status:'active'};
const member={uid:base.ownerUid,tenantId:base.organizationId,role:'owner',status:'active'};

test('new approved organization provisions tenant and owner',()=>assert.deepEqual(planTenantProvisioning(base),{ok:true,createTenant:true,createOwner:true}));
test('existing valid tenant and owner are preserved',()=>assert.deepEqual(planTenantProvisioning({...base,tenant,ownerMembership:member}),{ok:true,createTenant:false,createOwner:false}));
test('matching tenant without owner membership can be completed',()=>assert.deepEqual(planTenantProvisioning({...base,tenant}),{ok:true,createTenant:false,createOwner:true}));
test('unverified or unapproved owner is denied',()=>{
  assert.equal(planTenantProvisioning({...base,ownerVerified:false}).ok,false);
  assert.equal(planTenantProvisioning({...base,ownerProfileApproved:false}).ok,false);
  assert.equal(planTenantProvisioning({...base,ownerUid:'../other'}).ok,false);
});
test('conflicting tenant is never overwritten',()=>{
  for(const conflict of [{...tenant,ownerUid:'other'},{...tenant,status:'suspended'},{...tenant,organizationId:'other'}])
    assert.deepEqual(planTenantProvisioning({...base,tenant:conflict}),{ok:false,reason:'TENANT_CONFLICT'});
});

test('only a matching pending tenant with an active owner can resume review',()=>{
 const pending={...tenant,status:'pending_review'};
 assert.equal(planTenantProvisioning({...base,tenant:pending,ownerMembership:member}).ok,false);
 assert.equal(planTenantProvisioning({...base,tenant:pending,resumePendingReview:true}).ok,false);
 assert.equal(planTenantProvisioning({...base,tenant:pending,ownerMembership:{...member,status:'revoked'},resumePendingReview:true}).ok,false);
 assert.deepEqual(planTenantProvisioning({...base,tenant:pending,ownerMembership:member,resumePendingReview:true}),{ok:true,createTenant:false,createOwner:false});
});
test('orphaned or conflicting membership is never overwritten',()=>{
  for(const input of [{...base,ownerMembership:member},{...base,tenant,ownerMembership:{...member,role:'member'}},
    {...base,tenant,ownerMembership:{...member,status:'revoked'}}])
    assert.deepEqual(planTenantProvisioning(input),{ok:false,reason:'MEMBERSHIP_CONFLICT'});
});
