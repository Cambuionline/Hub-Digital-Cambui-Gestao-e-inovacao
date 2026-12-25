// Local test adapter. It serializes transactions and never connects to Firebase.
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import ts from 'typescript';
const root=fileURLToPath(new URL('../../',import.meta.url));
const nativeRequire=createRequire(import.meta.url);
const SERVER=Symbol('server timestamp'),DELETE=Symbol('delete');
class Stamp{constructor(ms=Date.now()){this.ms=ms;}toDate(){return new Date(this.ms);}toMillis(){return this.ms;}}
const fieldValue={serverTimestamp:()=>SERVER,delete:()=>DELETE};
function materialize(value){
 if(value===SERVER)return new Stamp();
 if(Array.isArray(value))return value.map(materialize);
 if(value&&typeof value==='object'&&!(value instanceof Stamp))return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==DELETE).map(([k,v])=>[k,materialize(v)]));
 return value;
}
class Snapshot{
 constructor(ref,data){this.ref=ref;this.id=ref.id;this.exists=data!==undefined;this.value=data;}
 get(key){return this.value?.[key];}data(){return this.value;}
}
class Ref{
 constructor(db,path){this.db=db;this.path=path;this.id=path.split('/').at(-1);}
 get parent(){return new Collection(this.db,this.path.split('/').slice(0,-1).join('/'));}
 collection(name){return new Collection(this.db,this.path+'/'+name);}
}
class Query{
 constructor(db,path,filters=[],orders=[],max=Infinity,after=null){Object.assign(this,{db,path,filters,orders,max,after});}
 where(field,op,value){return new Query(this.db,this.path,[...this.filters,[field,op,value]],this.orders,this.max,this.after);}
 orderBy(field,direction='asc'){return new Query(this.db,this.path,this.filters,[...this.orders,[field,direction]],this.max,this.after);}
 limit(max){return new Query(this.db,this.path,this.filters,this.orders,max,this.after);}
 startAfter(after){return new Query(this.db,this.path,this.filters,this.orders,this.max,after);}
 read(){
  const prefix=this.path+'/',docs=[];
  for(const [path,data] of this.db.data){if(path.startsWith(prefix)&&!path.slice(prefix.length).includes('/'))docs.push(new Snapshot(new Ref(this.db,path),data));}
  let rows=docs.filter(d=>this.filters.every(([field,op,value])=>{const v=d.get(field);return op==='=='?v===value:op==='>'?v>value:op==='array-contains'?Array.isArray(v)&&v.includes(value):false;}));
  const orders=this.orders.length?this.orders:[['__name__','asc']];
  const val=(d,f)=>f==='__name__'?d.id:d.get(f);
  rows.sort((a,b)=>{for(const [field,dir] of orders){const x=val(a,field),y=val(b,field);if(x<y)return dir==='desc'?1:-1;if(x>y)return dir==='desc'?-1:1;}return a.id.localeCompare(b.id);});
  if(this.after){const id=typeof this.after==='string'?this.after:this.after.id;const i=rows.findIndex(d=>d.id===id);if(i>=0)rows=rows.slice(i+1);}
  rows=rows.slice(0,this.max);return {docs:rows,size:rows.length,empty:rows.length===0};
 }
}
class Collection extends Query{
 get parent(){const parts=this.path.split('/');return parts.length>1?new Ref(this.db,parts.slice(0,-1).join('/')):null;}
 doc(id){if(id===undefined)id=this.db.nextId();if(typeof id!=='string'||!id||id.includes('/'))throw Error('Invalid document ID');return new Ref(this.db,this.path+'/'+id);}
}
class Transaction{
 constructor(db,readOnly){this.db=db;this.readOnly=readOnly;this.writes=[];}
 async get(ref){if(this.writes.length)throw Error('Read after write');return ref instanceof Query?ref.read():new Snapshot(ref,this.db.data.get(ref.path));}
 async getAll(...refs){return Promise.all(refs.map(ref=>this.get(ref)));}
 write(op,ref,data){if(this.readOnly)throw Error('Read-only transaction');this.writes.push([op,ref.path,data]);return this;}
 create(ref,data){return this.write('create',ref,data);}set(ref,data){return this.write('set',ref,data);}update(ref,data){return this.write('update',ref,data);}
 commit(){const next=new Map(this.db.data);for(const [op,path,data] of this.writes){
  if(op==='create'&&next.has(path)||op==='update'&&!next.has(path))throw Error('Write conflict');
  const result=op==='update'?{...next.get(path)}:{};
  for(const [key,value] of Object.entries(data)){if(value===DELETE)delete result[key];else result[key]=materialize(value);}
  next.set(path,result);
 }this.db.data=next;}
}
class Database{
 constructor(){this.data=new Map();this.chain=Promise.resolve();this.counter=0;}
 nextId(){return 'auto'+String(++this.counter).padStart(8,'0');}
 collection(name){return new Collection(this,name);}
 seed(path,data){this.data.set(path,data);}
 runTransaction(fn,options={}){const result=this.chain.then(async()=>{const tx=new Transaction(this,options.readOnly===true),value=await fn(tx);tx.commit();return value;});this.chain=result.catch(()=>{});return result;}
}
export function createHarness(){
 const db=new Database(),cache=new Map();
 const mocks={
  'server-only':{},'firebase-admin/firestore':{FieldValue:fieldValue,FieldPath:{documentId:()=> '__name__'}},
  'next/server':{NextResponse:{json:(body,options={})=>({status:options.status??200,body})}},
  '@/lib/firestore-admin':{adminDb:()=>db},
  '@/lib/member-guard':{requireMember:async req=>req.actor??null},
  '@/lib/approved-member':{requireApprovedMember:async req=>{
   const actor=req.actor,profile=actor&&db.data.get('users/'+actor.uid);
   return actor&&profile?.status==='approved'&&profile.disabled!==true?actor:null;
  }},
 };
 function load(filename){
  const file=resolve(filename);if(cache.has(file))return cache.get(file).exports;
  const module={exports:{}};cache.set(file,module);
  const source=readFileSync(file,'utf8'),code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
  const localRequire=name=>{
   if(Object.hasOwn(mocks,name))return mocks[name];
   if(name.startsWith('@/'))return load(resolve(root,name.slice(2)+'.ts'));
   if(name.startsWith('.'))return load(resolve(dirname(file),name.endsWith('.ts')?name:name+'.ts'));
   return nativeRequire(name);
  };
  new Function('require','module','exports',code)(localRequire,module,module.exports);return module.exports;
 }
 function request(actor,body,query=''){
  const url=new URL('http://localhost/test?'+query);
  const req=new Request(url,{method:'POST',body:JSON.stringify(body??{}),headers:{'Content-Type':'application/json'}});
  return Object.assign(req,{actor,nextUrl:url});
 }
 return {db,request,route:name=>load(resolve(root,'app/api',name,'route.ts'))};
}
