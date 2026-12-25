import test from 'node:test';
import assert from 'node:assert/strict';
import {isInvalidIdentity} from '../lib/auth-errors.ts';
test('expired, revoked and disabled identities are denied',()=>{
 for(const code of ['auth/id-token-expired','auth/id-token-revoked','auth/invalid-id-token','auth/user-disabled','auth/user-not-found'])assert.equal(isInvalidIdentity({code}),true);
});
test('service failures remain distinguishable',()=>{
 for(const error of [null,Error('network'),{code:'auth/internal-error'},{code:'app/invalid-credential'}])assert.equal(isInvalidIdentity(error),false);
});
