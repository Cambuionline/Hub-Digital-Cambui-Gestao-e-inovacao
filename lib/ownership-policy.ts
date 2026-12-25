export const OWNERSHIP_WINDOW_MS=48*60*60*1000;
export function recentAuthentication(authTime:unknown,now:number){
 return typeof authTime==='number'&&Number.isSafeInteger(authTime)&&authTime>0&&authTime*1000<=now&&now-authTime*1000<=10*60*1000;
}
export function validTransferAcceptance(data:Record<string,unknown>,uid:string,ownerUid:string,now:number){
 return data.status==='pending'&&data.targetUid===uid&&data.sourceUid===ownerUid&&uid!==ownerUid&&
  typeof data.expiresAtMs==='number'&&Number.isSafeInteger(data.expiresAtMs)&&now<data.expiresAtMs;
}
