import {readFileSync as read} from 'node:fs';
import {gunzipSync,zstdDecompressSync} from 'node:zlib';
import {dirname} from 'node:path';
export function docs(file){
 const buf=read(file);
 if(file.endsWith('.bin'))return JSON.parse((buf[0]===31?gunzipSync:zstdDecompressSync)(buf));
 const d=JSON.parse(buf),base=dirname(file)+'/',result={};
 if(d.payloads){
  for(const group of Object.values(d.payloads)){
   const data=JSON.parse(gunzipSync(Buffer.concat(group.parts.map(p=>read(base+'data/'+p)))));
   for(const x of data)result[x.id]=x.document.blocks.map(b=>b.raw).join('');
  }
 }else if(file.endsWith('catalogue.json')){
  for(const r of d.records)result[r.id]=gunzipSync(Buffer.from(read('text/'+r.sha256+'.txt','utf8'),'base64')).toString();
 }else{
  const cache=new Map();
  for(const r of d.records){
   const name=base+(r.bundle||r.id+'.json.gz');
   if(!cache.has(name))cache.set(name,JSON.parse(gunzipSync(read(name))));
   const all=cache.get(name),doc=r.bundle?all.documents.find(x=>x.id===r.id):all;
   result[r.id]=doc.pages.map(p=>p.text);
  }
 }
 return result;
}
