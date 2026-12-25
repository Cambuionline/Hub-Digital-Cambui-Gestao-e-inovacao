import {NextRequest,NextResponse} from 'next/server';
import {FieldValue,FieldPath} from 'firebase-admin/firestore';
import {adminDb} from '@/lib/firestore-admin';
import {activeAdministrator,networkIdentity,pairId,sharedCard,validMemberId} from '@/lib/member-network';
import {requireMember} from '@/lib/member-guard';
import {readSiteSettings} from '@/lib/site-settings-store';
import {BodyTooLarge,limitedBody} from '@/lib/limited-body';

export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const stamp=()=>FieldValue.serverTimestamp();

export async function GET(req:NextRequest){
 try{
  const db=adminDb(),params=req.nextUrl.searchParams;
  if(params.get('settings')==='1'){
   const self=await requireMember(req);if(!self)return reply({error:'Acesso restrito.'},401);
   const doc=await db.collection('users').doc(self.uid).get();
   return reply({settings:{bio:doc.get('memberBio')??'',contact:doc.get('memberContact')??'',shareEmail:doc.get('shareMemberEmail')===true}});
  }
  const self=await networkIdentity(req);if(!self)return reply({error:'Acesso reservado a perfis aprovados.'},403);
  if(params.get('inbox')==='1'){
   const cursor=params.get('cursor');if(cursor&&!/^[a-f0-9]{64}$/.test(cursor))return reply({error:'Cursor inválido.'},400);
   let q=db.collection('memberThreads').doc(self.uid).collection('threads').orderBy(FieldPath.documentId()).limit(51);
   if(cursor)q=q.startAfter(cursor);
   const snap=await q.get(),rows=snap.docs.slice(0,50);
   return reply({threads:rows.map(d=>({uid:d.get('otherUid'),name:d.get('otherName'),status:d.get('status'),incoming:d.get('recipientUid')===self.uid})),nextCursor:snap.size>50?rows[rows.length-1].id:null});
  }
  const uid=params.get('uid');if(!validMemberId(uid)||uid===self.uid)return reply({error:'Membro inválido.'},400);
  const id=pairId(self.uid,uid),ref=db.collection('memberConnections').doc(id);
  const [connection,target]=await Promise.all([ref.get(),db.collection('users').doc(uid).get()]);
  const c=connection.data(),accepted=c?.status==='accepted',participant=!!c&&[c.requesterUid,c.recipientUid].includes(self.uid);
  const adminPeer=accepted&&participant&&await activeAdministrator(uid);
  if(!adminPeer&&(!target.exists||target.get('status')!=='approved'||target.get('disabled')===true))
   return reply({error:'Membro indisponível.'},404);
  const direct=self.admin&&target.exists&&target.get('status')==='approved'&&target.get('disabled')!==true;
  if(params.get('messages')==='1'){
   if(!(await readSiteSettings()).features.messaging)return reply({error:'Mensagens temporariamente indisponíveis.'},503);
   if(!accepted||!participant)return reply({error:'Conexão ainda não aceita.'},403);
   const msgs=await ref.collection('messages').orderBy('createdAt','desc').limit(100).get();
   return reply({messages:msgs.docs.reverse().map(d=>({id:d.id,text:d.get('text'),mine:d.get('senderUid')===self.uid,createdAt:d.get('createdAt')?.toDate?.()?.toISOString?.()??null}))});
  }
  return reply({hasConversation:accepted&&participant,card:(accepted&&participant)||direct?sharedCard(target.data()??{},c?.requesterUid===uid?c?.requesterName:c?.recipientName):null,
   name:String(target.get('displayName')||(c?.requesterUid===uid?c?.requesterName:c?.recipientName)||'Participante'),
   status:direct?'direct':accepted?'accepted':c?.status==='pending'?(c.recipientUid===self.uid?'incoming':'pending'):c?.status==='rejected'?'rejected':'none'});
 }catch{return reply({error:'Não foi possível consultar a rede de membros.'},503);}
}

export async function PATCH(req:NextRequest){
 try{
  const self=await requireMember(req);if(!self)return reply({error:'Acesso restrito.'},401);
  let raw:string;try{raw=new TextDecoder().decode(await limitedBody(req,2000));}catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem o limite.'},413);throw e;}
  let p;try{p=JSON.parse(raw);}catch{return reply({error:'JSON inválido.'},400);}
  if(!p||typeof p.bio!=='string'||p.bio.length>500||typeof p.contact!=='string'||p.contact.length>200||typeof p.shareEmail!=='boolean')
   return reply({error:'Dados inválidos.'},400);
  const ref=adminDb().collection('users').doc(self.uid),doc=await ref.get();
  if(!doc.exists)return reply({error:'Perfil ainda não cadastrado.'},404);
  await ref.update({memberBio:p.bio.trim(),memberContact:p.contact.trim(),shareMemberEmail:p.shareEmail,updatedAt:stamp()});
  return reply({ok:true});
 }catch{return reply({error:'Falha ao salvar preferências.'},503);}
}

export async function POST(req:NextRequest){
 try{
  const self=await networkIdentity(req);if(!self)return reply({error:'Acesso reservado a perfis aprovados.'},403);
  let raw:string;try{raw=new TextDecoder().decode(await limitedBody(req,8000));}catch(e){if(e instanceof BodyTooLarge)return reply({error:'Dados excedem o limite.'},413);throw e;}
  let p;try{p=JSON.parse(raw);}catch{return reply({error:'JSON inválido.'},400);}
  if(!p||!validMemberId(p.uid)||p.uid===self.uid||!['request','accept','reject','send'].includes(p.action))
   return reply({error:'Dados inválidos.'},400);
  if(p.action==='send'&&(typeof p.text!=='string'||!p.text.trim()||p.text.trim().length>2000))return reply({error:'Mensagem inválida.'},400);
  if(p.action==='send'&&!(await readSiteSettings()).features.messaging)return reply({error:'Mensagens temporariamente indisponíveis.'},503);
  const db=adminDb(),id=pairId(self.uid,p.uid),ref=db.collection('memberConnections').doc(id);
  await db.runTransaction(async tx=>{
   const rateRef=db.collection('memberNetworkRates').doc(self.uid);
   const [existing,target,own,rate]=await Promise.all([tx.get(ref),tx.get(db.collection('users').doc(p.uid)),tx.get(db.collection('users').doc(self.uid)),tx.get(rateRef)]);
   if(own.get('disabled')===true||own.get('status')==='deleted'||(!self.admin&&own.get('status')!=='approved'))throw Error('DENIED');
   const c=existing.data();
   const adminPeer=c?.status==='accepted'&&[c.requesterUid,c.recipientUid].includes(self.uid)&&await activeAdministrator(p.uid);
   if(!adminPeer&&(!target.exists||target.get('status')!=='approved'||target.get('disabled')===true))
    throw Error('UNAVAILABLE');
   const name=String(target.get('displayName')||(c?.requesterUid===p.uid?c?.requesterName:c?.recipientName)||'Participante').slice(0,120);
   let state=c;
   if(p.action==='request'){
    if(c)throw Error('EXISTS');
    state={requesterUid:self.uid,recipientUid:p.uid,requesterName:self.name,recipientName:name,status:'pending'};
   }else if(p.action==='accept'||p.action==='reject'){
    if(!c||c.recipientUid!==self.uid||c.status!=='pending')throw Error('DENIED');
    state={...c,status:p.action==='accept'?'accepted':'rejected'};
   }else if(p.action==='send'){
    if(self.admin&&c?.status!=='accepted'&&target.exists&&target.get('status')==='approved'&&target.get('disabled')!==true)
     state={requesterUid:self.uid,recipientUid:p.uid,requesterName:self.name,recipientName:name,status:'accepted'};
    else if(!c||c.status!=='accepted'||![c.requesterUid,c.recipientUid].includes(self.uid))throw Error('DENIED');
   }
   if(!state)throw Error('DENIED');
   if(p.action==='request'||p.action==='send'){
    const now=Date.now(),data=rate.data()??{},prefix=p.action==='request'?'request':'message';
    const windowMs=prefix==='request'?3600000:60000,limit=prefix==='request'?20:30;
    const start=Number(data[prefix+'Start']??0),count=now-start<windowMs&&now>=start?Number(data[prefix+'Count']??0):0;
    if(count>=limit)throw Error('RATE_LIMIT');
    tx.set(rateRef,{[prefix+'Start']:count?start:now,[prefix+'Count']:count+1},{merge:true});
   }
   if(p.action!=='send'||!c||c.status!=='accepted'){
    tx.set(ref,{...state,updatedAt:stamp()},{merge:true});
    for(const uid of [self.uid,p.uid]){
     const otherUid=uid===self.uid?p.uid:self.uid;
     const otherName=uid===self.uid?name:self.name;
     tx.set(db.collection('memberThreads').doc(uid).collection('threads').doc(id),{otherUid,otherName,status:state.status,recipientUid:state.recipientUid,updatedAt:stamp()},{merge:true});
    }
   }
   if(p.action==='send'){
    tx.create(ref.collection('messages').doc(),{senderUid:self.uid,text:p.text.trim(),createdAt:stamp()});
    for(const uid of [self.uid,p.uid])tx.set(db.collection('memberThreads').doc(uid).collection('threads').doc(id),{lastMessageAt:stamp(),lastSenderUid:self.uid,updatedAt:stamp()},{merge:true});
   }
   tx.create(db.collection('auditLogs').doc(),{actorUid:self.uid,action:'member-network.'+p.action,resource:'memberConnections/'+id,createdAt:stamp()});
  });
  return reply({ok:true});
 }catch(e){
  const code=e instanceof Error?e.message:'';
  return reply({error:code==='RATE_LIMIT'?'Limite temporário atingido. Tente mais tarde.':code==='EXISTS'?'Solicitação já registrada.':code==='DENIED'?'Operação não autorizada.':code==='UNAVAILABLE'?'Membro indisponível.':'Falha na operação.'},code==='RATE_LIMIT'?429:code==='EXISTS'?409:code==='DENIED'?403:code==='UNAVAILABLE'?404:503);
 }
}
