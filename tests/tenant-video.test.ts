import test from 'node:test';
import assert from 'node:assert/strict';
import {tenantVideoRole,videoTokenSeconds} from '../lib/tenant-video.ts';
const base={activeMember:true,manage:false,registered:true,activityStatus:'published',sessionStatus:'scheduled',startMs:1000000,endMs:2000000,now:1000000};
test('video roles require active scoped access and an open session',()=>{
 assert.equal(tenantVideoRole(base),'viewer');assert.equal(tenantVideoRole({...base,manage:true}),'presenter');
 for(const patch of [{activeMember:false},{registered:false},{sessionStatus:'cancelled'},{activityStatus:'cancelled'},{now:2000000},{now:99999}])assert.equal(tenantVideoRole({...base,...patch}),null);
});
test('tokens expire within five minutes and never exceed the session end',()=>{
 assert.equal(videoTokenSeconds(2000000,1000000),300);assert.equal(videoTokenSeconds(1010000,1000000),10);assert.equal(videoTokenSeconds(999000,1000000),0);
});
