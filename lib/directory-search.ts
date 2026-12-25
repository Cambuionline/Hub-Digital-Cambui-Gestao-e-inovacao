export type DirectoryEntry={id:string;name:string;type:string;description:string;logoUrl:string};
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
export function directoryPage(entries:DirectoryEntry[],query:string,category:string,hasMore:boolean){
 const needle=normalize(query.trim()),items:DirectoryEntry[]=[];
 let scanned=0;
 for(const entry of entries){
  scanned++;
  if((!category||entry.type===category)&&(!needle||normalize([entry.name,entry.description,entry.type].join(' ')).includes(needle)))items.push(entry);
  if(items.length===50)break;
 }
 const nextCursor=scanned>0&&(scanned<entries.length||hasMore)?entries[scanned-1].id:null;
 return {items,nextCursor};
}
