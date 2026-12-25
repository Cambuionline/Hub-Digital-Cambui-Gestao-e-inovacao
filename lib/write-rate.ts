import 'server-only';
import type {Firestore,Transaction} from 'firebase-admin/firestore';
// Call before other transaction writes. The counter and the protected write commit together.
export async function consumeWriteRate(tx:Transaction,db:Firestore,uid:string,scope:string,limit:number,windowMs:number){
 const ref=db.collection('writeRateLimits').doc(scope+'_'+uid),snapshot=await tx.get(ref);
 const now=Date.now(),previous=Number(snapshot.get('start')??0);
 const active=now>=previous&&now-previous<windowMs;
 const count=active?Number(snapshot.get('count')??0):0;
 if(count>=limit)throw Error('RATE_LIMIT');
 tx.set(ref,{start:active?previous:now,count:count+1});
}
