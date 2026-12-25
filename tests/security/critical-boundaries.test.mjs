import test from 'node:test';
import assert from 'node:assert/strict';
import {hasCurrentAdminClaim} from '../../lib/admin-claims.ts';
import {limitedBody,BodyTooLarge} from '../../lib/limited-body.ts';

test('removed administrator claims invalidate an otherwise privileged token',()=>{
 assert.equal(hasCurrentAdminClaim({admin:true},{admin:true}),true);
 assert.equal(hasCurrentAdminClaim({admin:true},{}),false);
 assert.equal(hasCurrentAdminClaim({}, {admin:true}),false);
 assert.equal(hasCurrentAdminClaim({admin:true},undefined),false);
});

test('body limits apply to declared and streamed sizes',async()=>{
 const request=(body,headers={})=>new Request('http://localhost',{method:'POST',body,headers,duplex:'half'});
 assert.equal((await limitedBody(request('1234'),4)).byteLength,4);
 await assert.rejects(limitedBody(request('12345',{'content-length':'1'}),4),BodyTooLarge);
 await assert.rejects(limitedBody(request('1',{'content-length':'100'}),4),BodyTooLarge);
});
