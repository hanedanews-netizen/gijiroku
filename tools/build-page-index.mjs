// Input: extracted UTF-8 pages named <meeting id>.txt separated by form feeds.
// Store only unordered fingerprints, with no text or word positions.
import fs from 'node:fs';
import path from 'node:path';
const [dir,input]=process.argv.slice(2);
const rows=JSON.parse(fs.readFileSync(path.join(dir,'catalog.js'),'utf8').trim().slice(15,-1));
const all=[];
for(const m of rows){
 const original=fs.readFileSync(path.join(input,m.id+'.txt'),'utf8');
 if(Array.from(original.replaceAll('\f','\n').trim()).length!==m.size)throw Error(m.id);
 const pages=original.replace(/\f$/,'').split('\f');
 const lengths=[];
 for(const page of pages){
  const chars=Array.from(page.normalize('NFKC').toLowerCase().replace(/\s+/gu,''),c=>c.codePointAt(0));
  const set=new Set();
  for(let i=0;i<chars.length;i++){
   let h=2166136261;
   for(let j=i;j<i+3&&j<chars.length;j++){
    h=Math.imul(h^chars[j],16777619)>>>0;
    set.add(h);
   }
  }
  const ids=Uint32Array.from(set).sort();
  lengths.push(ids.length);all.push(Buffer.from(ids.buffer));
 }
 m.pages=lengths;
}
const meta=Buffer.from(JSON.stringify(rows.map(m=>[m.id,m.pages])));
const size=Buffer.alloc(4);size.writeUInt32LE(meta.length);
fs.writeFileSync(path.join(dir,'pages.bin'),Buffer.concat([size,meta,...all]));
