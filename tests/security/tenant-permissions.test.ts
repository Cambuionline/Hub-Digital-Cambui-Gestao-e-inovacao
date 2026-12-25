import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {canAccessTenantResource,type Membership} from '../../lib/tenant-permissions.ts';
const member=(tenantId='tenantA',role:Membership['role']='manager',status:Membership['status']='active'):Membership=>({uid:'userA',tenantId,role,status});
test('deny cross-tenant resource even when member has permission',()=>assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'activities.manage',membership:member(),resource:{tenantId:'tenantB'}}),false));
test('deny wrong tenant membership',()=>assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantB',permission:'activities.manage',membership:member()}),false));
test('deny different identity',()=>assert.equal(canAccessTenantResource({actorUid:'userB',tenantId:'tenantA',permission:'activities.manage',membership:member()}),false));
test('deny revoked and suspended membership',()=>{for(const status of ['revoked','suspended','invited'] as const)assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'activities.manage',membership:member('tenantA','manager',status)}),false)});
test('deny finance access to manager',()=>assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'finance.read',membership:member()}),false));
test('allow finance role only its own tenant',()=>assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'finance.read',membership:member('tenantA','finance'),resource:{tenantId:'tenantA'}}),true));
test('explicit deny override wins',()=>assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'activities.manage',membership:{...member(),permissionsOverrides:{'activities.manage':false}}}),false));
test('explicit allow override is scoped to tenant',()=>assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'finance.read',membership:{...member(),permissionsOverrides:{'finance.read':true}},resource:{tenantId:'tenantB'}}),false));
test('deny missing membership and malformed tenant',()=>{assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'tenant.read',membership:null}),false);assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'../other',permission:'tenant.read',membership:member()}),false)});

test('owner may manage members within own tenant',()=>assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'members.manage',membership:member('tenantA','owner')}),true));
test('coordinator and manager cannot manage memberships',()=>{for(const role of ['coordinator','manager','finance','marketing','sales','support','member'] as const)assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'members.manage',membership:member('tenantA',role)}),false)});
test('suspended owner cannot manage members',()=>assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'members.manage',membership:member('tenantA','owner','suspended')}),false));
test('cross-tenant owner cannot manage another company',()=>assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantB',permission:'members.manage',membership:member('tenantA','owner')}),false));
test('override cannot bypass cross-tenant resource ownership',()=>assert.equal(canAccessTenantResource({actorUid:'userA',tenantId:'tenantA',permission:'members.manage',membership:{...member('tenantA','member'),permissionsOverrides:{'members.manage':true}},resource:{tenantId:'tenantB'}}),false));
