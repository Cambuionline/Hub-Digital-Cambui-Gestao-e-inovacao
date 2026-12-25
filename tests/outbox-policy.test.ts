import test from 'node:test';
import assert from 'node:assert/strict';
import {canRetryOutbox,providerFailureStatus} from '../lib/outbox-policy.ts';
test('only confirmed failures below the attempt limit can be requeued',()=>{
 assert.equal(canRetryOutbox('failed',1),true);assert.equal(canRetryOutbox('failed',2),true);
 for(const [s,n] of [['failed',3],['failed',0],['unknown',1],['sending',1],['sent',1],['failed','1']])assert.equal(canRetryOutbox(s,n),false);
});
test('ambiguous provider responses cannot be retried automatically',()=>{
 assert.equal(providerFailureStatus(429),'failed');assert.equal(providerFailureStatus(400),'failed');
 for(const code of [408,409,500,503])assert.equal(providerFailureStatus(code),'unknown');
});
