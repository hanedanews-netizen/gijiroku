// Declarative pagination rules. No executable expressions or municipality-specific IDs.
const allowedLiteral=/^(?:[-‐‑‒–—―−ー一ｰ.:/()[\]〔〕【】〈〉《》<>頁ページ第の全計中PpAaGgEeOoFf]*|)$/u;
const numRE=/[0-9]{1,5}/g;
export function numberShape(raw){
 const normalized=String(raw).normalize('NFKC').replace(/\s/gu,'');
 if(normalized.length<2||normalized.length>28||!/[0-9]/.test(normalized)||/[0-9]{6}/.test(normalized))return null;
 const matches=[...normalized.matchAll(numRE)];
 if(!matches.length||matches.length>3)return null;
 const literals=[];let k=0;
 for(const m of matches){literals.push(normalized.slice(k,m.index));k=m.index+m[0].length;}
 literals.push(normalized.slice(k));
 if(!literals.some(Boolean)||literals.some(s=>!allowedLiteral.test(s)))return null;
 return {literals,numbers:matches.map(m=>Number(m[0])),signature:JSON.stringify(literals)};
}
export function validateRule(rule){
 if(!rule||typeof rule.id!=='string'||!/^pg-[a-z0-9-]{1,60}$/.test(rule.id)||!Array.isArray(rule.literals)||rule.literals.length<2||rule.literals.length>4||
  rule.literals.every(x=>!x)||rule.literals.some(x=>typeof x!=='string'||x.length>16||!allowedLiteral.test(x))||
  !Number.isInteger(rule.counterIndex)||rule.counterIndex<0||rule.counterIndex>=rule.literals.length-1||
  rule.minConsecutive!==3||!['centered-outer-margin','left-outer-margin','right-outer-margin'].includes(rule.scope))throw Error('Invalid pagination rule');
 return rule;
}
export function matchShape(rule,shape){return shape&&shape.signature===JSON.stringify(rule.literals);}
// The verified body position is necessary. Edge-of-extraction order alone never licenses a learned rule.
export function safeLayout(page,index){
 const p=page.lineLayout?.[index];
 if(!p||![p.x0,p.x1,p.y0,p.y1].every(Number.isFinite)||p.x0<0||p.x1>1.01||p.y0<0||p.y1>1.01||p.x1<p.x0||p.y1<p.y0)return null;
 const center=(p.x0+p.x1)/2,y=(p.y0+p.y1)/2;
 if(p.x1-p.x0>.18||p.y1-p.y0>.025||!(p.y1<=.075||p.y0>=.925))return null;
 const anchor=center<.39?'left':center>.61?'right':'centered';
 // A body/table row near the page edge is not an isolated footer/header.
 for(const [j,b] of Object.entries(page.lineLayout||{})){
  if(Number(j)===index||!b||!Number.isFinite(b.y0)||!Number.isFinite(b.y1))continue;
  const separation=Math.max(b.y0-p.y1,p.y0-b.y1);
  if(separation<.010)return null;
 }
 return {center,y,band:p.y1<=.075?'top':'bottom',anchor};
}
function groupedRuns(rows,rule){
 const groups=new Map();
 for(const r of rows){
  if(!r.layout||rule.scope!==r.layout.anchor+'-outer-margin'||!matchShape(rule,r.shape))continue;
  const n=r.shape.numbers[rule.counterIndex];if(n<1)continue;
  const prefix=r.shape.numbers.filter((_,i)=>i!==rule.counterIndex);
  const key=JSON.stringify([r.layout.band,prefix,n-r.pageIndex]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 const accept=new Set();
 for(const a of groups.values()){
  // One isolated candidate per physical page, and approximately identical position.
  const counts=new Map();for(const r of a)counts.set(r.pageIndex,(counts.get(r.pageIndex)||0)+1);
  const sorted=a.filter(r=>counts.get(r.pageIndex)===1).sort((x,y)=>x.pageIndex-y.pageIndex);
  let run=[];const flush=()=>{if(run.length>=rule.minConsecutive)for(const r of run)accept.add(r.key);run=[];};
  for(const r of sorted){
   if(run.length&&(r.pageIndex!==run.at(-1).pageIndex+1||Math.abs(r.layout.y-run[0].layout.y)>.012||Math.abs(r.layout.center-run[0].layout.center)>.045))flush();
   run.push(r);
  }flush();
 }
 return accept;
}
// Only inspect unclaimed numeric-like standalone lines. Unknown forms remain in the source.
// Input line coordinates are zero-based; report coordinates are one-based.
export function inspectUnknown(pages,lineSets,claimed=new Set(),rules=[],{word=false}={}){
 const valid=rules.map(validateRule), rows=[];
 for(let i=0;i<pages.length;i++){
  const p=pages[i];if(p.status==='missing')continue;
  const ls=lineSets[i],nz=ls.flatMap((l,j)=>l.trim()?[j]:[]);
  if(!nz.length)continue;
  for(const j of new Set([nz[0],nz.at(-1),...(p.marginLines||[]),...Object.keys(p.lineLayout||{}).map(Number).filter(j=>safeLayout(p,j))])){
   if(claimed.has(i+':'+j)||j<0||j>=ls.length)continue;
   const shape=numberShape(ls[j]);if(!shape)continue;
   const layout=word?null:safeLayout(p,j);
   // Without positional evidence, do not treat arbitrary date/agenda numbers as a new format.
   // An unknown number at a genuine margin is reviewable; legacy extracted text is retained.
   if(!layout)continue;
   rows.push({key:i+':'+j,pageIndex:i,page:p.number,line:j+1,raw:ls[j],shape,layout});
  }
 }
 const accepted=new Map();
 for(const rule of valid)for(const key of groupedRuns(rows,rule))if(!accepted.has(key))accepted.set(key,rule.id);
 return rows.map(r=>({...r,ruleId:accepted.get(r.key)||null,style:accepted.has(r.key)?'learned:'+accepted.get(r.key):'unknown-format'}));
}
