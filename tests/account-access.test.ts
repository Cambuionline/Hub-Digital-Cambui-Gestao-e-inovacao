import test from 'node:test';
import assert from 'node:assert/strict';
import {accountProfileUsable} from '../lib/account-access.ts';
test('deleted and blocked profiles stay denied independently of Firebase Auth state',()=>{
 assert.equal(accountProfileUsable({status:'deleted',disabled:false}),false);
 assert.equal(accountProfileUsable({status:'approved',disabled:true}),false);
 assert.equal(accountProfileUsable({status:'approved',disabled:false}),true);
 assert.equal(accountProfileUsable({status:'pending_review'}),true);
 assert.equal(accountProfileUsable(null),true);
});
