// Compile verified unknown numeric patterns into non-executable declarative rules.
// Usage: node pagination-rule-learning.mjs corpus.json registry-candidate.mjs
// Actual source documents and labels stay private. This tool never publishes or edits live files.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {inspectUnknown,numberShape,validateRule} from '../assets/pagination-rule-engine.mjs';
import {normalizePdfPages} from '../assets/pdf-page-normalizer.mjs';
import {PAGINATION_RULES} from '../assets/pagination-rule-registry.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const key=(p,l)=>p+':'+l;
function ruleId(rule){return 'pg-'+sha(JSON.stringify([rule.literals,rule.counterIndex,rule.scope])).slice(0,16);}
function assert(cond,msg){if(!cond)throw Error(msg);}
function validateCorpus(corpus,base){
 assert(Array.isArray(corpus)&&corpus.length>=3,'At least three independent source documents required');
 const seen=new Set();
 for(const doc of corpus){
  assert(typeof doc.sourceFile==='string'&&typeof doc.sourceSha==='string'&&/^[0-9a-f]{64}$/.test(doc.sourceSha),'Missing original source link/hash');
  const source=fs.readFileSync(path.resolve(base,doc.sourceFile));
  assert(sha(source)===doc.sourceSha&&!seen.has(doc.sourceSha),'Original file hash mismatch or duplicate');
  seen.add(doc.sourceSha);
  assert(Array.isArray(doc.pages)&&Array.isArray(doc.verifications),'Missing source layout or independent evidence');
  for(const v of doc.verifications){
   assert(v.sourceSha===doc.sourceSha&&['remove','retain'].includes(v.action)&&v.method==='independent-pdf-layout','Invalid verification');
   const p=doc.pages.find(p=>p.number===v.page);
   assert(p&&p.text.split(/\r?\n/)[v.line-1]===v.raw,'Original extraction changed');
  }
 }
}
function getUnknown(doc,rules=[]){
 const n=normalizePdfPages(doc.pages,{decisions:doc.decisions||[],rules});
 return n.uncertain.filter(x=>x.style==='unknown-format').map(x=>({...x,shape:numberShape(x.raw),anchor:x.layout.anchor}));
}
export function evaluateLearnedRule(corpus,rule){
 const total={removed:0,positive:0,falsePositive:0,unverified:0,missed:0,documents:0,holdout:0};
 for(const d of corpus){
  const before=normalizePdfPages(d.pages,{decisions:d.decisions||[],rules:PAGINATION_RULES});
  const after=normalizePdfPages(d.pages,{decisions:d.decisions||[],rules:[...PAGINATION_RULES,rule]});
  const prior=new Set(before.removed.map(x=>key(x.page,x.line))),oldRetained=new Set(before.retained.map(x=>key(x.page,x.line)));
  const verified=new Map(d.verifications.map(v=>[key(v.page,v.line),v]));
  const learned=after.removed.filter(x=>x.ruleId===rule.id&&!prior.has(key(x.page,x.line)));
  if(learned.length){total.documents++;if(d.partition==='holdout')total.holdout++;}
  for(const x of learned){
   total.removed++;const v=verified.get(key(x.page,x.line));
   if(oldRetained.has(key(x.page,x.line))||v?.action==='retain')total.falsePositive++;
   else if(v?.action==='remove')total.positive++;else total.unverified++;
  }
  const found=new Set(learned.map(x=>key(x.page,x.line)));
  for(const v of d.verifications.filter(v=>v.action==='remove'&&numberShape(v.raw)?.signature===JSON.stringify(rule.literals)&&v.scope===rule.scope))if(!found.has(key(v.page,v.line))&&!prior.has(key(v.page,v.line)))total.missed++;
  // Legacy removal decisions must not change.
  const now=new Set(after.removed.map(x=>key(x.page,x.line)));
  if([...prior].some(k=>!now.has(k)))total.falsePositive++;
 }
 return total;
}
export function proposeRules(corpus){
 const variants=new Map();
 for(const d of corpus.filter(d=>d.partition!=='holdout')){
  const verified=new Map(d.verifications.filter(v=>v.action==='remove').map(v=>[key(v.page,v.line),v]));
  for(const x of getUnknown(d,PAGINATION_RULES)){
   if(!verified.has(key(x.page,x.line)))continue;
   for(let counterIndex=0;counterIndex<x.shape.numbers.length;counterIndex++){
    const rule={literals:x.shape.literals,counterIndex,scope:x.anchor+'-outer-margin',minConsecutive:3};
    rule.id=ruleId(rule);validateRule(rule);variants.set(rule.id,rule);
   }
  }
 }
 const candidates=[];
 for(const rule of variants.values()){
  if(PAGINATION_RULES.some(r=>r.id===rule.id))continue;
  const q=evaluateLearnedRule(corpus,rule);
  // Require at least 2 discovery source documents, 1 independent holdout source,
  // at least 9 corroborated locations, and zero missing/incorrect/unlabelled deletions.
  const accept=q.documents>=3&&q.holdout>=1&&q.documents-q.holdout>=2&&q.positive>=9&&!q.falsePositive&&!q.unverified&&!q.missed;
  candidates.push({rule,quality:q,accepted:accept});
 }
 return candidates;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const [input,output]=process.argv.slice(2);assert(input&&output,'Usage: pagination-rule-learning.mjs corpus.json registry-candidate.mjs');
 const corpus=JSON.parse(fs.readFileSync(input,'utf8'));validateCorpus(corpus,path.dirname(path.resolve(input)));
 const candidates=proposeRules(corpus),approved=candidates.filter(x=>x.accepted).map(x=>x.rule);
 // Cross-rule interactions also must not result in unaudited deletions.
 for(const d of corpus){
  const before=normalizePdfPages(d.pages,{decisions:d.decisions||[],rules:PAGINATION_RULES});
  const after=normalizePdfPages(d.pages,{decisions:d.decisions||[],rules:[...PAGINATION_RULES,...approved]});
  const old=new Set(before.removed.map(x=>key(x.page,x.line))), verified=new Map(d.verifications.map(v=>[key(v.page,v.line),v.action]));
  assert(after.removed.filter(x=>!old.has(key(x.page,x.line))).every(x=>verified.get(key(x.page,x.line))==='remove'),'Cross-rule unaudited deletion');
 }
 const out=path.resolve(output);assert(out!==path.resolve(new URL('../assets/pagination-rule-registry.mjs',import.meta.url).pathname),'Provide an isolated candidate output, not the active registry');
 const source='// Generated by guarded rule learning; only numeric signatures and validation policy.\nexport const PAGINATION_RULES='+JSON.stringify([...PAGINATION_RULES,...approved],null,2)+';\n';
 fs.writeFileSync(out+'.tmp',source,{flag:'wx'});fs.renameSync(out+'.tmp',out);
 fs.writeFileSync(out+'.report.json',JSON.stringify({sources:corpus.length,candidates,approved:approved.length},null,2));
 console.log(JSON.stringify({sources:corpus.length,candidates,approved:approved.length},null,2));
}
