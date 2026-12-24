// Run locally; accepts local PDF files and writes a private analysis corpus.
// Usage: node pagination-scan.mjs private-corpus.json input1.pdf input2.pdf ...
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {normalizePdfPages,pdfItemsToPage} from '../assets/pdf-page-normalizer.mjs';
import {LocalCMapFactory} from '../update-demo/vendor/cmaps/index.mjs';
globalThis.DOMMatrix??=class {};
globalThis.Path2D??=class {};
globalThis.ImageData??=class {};
if(!Uint8Array.prototype.toHex)Uint8Array.prototype.toHex=function(){return Buffer.from(this).toString('hex')};
if(!Uint8Array.fromHex)Uint8Array.fromHex=s=>new Uint8Array(Buffer.from(s,'hex'));
const lib=await import('../update-demo/vendor/pdf.min.mjs');
lib.GlobalWorkerOptions.workerSrc=new URL('../update-demo/vendor/pdf.worker.min.mjs',import.meta.url).href;
const [output,...inputs]=process.argv.slice(2);
if(!output||!inputs.length)throw Error('Usage: pagination-scan.mjs private-corpus.json input1.pdf input2.pdf ...');
const root=path.dirname(path.resolve(output)),corpus=[],errors=[];
for(const file of inputs){
 const src=path.resolve(file),bytes=fs.readFileSync(src);
 const sourceSha=createHash('sha256').update(bytes).digest('hex');
 if(bytes.length>25*1024*1024||!bytes.subarray(0,5).equals(Buffer.from('%PDF-'))){errors.push({file,error:'invalid or oversized PDF'});continue;}
 const job=lib.getDocument({data:new Uint8Array(bytes),useWorkerFetch:false,cMapPacked:true,BinaryDataFactory:LocalCMapFactory,isEvalSupported:false,useWasm:false,disableFontFace:true,stopAtErrors:true});
 try{
  const pdf=await job.promise;if(pdf.numPages>500)throw Error('More than 500 pages');
  const pages=[];let chars=0;
  for(let n=1;n<=pdf.numPages;n++){const p=await pdf.getPage(n);const page=pdfItemsToPage(n,(await p.getTextContent()).items,p.getViewport({scale:1}));if(!page.text.trim())page.status='missing';chars+=page.text.length;if(chars>3000000)throw Error('Text limit');pages.push(page);p.cleanup();}
  const r=normalizePdfPages(pages);
  corpus.push({sourceFile:path.relative(root,src),sourceSha,pages,uncertain:r.uncertain,removedCount:r.removed.length,missingPages:pages.filter(p=>p.status==='missing').length,verifications:[]});
  console.log(path.basename(file),'pages',pages.length,'pending',r.uncertain.length);
 }catch(e){errors.push({file,error:String(e)});}
 finally{await job.destroy().catch(()=>{});}
}
fs.writeFileSync(output,JSON.stringify(corpus));
fs.writeFileSync(output+'.errors.json',JSON.stringify(errors,null,2));
if(errors.length)process.exitCode=2;
