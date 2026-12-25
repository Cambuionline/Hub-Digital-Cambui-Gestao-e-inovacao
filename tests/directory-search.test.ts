import test from 'node:test';
import assert from 'node:assert/strict';
import {directoryPage,type DirectoryEntry} from '../lib/directory-search.ts';
const entry=(i:number,name='Empresa'):DirectoryEntry=>({id:String(i),name,type:'empresa',description:'',logoUrl:''});
test('search matches accents and category',()=>{
 assert.equal(directoryPage([entry(1,'Cambuí')],'cambui','empresa',false).items.length,1);
 assert.equal(directoryPage([entry(1,'Cambuí')],'cambui','startup',false).items.length,0);
});
test('pagination does not skip remaining matching entries',()=>{
 const page=directoryPage(Array.from({length:100},(_,i)=>entry(i)),'empresa','',true);
 assert.equal(page.items.length,50);assert.equal(page.nextCursor,'49');
});
test('empty filtered pages retain cursor while more records exist',()=>{
 const entries=[entry(1),entry(2)];assert.equal(directoryPage(entries,'ausente','',true).nextCursor,'2');
 assert.equal(directoryPage(entries,'ausente','',false).nextCursor,null);
});
