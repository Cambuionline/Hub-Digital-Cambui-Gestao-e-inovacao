import test from 'node:test';
import assert from 'node:assert/strict';
import {createHarness} from '../support/route-harness.mjs';

const actor=uid=>({uid,email:uid+'@example.invalid',authTime:Math.floor(Date.now()/1000)});
const day=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
function seed(h){
 for(const [tenant,owner] of [['tenantA','ownerA'],['tenantB','ownerB'],['tenantC','ownerC']]){
  h.db.seed('tenants/'+tenant,{organizationId:tenant,status:'active',ownerUid:owner,name:tenant});
  h.db.seed('organizations/'+tenant,{status:'approved',ownerUid:owner,name:tenant});
  h.db.seed('tenants/'+tenant+'/members/'+owner,{uid:owner,tenantId:tenant,role:'owner',status:'active'});
  h.db.seed('users/'+owner,{status:'approved'});
 }
}
function member(h,uid,tenant='tenantA',status='active'){
 h.db.seed(`tenants/${tenant}/members/${uid}`,{uid,tenantId:tenant,role:'member',status});h.db.seed('users/'+uid,{status:'approved'});
}
function activity(h,id='activityA'){
 h.db.seed('tenants/tenantA/activities/'+id,{tenantId:'tenantA',kind:'event',status:'published',startDate:day,endDate:day,capacity:1,registeredCount:0,waitlistCount:0,nextWaitlistSequence:0});
}

test('pending global profile cannot use an active tenant membership',async()=>{
 const h=createHarness();seed(h);activity(h);
 h.db.seed('users/ownerA',{status:'pending_review'});
 const result=await h.route('tenant-enrollments').POST(h.request(actor('ownerA'),{tenantId:'tenantA',activityId:'activityA'}));
 assert.equal(result.status,401);
 assert.equal(h.db.data.has('tenants/tenantA/activities/activityA/tenantActivityEnrollments/ownerA'),false);
});

test('editing an organization holds its tenant and blocks business operations pending review',async()=>{
 const h=createHarness(),id='tenantA123456';
 h.db.seed('tenants/'+id,{organizationId:id,status:'active',ownerUid:'ownerA'});
 h.db.seed('organizations/'+id,{status:'approved',ownerUid:'ownerA'});
 h.db.seed('users/ownerA',{status:'approved'});
 const edit=await h.route('organizations').PATCH(h.request(actor('ownerA'),{id,name:'Nova empresa',type:'empresa'}));
 assert.equal(edit.status,200);
 assert.equal(h.db.data.get('organizations/'+id).status,'pending_review');
 assert.equal(h.db.data.get('tenants/'+id).status,'pending_review');
 const attempt=await h.route('tenant-enrollments').POST(h.request(actor('ownerA'),{tenantId:id,activityId:'activityA'}));
 assert.equal(attempt.status,403);
});
test('synthetic enrollment contention, revocation and promotion remain tenant scoped',async()=>{
 const h=createHarness();seed(h);activity(h);for(const u of ['u1','u2','u3'])member(h,u);
 const route=h.route('tenant-enrollments');
 const responses=await Promise.all(['u1','u2','u3'].map(u=>route.POST(h.request(actor(u),{tenantId:'tenantA',activityId:'activityA'}))));
 assert.deepEqual(responses.map(r=>r.body.status),['registered','waitlisted','waitlisted']);
 assert.equal((await route.POST(h.request(actor('ownerB'),{tenantId:'tenantA',activityId:'activityA'}))).status,403);
 h.db.seed('tenants/tenantA/members/u2',{uid:'u2',tenantId:'tenantA',role:'member',status:'revoked'});
 assert.equal((await route.DELETE(h.request(actor('u1'),{tenantId:'tenantA',activityId:'activityA'}))).status,200);
 const base='tenants/tenantA/activities/activityA/tenantActivityEnrollments/';
 assert.equal(h.db.data.get(base+'u2').status,'cancelled');assert.equal(h.db.data.get(base+'u3').status,'registered');
 assert.equal(h.db.data.get('tenants/tenantA/activities/activityA').registeredCount,1);
 assert.equal(h.db.data.get('tenants/tenantA/activities/activityA').waitlistCount,0);
});

test('waitlist skips blocked or deleted accounts even when membership remains active',async()=>{
 const h=createHarness();seed(h);activity(h);for(const u of ['u1','u2','u3','u4'])member(h,u);
 const route=h.route('tenant-enrollments');
 for(const u of ['u1','u2','u3','u4'])assert.equal((await route.POST(h.request(actor(u),{tenantId:'tenantA',activityId:'activityA'}))).status,201);
 h.db.seed('users/u2',{status:'approved',disabled:true});h.db.seed('users/u3',{status:'deleted'});
 assert.equal((await route.DELETE(h.request(actor('u1'),{tenantId:'tenantA',activityId:'activityA'}))).status,200);
 const base='tenants/tenantA/activities/activityA/tenantActivityEnrollments/';
 assert.equal(h.db.data.get(base+'u2').status,'cancelled');assert.equal(h.db.data.get(base+'u3').status,'cancelled');
 assert.equal(h.db.data.get(base+'u4').status,'registered');
});
test('synthetic connection consent and revocation gate messages',async()=>{
 const h=createHarness();seed(h);const connections=h.route('tenant-connections'),messages=h.route('tenant-connection-messages');
 const created=await connections.POST(h.request(actor('ownerA'),{tenantId:'tenantA',targetTenantId:'tenantB'}));assert.equal(created.status,201);
 const id=created.body.id;
 assert.equal((await connections.POST(h.request(actor('ownerB'),{tenantId:'tenantB',targetTenantId:'tenantA'}))).status,409);
 assert.equal((await connections.PATCH(h.request(actor('ownerA'),{tenantId:'tenantA',id,decision:'accepted'}))).status,409);
 assert.equal((await connections.PATCH(h.request(actor('ownerB'),{tenantId:'tenantB',id,decision:'accepted'}))).status,200);
 assert.equal((await messages.POST(h.request(actor('ownerC'),{tenantId:'tenantC',id,text:'Teste'}))).status,403);
 assert.equal((await messages.POST(h.request(actor('ownerA'),{tenantId:'tenantA',id,text:'Teste'}))).status,201);
 const read=await messages.GET(h.request(actor('ownerB'),null,`tenantId=tenantB&id=${id}`));
 assert.equal(read.status,200);assert.equal(read.body.items[0].text,'Teste');assert.equal('uid' in read.body.items[0],false);
 assert.equal((await connections.PATCH(h.request(actor('ownerB'),{tenantId:'tenantB',id,decision:'revoked'}))).status,200);
 assert.equal((await messages.GET(h.request(actor('ownerA'),null,`tenantId=tenantA&id=${id}`))).status,403);
});
test('synthetic ownership acceptance is single-use and recent-auth protected',async()=>{
 const h=createHarness();seed(h);member(h,'recipient');const route=h.route('tenant-ownership');
 assert.equal((await route.POST(h.request({...actor('ownerA'),authTime:1},{tenantId:'tenantA',targetUid:'recipient'}))).status,401);
 assert.equal((await route.POST(h.request(actor('ownerA'),{tenantId:'tenantA',targetUid:'recipient'}))).status,200);
 assert.equal((await route.PATCH(h.request(actor('ownerB'),{tenantId:'tenantA',action:'accept'}))).status,403);
 const accepted=await Promise.all([1,2].map(()=>route.PATCH(h.request(actor('recipient'),{tenantId:'tenantA',action:'accept'}))));
 assert.deepEqual(accepted.map(r=>r.status),[200,409]);
 assert.equal(h.db.data.get('tenants/tenantA').ownerUid,'recipient');assert.equal(h.db.data.get('organizations/tenantA').ownerUid,'recipient');
 assert.equal(h.db.data.get('organizations/tenantA').ownerEmail,'recipient@example.invalid');
 assert.equal(h.db.data.get('tenants/tenantA/members/ownerA').role,'manager');assert.equal(h.db.data.get('tenants/tenantA/members/recipient').role,'owner');
});
test('synthetic room reservations reject overlap and allow adjacent slots',async()=>{
 const h=createHarness();seed(h);activity(h);activity(h,'activityB');const route=h.route('tenant-sessions');
 const reserve=(activityId,start,end)=>route.POST(h.request(actor('ownerA'),{tenantId:'tenantA',activityId,room:'sala-1',start:day+'T09:00',end:day+'T10:00',...{start:day+start,end:day+end}}));
 const results=await Promise.all([reserve('activityA','T09:00','T10:00'),reserve('activityB','T09:30','T10:30')]);
 assert.deepEqual(results.map(r=>r.status),[201,409]);assert.equal((await reserve('activityB','T10:00','T11:00')).status,201);
 assert.equal((await route.DELETE(h.request(actor('ownerB'),{tenantId:'tenantA',activityId:'activityA',sessionId:results[0].body.id}))).status,403);
 assert.equal((await route.DELETE(h.request(actor('ownerA'),{tenantId:'tenantA',activityId:'activityA',sessionId:results[0].body.id}))).status,200);
});
test('activity cancellation preserves scheduled rooms until explicitly cancelled',async()=>{
 const h=createHarness();seed(h);activity(h);const sessions=h.route('tenant-sessions'),activities=h.route('tenant-activities');
 const reservation=await sessions.POST(h.request(actor('ownerA'),{tenantId:'tenantA',activityId:'activityA',room:'sala-2',start:day+'T09:00',end:day+'T10:00'}));
 assert.equal(reservation.status,201);
 const cancel=()=>activities.PATCH(h.request(actor('ownerA'),{tenantId:'tenantA',id:'activityA',action:'cancel'}));
 assert.equal((await cancel()).status,409);assert.equal(h.db.data.get('tenants/tenantA/activities/activityA').status,'published');
 assert.equal((await sessions.DELETE(h.request(actor('ownerA'),{tenantId:'tenantA',activityId:'activityA',sessionId:reservation.body.id}))).status,200);
 assert.equal((await cancel()).status,200);assert.equal(h.db.data.get('tenants/tenantA/activities/activityA').status,'cancelled');
});
test('activity chat rejects unregistered and revoked members and limits repeat sends',async()=>{
 const h=createHarness();seed(h);activity(h);member(h,'u1');member(h,'u2');
 const enroll=h.route('tenant-enrollments'),chat=h.route('tenant-chat');
 assert.equal((await enroll.POST(h.request(actor('u1'),{tenantId:'tenantA',activityId:'activityA'}))).status,201);
 const send=uid=>chat.POST(h.request(actor(uid),{tenantId:'tenantA',activityId:'activityA',text:'Olá'}));
 assert.equal((await send('u2')).status,403);assert.equal((await send('u1')).status,201);assert.equal((await send('u1')).status,429);
 member(h,'u1','tenantA','suspended');
 assert.equal((await chat.GET(h.request(actor('u1'),null,'tenantId=tenantA&activityId=activityA'))).status,403);
});
