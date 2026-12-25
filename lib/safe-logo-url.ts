export function safeLogoUrl(value:unknown):string{
 if(typeof value!=='string'||value.length>2048)return '';
 try{
  const url=new URL(value);
  return url.protocol==='https:'&&url.hostname==='res.cloudinary.com'&&!url.username&&!url.password&&!url.port?url.href:'';
 }catch{return '';}
}
