import test from 'node:test';
import assert from 'node:assert/strict';
import {canViewRecording,recordingId,recordingMime,recordingObject,recordingSignatureValid,roomId} from '../lib/recording-policy.ts';
test('recording paths and formats are constrained',()=>{
 assert.equal(recordingId('../other'),false);assert.equal(roomId('sala-5'),false);
 assert.equal(recordingMime('text/html'),false);
 assert.throws(()=>recordingObject('../other','id','video/webm'));
 assert.equal(recordingObject('session','id','video/mp4'),'hub-recordings/session/id.mp4');
});
test('recordings require video signatures and approved authorized viewers',()=>{
 assert.equal(recordingSignatureValid(new Uint8Array([0x1a,0x45,0xdf,0xa3]),'video/webm'),true);
 assert.equal(recordingSignatureValid(new Uint8Array([1,2,3,4]),'video/webm'),false);
 const base={published:true,admin:false,visibility:'enrolled',registered:false,approved:true};
 assert.equal(canViewRecording(base),false);
 assert.equal(canViewRecording({...base,registered:true}),true);
 assert.equal(canViewRecording({...base,visibility:'hub'}),true);
 assert.equal(canViewRecording({...base,admin:true,published:false}),false);
 assert.equal(canViewRecording({...base,admin:true,approved:false}),false);
});
