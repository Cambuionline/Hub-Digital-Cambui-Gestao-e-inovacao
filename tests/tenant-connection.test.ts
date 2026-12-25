import test from 'node:test';
import assert from 'node:assert/strict';
import {connectionSide,connectionTransition} from '../lib/tenant-connection.ts';
import {canAccessTenantResource,type Membership} from '../lib/tenant-permissions.ts';
test('connection decisions require the appropriate side and state',()=>{
 assert.equal(connectionTransition('pending','target','accepted'),'accepted');
 assert.equal(connectionTransition('pending','source','accepted'),null);
 assert.equal(connectionTransition('pending','source','cancelled'),'cancelled');
 assert.equal(connectionTransition('pending','target','cancelled'),null);
 assert.equal(connectionTransition('accepted','source','revoked'),'revoked');
 assert.equal(connectionTransition('rejected','target','accepted'),null);
 assert.equal(connectionSide({sourceTenantId:'a',targetTenantId:'b'},'c'),null);
 assert.equal(connectionSide({sourceTenantId:'a',targetTenantId:'b'},'b'),'target');
});
test('connection permissions are scoped to active authorized members',()=>{
 const member:Membership={uid:'u',tenantId:'a',role:'sales',status:'active'};
 assert.equal(canAccessTenantResource({actorUid:'u',tenantId:'a',permission:'connections.message',membership:member}),true);
 assert.equal(canAccessTenantResource({actorUid:'u',tenantId:'b',permission:'connections.message',membership:member}),false);
 assert.equal(canAccessTenantResource({actorUid:'u',tenantId:'a',permission:'connections.manage',membership:{...member,role:'member'}}),false);
 assert.equal(canAccessTenantResource({actorUid:'u',tenantId:'a',permission:'connections.read',membership:{...member,status:'revoked'}}),false);
});
