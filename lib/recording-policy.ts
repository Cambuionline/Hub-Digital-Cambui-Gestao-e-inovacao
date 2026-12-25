export const MAX_RECORDING_BYTES=1_000_000_000;
export const recordingMimeTypes=['video/webm','video/mp4'] as const;
export type RecordingMime=typeof recordingMimeTypes[number];
export const recordingMime=(v:unknown):v is RecordingMime=>v==='video/webm'||v==='video/mp4';
export const recordingId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
export const roomId=(v:unknown):v is string=>typeof v==='string'&&/^sala-[1-4]$/.test(v);
export function recordingObject(sessionId:string,id:string,mime:RecordingMime){
 if(!recordingId(sessionId)||!recordingId(id)||!recordingMime(mime))throw Error('Registro inválido');
 return 'hub-recordings/'+sessionId+'/'+id+(mime==='video/webm'?'.webm':'.mp4');
}
export function recordingSignatureValid(bytes:Uint8Array,mime:RecordingMime){
 return mime==='video/webm'
  ?bytes.length>=4&&bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3
  :bytes.length>=12&&String.fromCharCode(...bytes.slice(4,8))==='ftyp';
}
export function canViewRecording(input:{published:boolean;admin:boolean;visibility:unknown;registered:boolean;approved:boolean}){
 return input.approved&&input.published&&(input.admin||input.visibility==='hub'||input.registered);
}
