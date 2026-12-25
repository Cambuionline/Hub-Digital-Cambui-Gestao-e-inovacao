/** Accept only browser-normalized same-origin paths. */
export function safeInternalPath(value:unknown):string|null{
 if(typeof value!=='string'||value.length>400||!value.startsWith('/')||value.startsWith('//')||
  /[\u0000-\u0020\u007f\\]/.test(value)||/%(?:0[0-9a-f]|1[0-9a-f]|20|25|2f|5c|7f)/i.test(value))return null;
 try{
  const url=new URL(value,'https://hub.invalid');
  return url.origin==='https://hub.invalid'?value:null;
 }catch{return null;}
}
