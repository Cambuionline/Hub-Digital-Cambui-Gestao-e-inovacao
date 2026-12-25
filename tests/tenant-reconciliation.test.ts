import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileOrganizations} from '../lib/tenant-reconciliation.ts';
const base={organizationId:'organization001',ownerUid:'owner1',ownerVerified:true,ownerProfileApproved:true,tenant:null,ownerMembership:null};
test('reports proposed changes without modifying input',()=>{
 const data=[{...base}];const before=JSON.stringify(data);
 assert.deepEqual(reconcileOrganizations(data),{total:1,complete:0,createTenant:1,createOwner:1,blocked:0,reasons:{}});
 assert.equal(JSON.stringify(data),before);
});
test('duplicates and unverified owners are blocked',()=>{
 const report=reconcileOrganizations([base,base,{...base,organizationId:'organization002',ownerVerified:false}]);
 assert.equal(report.blocked,3);assert.deepEqual(report.reasons,{DUPLICATE_ORGANIZATION:2,INVALID_OWNER:1});assert.equal(report.createTenant,0);
});
test('missing evidence and invalid input fail closed',()=>{
 assert.throws(()=>reconcileOrganizations({}));
 const report=reconcileOrganizations([null,{...base,tenant:undefined}]);assert.equal(report.blocked,2);
});
