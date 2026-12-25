import test from 'node:test';
import assert from 'node:assert/strict';
import {TENANT_ROLES,TENANT_PERMISSIONS,canAccessTenantResource,type Membership} from '../../lib/tenant-permissions.ts';

test('every role and permission denies foreign resources and inactive memberships',()=>{
 for(const role of TENANT_ROLES)for(const permission of TENANT_PERMISSIONS){
  const membership:Membership={uid:'userA',tenantId:'tenantA',role,status:'active'};
  const input={actorUid:'userA',tenantId:'tenantA',permission,membership};
  assert.equal(canAccessTenantResource({...input,resource:{tenantId:'tenantB'}}),false,role+' '+permission);
  assert.equal(canAccessTenantResource({...input,actorUid:'userB'}),false);
  for(const status of ['invited','suspended','revoked'] as const)
   assert.equal(canAccessTenantResource({...input,membership:{...membership,status}}),false);
 }
});
test('permission overrides cannot bypass tenant boundaries',()=>{
 for(const permission of TENANT_PERMISSIONS){
  const membership:Membership={uid:'userA',tenantId:'tenantA',role:'member',status:'active',permissionsOverrides:{[permission]:true}};
  assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission,membership}),true);
  assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantB',permission,membership}),false);
 }
});
