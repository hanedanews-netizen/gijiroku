import {readFileSync as read,existsSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {normalizePdfPages} from '../assets/pdf-page-normalizer.mjs';
import {pageEvidence} from '../assets/page-evidence.mjs';
import {splitSpeeches,inspectSpeakers} from '../assets/demo-speakers.mjs';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const json=f=>{const b=read(f);return JSON.parse(b[0]===31?gunzipSync(b):b)};
const additions=json('registered/catalog.json');
function* documents(c){
 for(const x of additions.filter(r=>r.code===c)){
  if(!/^[a-f0-9]{64}$/.test(x.payload))throw Error('Invalid payload');
  const d=json('registered/'+x.payload+'.json');
  if(d.source!==x.sha256)throw Error('Source mismatch '+x.id);
  const pdf=d.format==='pdf';
  yield {id:x.id,pdf,text:pdf?normalizePdfPages(d.pages).text:d.pages.map(p=>p.text).join('\n\n')};
 }
 if(!existsSync(c+'/index.html'))return;
 if(existsSync(c+'/minutes.json')){
  for(const y of json(c+'/minutes.json').files)for(const [id,pages] of Object.entries(json(c+'/'+y.file)))yield {id,text:normalizePdfPages(pages.map((text,i)=>({number:i+1,text,status:text.trim()?'text':'blank'}))).text};
 }else if(existsSync(c+'/archive/index.json')){
  const dir=c+'/archive/';let key,pack;
  for(const r of json(dir+'index.json').records){
   if(!r.available)throw Error(r.id);
   if(r.bundle&&key!==r.bundle){key=r.bundle;pack=json(dir+key).documents}
   const pages=(r.bundle?pack.find(x=>x.id===r.id):json(dir+r.id+'.json.gz')).pages;
   yield {id:r.id,pdf:r.sourceType!=='html'&&r.sourceType!=='word',text:r.sourceType==='html'?pages.map(p=>p.text).join('\n\n'):normalizePdfPages(pages,{decisions:pageEvidence(r.id,r.sha256)}).text};
  }
 }else if(c==='47350'){
  for(const y of [2023,2024,2025])for(const {id,document:d} of JSON.parse(gunzipSync(Buffer.concat(readdirSync(c+'/data').filter(f=>f.startsWith(y+'-')).sort().map(f=>read(c+'/data/'+f)))))){
   let text='',blocks=[];
   for(const b of d.blocks){blocks.push({...b,name:b.speaker,start:text.length,headerEnd:text.length+(b.bodyStart||0),end:text.length+b.raw.length});text+=b.raw}
   yield {id,text,blocks};
  }
 }else for(const [,id] of read(c+'/index.html','utf8').matchAll(/<article [^>]*data-sha="([a-f0-9]+)"/g))yield {id,text:gunzipSync(Buffer.from(read('text/'+id+'.txt','utf8'),'base64')).toString()};
}
for(const council of new Set([...readdirSync('.').filter(s=>/^\d{5}$/.test(s)),...additions.map(x=>x.code)])){
 if(!/^\d{5}$/.test(council))throw Error('Invalid council');
 let count=0,speeches=0,empty=0,ambiguous=0,review=0;
 for(const {id,text,pdf=true,blocks:fixed} of documents(council)){
  count++;
  const {blocks,ambiguous:amb}=fixed?{blocks:fixed}:splitSpeeches(text,{pdf,council});
  if(amb)ambiguous++;const audit=inspectSpeakers(text,{}, {blocks});review+=audit.issues.length;if(process.argv.includes('--check'))for(const x of audit.issues)console.log(JSON.stringify([council,id,x,text.slice(x,x+28)]));
  if(!blocks.some(x=>x.type==='speech'))empty++;
  for(const b of blocks){
   if(b.type==='speech')speeches++;
   if(process.argv.includes('--detail')&& (b.type==='speech'||/^[ \t　]*[○〇◯◆◎●]/.test(text.slice(b.start,b.start+18))))console.log(JSON.stringify([council,id,b.start,b.type,b.role,b.name,text.slice(b.start,b.headerEnd),text.slice(b.headerEnd,Math.min(b.end,b.headerEnd+40))]));
  }
 }
 if(!count)throw Error(council);
 console.error(council,count,speeches,empty,ambiguous,review);
}
