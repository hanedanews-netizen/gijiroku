import {createHash} from "node:crypto";
import {docs} from "./layout-sources.mjs";
import {cleanPages,blocks} from "../assets/minutes-layout.mjs";
for(const file of process.argv.slice(2)){
 const data=docs(file);
 const code=file.match(/\d{5}/)[0];
 for(const [id,val] of Object.entries(data)){
  if(id.endsWith("-tables"))continue;
  const raw=file.startsWith('archive120')?val[4]:Array.isArray(val)?val.join('\n\n'):val;
  if(typeof raw!=='string')throw Error(file);
  const s=cleanPages(raw),bs=blocks(s);
  const body=bs.map(x=>x.text??x.rows.flat().join('')).join('');
  if(body.replace(/\s/g,'')!==s.replace(/\s/g,''))throw Error(file+' '+id);
  const plain=bs.map(x=>x.text||'').join('\n');
  const tests=[/^[ \t　]*[-ｰ－―ー‐−–—─━‑‐–﹣ᴗ⎯‐―─～~_＝=]+[ \t　]*[0-9０-９]{1,5}[ \t　]*[-ｰ－―ー‐−–—─━‑‐–﹣ᴗ⎯‐―─～~_＝=]+[ \t　]*$/gm,/^[ \t　]*[0-9０-９]{1,4}[ \t　]*$/gm,/^(?:[ 　]*[一-龥ぁ-んァ-ヶ][ 　]*\n){3,}/gm,/^(?:[ 　]*[0-9０-９]{1,2}\s*番[ 　]*[一-龥ぁ-んァ-ヶ々 　]{2,25}\n){3,}/gm,/^(?:[ 　]*日\s*程\s*第\s*[0-9０-９]+[ 　]+[^\n]{2,80}\n){3,}/gm,/[ぁ-ん一-龥ァ-ヶ]{6}[ 　]*\n[ぁ-ん]{1,3}/g,/議\s*席\s*番\s*号\s*氏\s*名/g];
  let samples=[],nums=tests.map((re,i)=>{let n=0;for(const m of plain.matchAll(re)){if(!n)samples[i]=plain.slice(Math.max(m.index-9,0),m.index+48);n++}return n});
  console.log(JSON.stringify([file,id,code,raw.length,raw!==s?1:0,bs.filter(x=>x.rows).length,...nums,samples,createHash('sha256').update(raw).digest('hex')]));
 }
}
