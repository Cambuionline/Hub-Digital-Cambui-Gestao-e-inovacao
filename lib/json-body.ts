import {limitedBody} from '@/lib/limited-body';
export async function jsonObject(req:Request,limit:number):Promise<Record<string,unknown>>{
 const raw=new TextDecoder().decode(await limitedBody(req,limit));
 const data:unknown=JSON.parse(raw);
 if(!data||typeof data!=='object'||Array.isArray(data))throw new SyntaxError('Objeto JSON inválido');
 return data as Record<string,unknown>;
}
