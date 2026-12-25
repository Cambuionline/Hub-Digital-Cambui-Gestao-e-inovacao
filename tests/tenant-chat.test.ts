import test from 'node:test';
import assert from 'node:assert/strict';
import {chatAllowed,validateChatMessage} from '../lib/tenant-chat.ts';
const base={activeMember:true,manage:false,registered:true,activityStatus:'published',endDate:'2027-01-11',today:'2027-01-10',write:true};
test('message validation bounds text and rejects control characters',()=>{
 assert.equal(validateChatMessage(' Olá '),'Olá');
 for(const v of ['',null,'x'.repeat(2001),'a\u0000b'])assert.equal(validateChatMessage(v),null);
});
test('chat requires active membership and a registration or management permission',()=>{
 assert.equal(chatAllowed(base),true);assert.equal(chatAllowed({...base,activeMember:false}),false);
 assert.equal(chatAllowed({...base,registered:false}),false);assert.equal(chatAllowed({...base,registered:false,manage:true}),true);
});
test('closed activities allow historical reading but deny writing',()=>{
 assert.equal(chatAllowed({...base,endDate:'2027-01-09'}),false);
 assert.equal(chatAllowed({...base,activityStatus:'cancelled',write:false}),true);
 assert.equal(chatAllowed({...base,activityStatus:'draft',write:false}),false);
});
