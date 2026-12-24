import {mountReader} from './demo-reader.mjs?v=20261224-reader';
const host=document.querySelector('#archive'), fallback=document.querySelector('#archive-fallback');
const e=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x;};
const a=(text,href,cls)=>{const x=e('a',text,cls);x.href=href;return x;};
const ext=(text,href)=>{const x=a(text,href,'source');x.target='_blank';x.rel='noopener noreferrer';return x;};
const button=(text,fn,cls='outline')=>{const b=e('button',text,cls);b.type='button';b.onclick=fn;return b;};
const code=host?.dataset.council;
const base=new URL('../'+code+'/',import.meta.url);
const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
const termsFrom=q=>q.normalize('NFKC').trim().split(/\s+/u).map(norm).filter(Boolean).slice(0,12);
const dataCache=new Map();
const params=new URLSearchParams(location.search);
let manifest;
async function loadManifest(){
 const r=await fetch(new URL('archive/index.json',base),{credentials:'omit'});if(!r.ok)throw Error('会議録索引の読込に失敗しました。');
 const m=await r.json();
 if(m.council!==code||!Array.isArray(m.records)||m.records.some(x=>!/^([a-f0-9]{20})$/.test(x.id)||!/^202[3-5]$/.test(String(x.year))))throw Error('会議録索引の形式が不正です。');
 return m;
}
async function loadDocument(r){
 if(!r.available)throw Error('本文がまだ準備できていません。');
 if(!dataCache.has(r.id)){
  dataCache.set(r.id,(async()=>{
   const response=await fetch(new URL('archive/'+r.id+'.json.gz',base),{credentials:'omit'});
   if(!response.ok)throw Error('本文の読込に失敗しました。');
   let b=new Uint8Array(await response.arrayBuffer());
   if(b[0]===31&&b[1]===139){
    if(typeof DecompressionStream==='undefined')throw Error('このブラウザでは圧縮本文の展開に対応していません。');
    const stream=new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'));
    b=new Uint8Array(await new Response(stream).arrayBuffer());
   }
   const d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
   if(d.id!==r.id||d.sourceSha!==r.sha256||!Array.isArray(d.pages)||d.pages.length!==r.pages||d.pages.some(p=>typeof p.text!=='string'||!Number.isInteger(p.number)))throw Error('原本照合情報が一致しません。');
   return d;
  })().catch(err=>{dataCache.delete(r.id);throw err;}));
 }
 return dataCache.get(r.id);
}
function label(r){
 return !r.available?'原本のみ・本文準備中':r.status==='ocr'?'OCR本文（未校正）':r.status==='partial'?'一部読取不可・原本参照':r.status==='attention'?'機械抽出・要原本確認':'PDF文字抽出';
}
const kind=r=>r.title.includes('臨時会')?'臨時会':r.title.includes('定例会')?'定例会':'会議録';
function readerURL(r,page){
 const u=new URL('reader/',base);u.searchParams.set('id',r.id);if(page)u.searchParams.set('page',page);return u.href;
}
function row(r,hits=null){
 const article=e('article',null,'record archive-record'),left=e('div');
 left.append(e('span',r.year+'年','date'),e('span',kind(r),'tag'));
 const h=e('h3');h.append(r.available?a(r.title,readerURL(r)):ext(r.title,r.url));left.append(h,e('small',label(r)+(r.available?' ｜ '+r.pages.toLocaleString('ja-JP')+'ページ ｜ '+r.characters.toLocaleString('ja-JP')+'字':'')+(hits!==null?(hits.length?' ｜ 本文に一致':' ｜ 会議名に一致'):'')));
 if(hits?.length){
  const p=e('p',null,'archive-hits');p.append(document.createTextNode('該当ページ：'));
  for(const n of hits.slice(0,12))p.append(a(n+'ページ',readerURL(r,n),'archive-page-link'));
  if(hits.length>12)p.append(e('span',' ほか'+(hits.length-12)+'ページ'));
  left.append(p);
 }
 const links=e('div',null,'archive-record-actions');if(r.available)links.append(a('本文を見る',readerURL(r),'hdi-demo-button'));links.append(ext('公式PDF ↗',r.url));
 article.append(left,links);return article;
}
function coverage(r){
 const baseText='公式議会サイトの公開PDFから機械抽出した非公式の閲覧・検索用本文です。原本の伏字・非掲載箇所は補完していません。最終確認には公式PDFをご利用ください。';
 if(r.status==='ocr')return baseText+' 画像PDFのOCR結果を含み、文字の誤認識や欠落があり得ます。発言者への自動割り当ては行いません。';
 if(r.status==='partial')return baseText+' 一部のページに文字情報がない、または読み取りが不十分な箇所があります。'+(r.ocrPages?' OCR結果は未校正です。':'');
 if(r.status==='attention')return baseText+' 抽出順・文字化け・伏字等の確認が必要な箇所を含みます。';
 return baseText;
}
function searchView(){
 const yearFixed=host.dataset.year||'',rows=manifest.records.filter(r=>!yearFixed||String(r.year)===yearFixed);
 let active=0;
 host.replaceChildren(e('h2',yearFixed?'会議録一覧・全文検索':'3年分の会議録・全文検索'));
 const notice=e('p','会議名や本文を検索できます。画像PDFのOCR本文・一部未収録の資料は結果に表示しますが、正確な内容は公式PDFでご確認ください。','muted');
 const form=e('form',null,'filters archive-filters'),labelQ=e('label','キーワード（本文・会議名）'),input=e('input');input.type='search';input.placeholder='例：補正予算、学校';input.maxLength=200;input.value=(params.get('q')||'').slice(0,200);labelQ.append(input);
 const labelY=e('label','掲載年'),select=e('select');for(const y of (yearFixed?[yearFixed]:['','2023','2024','2025'])){const o=e('option',y||'すべて');o.value=y;select.append(o);}labelY.append(select);
 if(!yearFixed&&['2023','2024','2025'].includes(params.get('year')))select.value=params.get('year');
 const labelK=e('label','会議種別'),kindSel=e('select');for(const k of ['','定例会','臨時会','会議録']){const o=e('option',k||'すべて');o.value=k;kindSel.append(o);}labelK.append(kindSel);
 const go=e('button','検索');go.type='submit';go.className='outline';
 const reset=button('解除',()=>{input.value='';if(!yearFixed)select.value='';kindSel.value='';run();});
 form.append(labelQ,labelY,labelK,go,reset);
 const status=e('p',null,'archive-status');status.setAttribute('role','status');const list=e('div',null,'archive-list');
 const cover=e('p',null,'muted');const allAvailable=rows.filter(r=>r.available).length;cover.textContent='掲載 '+rows.length+'件 ｜ 本文検索対象 '+allAvailable+'件 ｜ 原本案内のみ '+(rows.length-allAvailable)+'件';
 host.append(notice,form,cover,status,list);
 function paint(results,failed,unavailable,term){
  list.replaceChildren(...results.map(x=>row(x.r,x.hits)));
  if(!results.length)list.append(e('p','該当する会議録がありません。'));
  status.textContent=results.length+'件'+(term?'の検索結果':'')+(failed?' ｜ '+failed+'件の本文取得失敗': '')+(term&&unavailable?' ｜ '+unavailable+'件は本文未収録（会議名のみ検索）':'');
 }
 async function run(){
  const runId=++active,q=input.value.trim(),terms=termsFrom(q);
  const candidates=rows.filter(r=>(!select.value||String(r.year)===select.value)&&(!kindSel.value||kind(r)===kindSel.value));
  const url=new URL(location.href);if(q)url.searchParams.set('q',q);else url.searchParams.delete('q');if(!yearFixed&&select.value)url.searchParams.set('year',select.value);else url.searchParams.delete('year');history.replaceState(null,'',url.href);
  if(!terms.length){paint(candidates.map(r=>({r,hits:null})),0,0,false);return;}
  status.textContent='本文を検索しています（0/'+candidates.length+'件）…';list.replaceChildren();let done=0,failed=0,unavailable=0;const result=[];
  for(let i=0;i<candidates.length;i+=4){
   const sub=await Promise.all(candidates.slice(i,i+4).map(async r=>{
    const title=norm(r.title+' '+r.year),titleMatch=terms.every(t=>title.includes(t));
    if(!r.available){unavailable++;return titleMatch?{r,hits:null}:null;}
    try{
     const d=await loadDocument(r),pageText=d.pages.map(p=>norm(p.text)),all=title+' '+pageText.join('');
     if(!terms.every(t=>all.includes(t)))return null;
     const hits=pageText.flatMap((p,i)=>terms.some(t=>p.includes(t))?[d.pages[i].number]:[]);
     return {r,hits};
    }catch{failed++;return titleMatch?{r,hits:null}:null;}
   }));
   if(runId!==active)return;result.push(...sub.filter(Boolean));done+=sub.length;status.textContent='本文を検索しています（'+done+'/'+candidates.length+'件）…';
  }
  if(runId===active)paint(result,failed,unavailable,true);
 }
 form.onsubmit=ev=>{ev.preventDefault();run();};select.onchange=run;kindSel.onchange=run;run();
}
async function detail(){
 const id=params.get('id'),r=manifest.records.find(x=>x.id===id);
 if(!r){host.replaceChildren(e('h1','会議録を選択してください'),a('会議録検索に戻る',new URL('search/',base).href));return;}
 document.title=r.title+'｜'+manifest.name;
 host.replaceChildren(a('← '+r.year+'年の会議録一覧',new URL(r.year+'/',base).href),e('h1',r.title),e('p',manifest.name+' ｜ '+label(r)+' ｜ '+(r.pages||0)+'ページ','hdi-demo-meta'),e('aside',coverage(r),'notice'),ext('公式原本PDFを見る ↗',r.url));
 if(!r.available){host.append(e('p','本文の掲載準備中です。公式原本からご覧ください。'));return;}
 const status=e('p','本文を読み込んでいます…');status.setAttribute('role','status');host.append(status);
 try{
  const d=await loadDocument(r);status.textContent=r.characters.toLocaleString('ja-JP')+'字 ｜ '+d.pages.length+'ページ';
  if(r.ocrPages||r.missingPages)status.textContent+=' ｜ OCR '+r.ocrPages+'ページ・読取不可 '+r.missingPages+'ページ';
  const pagebar=e('section',null,'archive-pagebar'),pl=e('label','原本のページを選ぶ '),sel=e('select');const all=e('option','全ページ');all.value='';sel.append(all);
  for(const p of d.pages){const o=e('option',p.number+'ページ'+(p.status==='ocr'?'（OCR）':p.status==='missing'?'（本文未収録）':p.status==='blank'?'（空白）':''));o.value=String(p.number);sel.append(o);}pl.append(sel);pagebar.append(pl);
  const out=e('div');host.append(pagebar,out);
  const pageParam=params.get('page');if(d.pages.some(p=>String(p.number)===pageParam))sel.value=pageParam;
  function render(){
   const selected=sel.value?d.pages.filter(p=>String(p.number)===sel.value):d.pages;
   const u=new URL(location.href);if(sel.value)u.searchParams.set('page',sel.value);else u.searchParams.delete('page');history.replaceState(null,'',u.href);
   out.replaceChildren();
   // OCR / unrecognized pages must never be presented as confidently attributed speech.
   if(r.ocrPages||r.missingPages||selected.length===1){
    for(const p of selected){const s=e('section',null,'archive-page');s.id='pdf-page-'+p.number;s.append(e('h2','PDF '+p.number+'ページ'+(p.status==='ocr'?'（OCR・未校正）':p.status==='missing'?'（本文未収録）':p.status==='blank'?'（空白）':'')),e('pre',p.text||(p.status==='blank'?'空白ページ':'文字情報を確認できません。公式原本でご確認ください。'),'hdi-demo-body'));out.append(s);}return;
   }
   const text=selected.map(p=>p.text).join('\n\n');
   mountReader({text,ext:'pdf',file:r.title+'.pdf',title:r.title},out,e('div'));
  }
  sel.onchange=render;render();
 }catch(err){status.textContent='本文を開けませんでした。'+err.message+' 公式PDFをご確認ください。';}
}
if(host){
 try{manifest=await loadManifest();host.hidden=false;if(fallback)fallback.hidden=true;if(host.dataset.mode==='detail')await detail();else searchView();}
 catch(err){host.hidden=false;host.replaceChildren(e('p','本文検索機能を読み込めませんでした。'+err.message,'notice'));if(fallback)fallback.hidden=false;}
}
