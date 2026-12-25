// Local-only transport check. Requires the synthetic server in livekit.local.yaml.
import {chromium} from '@playwright/test';
import {AccessToken,RoomServiceClient} from 'livekit-server-sdk';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {localPage} from './local-page.mjs';
const watchdog=setTimeout(()=>{console.error('Tempo limite no teste LiveKit');process.exit(1);},120000);
watchdog.unref();
const endpoint='ws://127.0.0.1:17880',key='synthetic-qa-key',secret='synthetic-qa-secret-at-least-32-characters';
const issued=process.env.HUB_QA_USE_ISSUED_TOKENS==='true';
const room=issued?process.env.HUB_QA_ROOM:'qa-transport-'+Date.now();
if(!room||issued&&(!process.env.HUB_QA_PRESENTER_TOKEN||!process.env.HUB_QA_VIEWER_TOKEN))throw Error('Tokens sintéticos ausentes');
async function token(identity,publish){
 if(issued)return publish?process.env.HUB_QA_PRESENTER_TOKEN:process.env.HUB_QA_VIEWER_TOKEN;
 const t=new AccessToken(key,secret,{identity,ttl:120});
 t.addGrant({roomJoin:true,room,canPublish:publish,canSubscribe:true,canPublishData:false});
 return t.toJwt();
}
for(let attempt=0;;attempt++){
 try{await new RoomServiceClient('http://127.0.0.1:17880',key,secret,{requestTimeout:20,failover:false}).listRooms([room]);break;}
 catch(error){if(attempt>=2)throw error;await new Promise(r=>setTimeout(r,1000));}
}
console.log('API LiveKit autenticada');
const browserServer=await chromium.launchServer({headless:true,executablePath:process.env.HUB_QA_BROWSER||undefined,
 args:['--no-proxy-server','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const browser=await chromium.connect(browserServer.wsEndpoint());
const origin=await localPage();
try{
 const viewer=await browser.newPage(),presenter=await browser.newPage();
 const sdk=fileURLToPath(new URL('../../node_modules/livekit-client/dist/livekit-client.umd.js',import.meta.url));
 for(const page of [viewer,presenter]){
  await page.goto(origin.url,{waitUntil:'commit',timeout:30000});
  await page.addScriptTag({path:sdk});
 }
 await viewer.evaluate(async({endpoint,token})=>{
  const {Room,RoomEvent,Track}=globalThis.LivekitClient;
  const room=new Room({adaptiveStream:false});globalThis.qaRoom=room;globalThis.qaFrames=0;globalThis.qaSubscribed=0;
  room.on(RoomEvent.TrackSubscribed,track=>{
   if(track.kind!==Track.Kind.Video)return;globalThis.qaSubscribed++;globalThis.qaTrack=track;
   const video=track.attach();video.muted=true;document.body.appendChild(video);
   const frame=()=>{globalThis.qaFrames++;video.requestVideoFrameCallback(frame);};
   video.requestVideoFrameCallback(frame);void video.play().catch(()=>{});
  });
  await room.connect(endpoint,token,{autoSubscribe:true,rtcConfig:{iceServers:[]}});
 },{endpoint,token:await token('viewer',false)});
 console.log('Viewer conectado');
 await presenter.evaluate(async({endpoint,token})=>{
  const {Room,Track}=globalThis.LivekitClient;const room=new Room();globalThis.qaRoom=room;
  await room.connect(endpoint,token,{rtcConfig:{iceServers:[]}});
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=180;document.body.appendChild(canvas);
  const ctx=canvas.getContext('2d');let n=0;
  const track=canvas.captureStream(0).getVideoTracks()[0];
  const draw=()=>{ctx.fillStyle='#24568a';ctx.fillRect(0,0,320,180);ctx.fillStyle='#ffffff';ctx.fillRect(n++%280,40,40,80);track.requestFrame();};
  draw();globalThis.qaTimer=setInterval(draw,100);
  await room.localParticipant.publishTrack(track,{source:Track.Source.Camera});
 },{endpoint,token:await token('presenter',true)});
 console.log('Apresentador conectado e vídeo publicado');
 await viewer.bringToFront();
 async function decoded(){
  return viewer.evaluate(async()=>{
   const stats=await globalThis.qaTrack?.getRTCStatsReport();
   let frames=0;stats?.forEach(s=>{if(s.type==='inbound-rtp'&&s.kind==='video')frames+=s.framesDecoded??0;});
   return frames;
  });
 }
 let frames=0;
 for(let i=0;i<30&&frames<3;i++){await new Promise(r=>setTimeout(r,1000));frames=await decoded();}
 if(frames<3)console.log('Diagnóstico',await viewer.evaluate(()=>({subscribed:globalThis.qaSubscribed,frames:globalThis.qaFrames,state:globalThis.qaRoom.state})));
 assert.ok(frames>=3);console.log('PASS: quadros de vídeo recebidos',frames);
 await Promise.race([Promise.all([viewer.evaluate(()=>globalThis.qaRoom.disconnect()),presenter.evaluate(()=>{clearInterval(globalThis.qaTimer);return globalThis.qaRoom.disconnect();})]),new Promise(r=>setTimeout(r,3000))]);
}finally{
 await Promise.race([browser.close().catch(()=>{}),new Promise(r=>setTimeout(r,2000))]);
 await Promise.race([browserServer.kill().catch(()=>{}),new Promise(r=>setTimeout(()=>{browserServer.process().kill();r();},3000))]);
 await origin.close();
}
