import test from 'node:test';
import assert from 'node:assert/strict';
import {enrollmentCounts,planEnrollment,planCancellation} from '../lib/tenant-enrollment.ts';
const initial={capacity:1,registeredCount:0,waitlistCount:0,nextWaitlistSequence:0};
test('last seat, FIFO sequence and cancellation promotion',()=>{
 const first=planEnrollment(initial,undefined)!;assert.equal(first.status,'registered');
 const second=planEnrollment(first.counts,undefined)!;assert.equal(second.status,'waitlisted');assert.equal(second.sequence,1);
 const third=planEnrollment(second.counts,undefined)!;assert.equal(third.sequence,2);
 assert.deepEqual(planCancellation(third.counts,'registered',true),{capacity:1,registeredCount:1,waitlistCount:1,nextWaitlistSequence:2});
});
test('duplicate, invalid and inconsistent states are denied',()=>{
 assert.equal(planEnrollment(initial,'registered'),null);assert.equal(planEnrollment(initial,'waitlisted'),null);
 assert.equal(planCancellation(initial,'registered',false),null);
 assert.equal(enrollmentCounts({...initial,registeredCount:2}),null);
 assert.equal(enrollmentCounts({...initial,waitlistCount:1}),null);
 assert.equal(enrollmentCounts({...initial,capacity:'1'}),null);
});
test('cancellation releases a seat or removes a waiting entry',()=>{
 const counts={...initial,registeredCount:1,waitlistCount:1,nextWaitlistSequence:1};
 assert.equal(planCancellation(counts,'registered',false)?.registeredCount,0);
 assert.equal(planCancellation(counts,'waitlisted',false)?.waitlistCount,0);
});
test('repeated enrollment and cancellation preserve capacity and nonnegative counts',()=>{
 let counts={...initial,capacity:3};
 for(let i=0;i<100;i++){
  const plan=planEnrollment(counts,undefined)!;counts=plan.counts as typeof counts;
  assert.ok(counts.registeredCount<=3);assert.ok(enrollmentCounts(counts));
 }
 for(let i=0;i<97;i++){
  counts=planCancellation(counts,'registered',true)! as typeof counts;
  assert.ok(enrollmentCounts(counts));
 }
 assert.equal(counts.registeredCount,3);assert.equal(counts.waitlistCount,0);
});
