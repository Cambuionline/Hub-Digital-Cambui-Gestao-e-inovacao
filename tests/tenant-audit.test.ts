import test from 'node:test';
import assert from 'node:assert/strict';
import {auditEntry} from '../lib/tenant-audit.ts';

const createdAt={toDate:()=>new Date('2026-01-01T12:00:00Z')};
test('audit projection exposes only supported fields',()=>{
 const entry=auditEntry('entry1',{action:'member.updated',createdAt,actorUid:'uid1',targetUid:'uid2',secret:'private',email:'private@example.com'});
 assert.deepEqual(entry,{id:'entry1',action:'member.updated',createdAt:'2026-01-01T12:00:00.000Z',actorUid:'uid1',targetUid:'uid2',resourceId:null});
});
test('unknown actions and invalid timestamps are omitted',()=>{
 assert.equal(auditEntry('entry1',{action:'unknown',createdAt}),null);
 assert.equal(auditEntry('entry1',{action:'member.updated',createdAt:'invalid'}),null);
 assert.equal(auditEntry('entry1',{action:'member.updated',createdAt:{toDate:()=>new Date(NaN)}}),null);
});
test('identifiers are restricted to safe values',()=>{
 const entry=auditEntry('entry1',{action:'activity.created',createdAt,actorUid:'a/b',targetUid:'x@example.com',resourceId:'ok_1'});
 assert.equal(entry?.actorUid,null);assert.equal(entry?.targetUid,null);assert.equal(entry?.resourceId,'ok_1');
});
