import test from 'node:test';
import assert from 'node:assert/strict';
import {recentAuthentication,validTransferAcceptance} from '../lib/ownership-policy.ts';
test('ownership changes require a recent sign-in',()=>{
 const now=1700000000000;
 assert.equal(recentAuthentication(now/1000,now),true);
 for(const v of [undefined,0,now/1000+1,now/1000-601,'1700000000'])assert.equal(recentAuthentication(v,now),false);
});
test('only the designated recipient can accept an unexpired pending transfer',()=>{
 const p={status:'pending',sourceUid:'owner',targetUid:'target',expiresAtMs:2000};
 assert.equal(validTransferAcceptance(p,'target','owner',1000),true);
 assert.equal(validTransferAcceptance(p,'other','owner',1000),false);
 assert.equal(validTransferAcceptance(p,'target','newOwner',1000),false);
 assert.equal(validTransferAcceptance(p,'target','owner',2000),false);
 assert.equal(validTransferAcceptance({...p,status:'cancelled'},'target','owner',1000),false);
});
