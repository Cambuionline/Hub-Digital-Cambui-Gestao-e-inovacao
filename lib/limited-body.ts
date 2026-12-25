export class BodyTooLarge extends Error{}
export async function limitedBody(req:Request,limit:number):Promise<ArrayBuffer>{
 const length=req.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))throw new BodyTooLarge();
 if(!req.body)return new ArrayBuffer(0);
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;
   if(size>limit){await reader.cancel();throw new BodyTooLarge();}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const result=new Uint8Array(size);let offset=0;
 for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}
 return result.buffer;
}
