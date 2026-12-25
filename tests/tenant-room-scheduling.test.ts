import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHubLocalTime,scheduleWindow,overlaps,validRoomSlots} from '../lib/tenant-room-scheduling.ts';
test('local times use the São Paulo time zone',()=>{
 assert.equal(parseHubLocalTime('2027-01-10T09:00'),Date.parse('2027-01-10T12:00Z'));
 assert.equal(parseHubLocalTime('2018-12-10T09:00'),Date.parse('2018-12-10T11:00Z'));
 for(const v of ['2027-02-30T10:00','2027-01-10T25:00','2027-01-10T09:00Z',null])assert.equal(parseHubLocalTime(v),null);
});
test('schedules stay within activity day and maximum duration',()=>{
 const now=Date.parse('2027-01-01T00:00Z');
 assert.ok(scheduleWindow('2027-01-10T09:00','2027-01-10T10:00',now,'2027-01-10','2027-01-11'));
 assert.equal(scheduleWindow('2027-01-10T09:00','2027-01-10T18:00',now,'2027-01-10','2027-01-11'),null);
 assert.equal(scheduleWindow('2027-01-10T23:00','2027-01-11T01:00',now,'2027-01-10','2027-01-11'),null);
 assert.equal(scheduleWindow('2027-01-10T09:00','2027-01-10T10:00',now,'2027-01-11','2027-01-12'),null);
});
test('adjacent reservations do not overlap',()=>{
 assert.equal(overlaps({startMs:1,endMs:3},{startMs:3,endMs:4}),false);
 assert.equal(overlaps({startMs:1,endMs:3},{startMs:2,endMs:4}),true);
 assert.equal(validRoomSlots([{sessionId:'x',activityId:'y',startMs:2,endMs:1}]),false);
});
