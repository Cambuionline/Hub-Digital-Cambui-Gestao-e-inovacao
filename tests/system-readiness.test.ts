import test from 'node:test';
import assert from 'node:assert/strict';
import {configurationReadiness} from '../lib/system-readiness.ts';
test('readiness reports booleans only and requires every variable',()=>{
 const result=configurationReadiness({FIREBASE_ADMIN_PROJECT_ID:'secret-project',FIREBASE_ADMIN_CLIENT_EMAIL:'secret-email',FIREBASE_ADMIN_PRIVATE_KEY:'secret-key',HUB_TENANT_VIDEO_ENABLED:'false'});
 assert.equal(result.firebaseAdmin,true);assert.equal(result.email,false);assert.equal(result.tenantVideoEnabled,false);
 assert.ok(Object.values(result).every(v=>typeof v==='boolean'));assert.ok(!JSON.stringify(result).includes('secret-'));
});
