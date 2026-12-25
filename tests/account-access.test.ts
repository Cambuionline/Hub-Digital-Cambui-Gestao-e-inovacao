import test from 'node:test';
import assert from 'node:assert/strict';
import {accountProfileUsable,accountProfileRestriction} from '../lib/account-access.ts';
test('deleted and blocked profiles stay denied independently of Firebase Auth state',()=>{
 assert.equal(accountProfileUsable({status:'deleted',disabled:false}),false);
 assert.equal(accountProfileUsable({status:'approved',disabled:true}),false);
 assert.equal(accountProfileUsable({status:'approved',disabled:false}),true);
 assert.equal(accountProfileUsable({status:'pending_review'}),true);
 assert.equal(accountProfileUsable(null),true);
});
test('restriction reasons preserve deleted and disabled profiles',()=>{
 assert.equal(accountProfileRestriction({status:'deleted',disabled:true}),'profile-deleted');
 assert.equal(accountProfileRestriction({status:'approved',disabled:true}),'profile-disabled');
 assert.equal(accountProfileRestriction({status:'approved',disabled:false}),null);
 assert.equal(accountProfileRestriction(null),null);
});
