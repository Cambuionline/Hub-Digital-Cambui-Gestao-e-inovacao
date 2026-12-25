import test from 'node:test';
import assert from 'node:assert/strict';
import {HUB_ROOMS,hubRoomId,hubRoomName,liveRoomName,roomAnnouncement} from '../lib/hub-rooms.ts';
test('the four HUB rooms have stable names and distinct LiveKit namespaces',()=>{
 assert.equal(HUB_ROOMS.length,4);
 assert.equal(new Set(HUB_ROOMS.map(r=>r.id)).size,4);
 assert.equal(hubRoomName('sala-1'),'SALA 1 - AUDITÓRIO PRINCIPAL');
 assert.equal(hubRoomName('sala-2'),'SALA 2 - CAMBUÍ');
 assert.equal(hubRoomName('sala-3'),'SALA 3 - REUNIÃO');
 assert.equal(hubRoomName('sala-4'),'SALA 4 - CURSOS');
 assert.equal(new Set(HUB_ROOMS.map(r=>liveRoomName(r.id,'sessionA'))).size,4);
 assert.notEqual(liveRoomName('sala-1','sessionA'),liveRoomName('sala-1','sessionB'));
 assert.equal(hubRoomId('sala-5'),false);
 assert.throws(()=>liveRoomName('sala-5','sessionA'));
 assert.throws(()=>liveRoomName('sala-1','../other'));
});
test('reservation announcement links to the correct session and business date',()=>{
 const a=roomAnnouncement('sala-4','sessionA','Curso de teste','course','2026-12-25T01:00:00.000Z','2026-12-25T02:00:00.000Z',20);
 assert.equal(a.href,'/salas/sala-4/sessionA');
 assert.equal(a.startDate,'2026-12-24');
 assert.equal(a.status,'published');
 assert.equal(a.capacity,20);
 assert.match(a.description,/CURSOS/);
});
