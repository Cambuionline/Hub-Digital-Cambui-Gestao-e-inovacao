import {createServer} from 'node:http';
import {once} from 'node:events';
/** Serve a local secure-context origin without navigating to the LiveKit API. */
export async function localPage(){
 const server=createServer((_req,res)=>{
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
  res.end('<!doctype html><html lang="pt-BR"><head><title>QA LiveKit</title></head><body></body></html>');
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const address=server.address();
 return {url:'http://127.0.0.1:'+address.port,close:()=>new Promise(resolve=>server.close(resolve))};
}
