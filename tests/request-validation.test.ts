import test from 'node:test';
import assert from 'node:assert/strict';
import {isAllowedAction,isDocumentId} from '../lib/request-validation.ts';
test('privileged actions require exact string values',()=>{
 assert.equal(isAllowedAction('block',['block','unblock']),true);
 for(const value of [['block'],{toString:()=> 'block'},null,1])assert.equal(isAllowedAction(value,['block','unblock']),false);
});
test('document identifiers cannot contain paths',()=>{
 assert.equal(isDocumentId('valid_user-123',10,128),true);
 for(const value of ['users/other','../other','a/b/c',null,''])assert.equal(isDocumentId(value),false);
});
