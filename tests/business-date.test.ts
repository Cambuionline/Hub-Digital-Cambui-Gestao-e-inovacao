import test from 'node:test';
import assert from 'node:assert/strict';
import {businessDate} from '../lib/business-date.ts';
test('São Paulo date changes at local midnight',()=>{
 assert.equal(businessDate(new Date('2026-12-24T02:59:59Z')),'2026-12-23');
 assert.equal(businessDate(new Date('2026-12-24T03:00:00Z')),'2026-12-24');
});
test('historical daylight saving time is respected',()=>{
 assert.equal(businessDate(new Date('2018-12-24T02:00:00Z')),'2018-12-24');
});
