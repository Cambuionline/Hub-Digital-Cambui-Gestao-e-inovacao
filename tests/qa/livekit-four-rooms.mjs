// Local synthetic media only. Never targets a deployed LiveKit project.
import {chromium} from '@playwright/test';
import {AccessToken,RoomServiceClient} from 'livekit-server-sdk';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {localPage} from './local-page.mjs';
const endpoint='ws://127.0.0.1:17880',key='synthetic-qa-key',secret='synthetic-qa-secret-at-least-32-characters';
const names=[1,2,3,4].map(n=>'hub-sala-'+n+'-qa-'+randomUUID());
const service=new RoomServiceClient('http://127.0.0.1:17880',key,secret,{requestTimeout:15,failover:false});
async function token(room,identity,publish){
 const t=new AccessToken(key,secret,{identity,ttl:180});
 t.addGrant({roomJoin:true,room,canPublish:publish,canSubscribe:true,canPublishData:false});
 return t.toJwt();
}
const watchdog=setTimeout(()=>{console.error('Tempo limite na homologação de quatro salas');process.exit(1);},180000);
watchdog.unref();
let server,browser,origin;const pages=[];
try{
 console.log('Consultando API local');
 await service.listRooms(names);
 console.log('API local autenticada');
 server=await chromium.launchServer({headless:true,executablePath:process.env.HUB_QA_BROWSER||undefined,args:[
  '--no-proxy-server','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling',
  '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'
 ]});
 console.log('Navegador iniciado');
 browser=await chromium.connect(server.wsEndpoint());
 const context=await browser.newContext();
 origin=await localPage();
 console.log('Contexto criado');
 const sdk=fileURLToPath(new URL('../../node_modules/livekit-client/dist/livekit-client.umd.js',import.meta.url));
 await Promise.all(names.map(async(name,i)=>{
  const page=await context.newPage();pages.push(page);
  await page.goto(origin.url,{waitUntil:'commit',timeout:30000});
  await page.addScriptTag({path:sdk});
  console.log('Página pronta',i+1);
  const [publisher,viewer]=await Promise.all([token(name,'presenter-'+i,true),token(name,'viewer-'+i,false)]);
  await page.evaluate(async({endpoint,publisher,viewer,i})=>{
   const {Room,RoomEvent,Track}=globalThis.LivekitClient;
   const receive=new Room({adaptiveStream:false}),send=new Room();
   globalThis.qa={receive,send,tracks:[],i};
   receive.on(RoomEvent.TrackSubscribed,track=>{
    globalThis.qa.tracks.push(track);
    if(track.kind===Track.Kind.Video){const v=track.attach();v.muted=true;document.body.appendChild(v);void v.play().catch(()=>{});}
   });
   const bounded=p=>Promise.race([p,new Promise((_,reject)=>setTimeout(()=>reject(Error('Conexão LiveKit excedeu o prazo')),30000))]);
   await bounded(receive.connect(endpoint,viewer,{rtcConfig:{iceServers:[]}}));
   await bounded(send.connect(endpoint,publisher,{rtcConfig:{iceServers:[]}}));
   const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;document.body.appendChild(canvas);
   const ctx=canvas.getContext('2d');let n=0;
   const draw=()=>{ctx.fillStyle=['#a02020','#207020','#2030a0','#807020'][i];ctx.fillRect(0,0,320,180);ctx.fillStyle='white';ctx.fillRect(n++%280,50,35,70);};
   draw();globalThis.qa.timer=setInterval(draw,100);
   const video=canvas.captureStream(10).getVideoTracks()[0];
   await send.localParticipant.publishTrack(video,{source:Track.Source.Camera});
   const audio=new AudioContext();await audio.resume();const oscillator=audio.createOscillator(),dest=audio.createMediaStreamDestination();
   oscillator.frequency.value=300+i*100;oscillator.connect(dest);oscillator.start();
   globalThis.qa.audio=audio;globalThis.qa.oscillator=oscillator;
   await send.localParticipant.publishTrack(dest.stream.getAudioTracks()[0],{source:Track.Source.Microphone});
  },{endpoint,publisher,viewer,i});
  console.log('Sala conectada',i+1);
 }));
 let results=[];
 for(let attempt=0;attempt<40;attempt++){
  results=await Promise.all(pages.map(page=>page.evaluate(async()=>{
   const q=globalThis.qa;let frames=0,packets=0;
   for(const t of q.tracks){const stats=await t.getRTCStatsReport();stats?.forEach(s=>{if(s.type==='inbound-rtp'){frames+=s.framesDecoded??0;if(s.kind==='audio')packets+=s.packetsReceived??0;}});}
   return {room:q.i+1,frames,packets,participants:[...q.receive.remoteParticipants.keys()],expected:'presenter-'+q.i};
  })));
  if(results.every(r=>r.frames>=3&&r.packets>=3))break;
  await new Promise(r=>setTimeout(r,1000));
 }
 for(const r of results){
  assert.ok(r.frames>=3&&r.packets>=3,JSON.stringify(results));
  assert.equal(r.participants.length,1);
  assert.equal(r.participants[0],r.expected);
 }
 console.log('PASS: quatro salas simultâneas com áudio e vídeo sintéticos isolados',JSON.stringify(results));
}finally{
 await Promise.race([Promise.allSettled(pages.map(page=>page.evaluate(async()=>{const q=globalThis.qa;if(!q)return;clearInterval(q.timer);q.oscillator?.stop();await q.audio?.close();await Promise.all([q.send.disconnect(),q.receive.disconnect()]);}))),new Promise(r=>setTimeout(r,5000))]);
 if(browser)await Promise.race([browser.close().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]);
 if(server)await Promise.race([server.kill().catch(()=>{}),new Promise(r=>setTimeout(()=>{server.process().kill();r();},3000))]);
 if(origin)await origin.close();
 await Promise.allSettled(names.map(name=>service.deleteRoom(name)));
}
