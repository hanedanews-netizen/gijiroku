import {category as kind,kindOptions,accepts,sessionLabel,distinct} from './session-class.mjs'
import {finder} from './find.mjs';
import {manifestFor,documentFor} from './council-source.mjs';
import {loadIndex,archiveKey} from './fulltext-index.mjs?v=rust2';
import {loadCommitteeHistory,committeeContext} from './committee-context.mjs?v=20261226-seat4';
import {exactMeetingDate,meetingKind,loadSeatAssignments} from './seat-context.mjs?v=20261226-seat4';
import {mountReader} from './demo-reader.mjs?v=find1';
import {normalizePdfPages} from './pdf-page-normalizer.mjs?v=20261224-cross1';
import {pageEvidence} from './page-evidence.mjs?v=20261224-cross1';
const host=document.querySelector('#archive'), fallback=document.querySelector('#archive-fallback');
const e=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x;};
const a=(text,href,cls)=>{const x=e('a',text,cls);x.href=href;return x;};
const ext=(text,href)=>{const x=a(text,href,'source');x.target='_blank';x.rel='noopener noreferrer';return x;};
const button=(text,fn,cls='outline')=>{const b=e('button',text,cls);b.type='button';b.onclick=fn;return b;};
const code=host?.dataset.council;
const continuousReader=r=>r.sourceType!=='html';
const base=new URL('../'+code+'/',import.meta.url);
const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
const termsFrom=q=>q.normalize('NFKC').trim().split(/\s+/u).map(norm).filter(Boolean).slice(0,12);
const dataCache=new Map(),bundleCache=new Map();
const params=new URLSearchParams(location.search);
let manifest;
const mode=host?.dataset.storage||'archive';
async function loadManifest(){return manifestFor(base,code,mode)}
async function readCompressed(path){
 const response=await fetch(new URL(path,base),{credentials:'omit'});
 if(!response.ok)throw Error('本文の読込に失敗しました。');
 let b=new Uint8Array(await response.arrayBuffer());
 if(b[0]===31&&b[1]===139){
  if(typeof DecompressionStream==='undefined')throw Error('このブラウザでは圧縮本文の展開に対応していません。');
  b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 }
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
}
async function loadDocument(r){
 if(!r.available)throw Error('本文がまだ準備できていません。');
 if(!dataCache.has(r.id)){
  dataCache.set(r.id,(async()=>{
   let d;
   if(r.added||mode!=='archive')d=await documentFor(base,manifest,mode,r);
   else if(r.bundle){
    if(!/^bundle-[a-f0-9]{20}\.json\.gz$/.test(r.bundle))throw Error('本文パックの形式が不正です。');
    if(!bundleCache.has(r.bundle))bundleCache.set(r.bundle,readCompressed('archive/'+r.bundle).catch(err=>{bundleCache.delete(r.bundle);throw err;}));
    const bundle=await bundleCache.get(r.bundle);d=bundle.documents?.find(x=>x.id===r.id);
   }else d=await readCompressed('archive/'+r.id+'.json.gz');
   if(!d||d.id!==r.id||d.sourceSha!==r.sha256||!Array.isArray(d.pages)||(mode!=="direct"&&d.pages.length!==r.pages)||d.pages.some(p=>typeof p.text!=='string'||!Number.isInteger(p.number)))throw Error('原本照合情報が一致しません。');
   if(d.blocks||mode==='direct'&&!r.added)d={...d,continuous:d.pages[0].text,pageProcessing:{removed:0,joined:0,uncertain:0,retained:0}};
   else if(continuousReader(r)){const normalized=normalizePdfPages(d.pages,{decisions:pageEvidence(r.id,r.sha256)});d={...d,pages:normalized.pages,continuous:normalized.text,pageProcessing:{removed:normalized.removed.length,joined:normalized.joined,uncertain:normalized.uncertain.length,retained:normalized.retained.length}};}
   return d;
  })().catch(err=>{dataCache.delete(r.id);throw err;}));
 }
 return dataCache.get(r.id);
}
function label(r){
 return !r.available?'原本のみ・本文準備中':r.status==='ocr'?'OCR本文（未校正）':r.status==='partial'?'一部読取不可・原本参照':r.status==='attention'?'機械抽出・要原本確認':r.sourceType==='html'?'公式Web本文':r.sourceType==='word'?'公式Word文字抽出':'PDF文字抽出';
}

const unit=r=>r.sourceType==='html'?'掲載開始頁':r.sourceType==='word'?'変換ページ':'ページ';
const sourceLabel=r=>r.sourceType==='html'?'公式Web本文':r.sourceType==='word'?'公式Word':'公式PDF';
const originalURL=r=>r.url;
function readerURL(r,page){
 const u=new URL('reader/',base);u.searchParams.set('id',r.id);if(page&&!continuousReader(r))u.searchParams.set('page',page);return u.href;
}
function row(r,hits=null){
 const article=e('article',null,'record archive-record'),left=e('div');
 left.append(e('span',r.year+'年','date'),e('span',sessionLabel(r),'tag'));
 if(r.dateWarning)left.append(e('p',r.dateWarning,'notice'));const h=e('h3');h.append(r.available?a(r.title,readerURL(r)):ext(r.title,r.url));left.append(h,e('small',label(r)+(r.available?' ｜ '+r.pages.toLocaleString('ja-JP')+(r.sourceType==='html'?'掲載区分':'ページ')+' ｜ '+r.characters.toLocaleString('ja-JP')+'字':'')+(hits!==null?(hits.length?' ｜ 本文に一致':' ｜ 会議名に一致'):'')));
 if(hits?.length&&!continuousReader(r)){
  const p=e('p',null,'archive-hits');p.append(document.createTextNode('該当ページ：'));
  for(const n of hits.slice(0,12))p.append(a(n+unit(r),readerURL(r,n),'archive-page-link'));
  if(hits.length>12)p.append(e('span',' ほか'+(hits.length-12)+'ページ'));
  left.append(p);
 }
 const links=e('div',null,'archive-record-actions');if(r.available)links.append(a('本文を見る',readerURL(r),'hdi-demo-button'));links.append(ext(sourceLabel(r)+' ↗',originalURL(r)));
 article.append(left,links);return article;
}
function coverage(r){
 const baseText=r.sourceType==='html'?'公式議会サイトの公開Web本文の閲覧・検索用複製です。各区分に原本の掲載開始頁を表示します（区分の全発言がそのページ内に収まるとは限りません）。正確な内容は公式Web本文をご確認ください。':r.sourceType==='word'?'公式Wordを表示用PDFに変換し、テキスト抽出しました。変換ページは公式Wordの印刷ページと異なる場合があります。正確な内容は公式Wordをご確認ください。':'公式議会サイトの公開PDFから機械抽出した非公式の閲覧・検索用本文です。原本の伏字・非掲載箇所は補完していません。最終確認には公式PDFをご利用ください。';
 if(r.status==='ocr')return baseText+' 画像PDFのOCR結果を含み、文字の誤認識や欠落があり得ます。発言者への自動割り当ては行いません。';
 if(r.status==='partial')return baseText+' 一部のページに文字情報がない、または読み取りが不十分な箇所があります。'+(r.ocrPages?' OCR結果は未校正です。':'');
 if(r.status==='attention')return baseText+' 抽出順・文字化け・伏字等の確認が必要な箇所を含みます。';
 return baseText;
}
async function searchView(){
 const years=[...new Set(manifest.records.map(r=>String(r.year)))].sort();
 for(const r of manifest.records)r.code=code;const yearFixed=host.dataset.year||'',rows=manifest.records.filter(r=>distinct(r)&&(!yearFixed||String(r.year)===yearFixed));
 let active=0;
 host.replaceChildren(e('h2',yearFixed?'会議録一覧・全文検索':years.length+'年分の会議録・全文検索'));
 const notice=e('p','会議名や本文を検索できます。画像PDFのOCR本文・一部未収録の資料は区別して表示します。正確な内容は公式原本でご確認ください。','muted');
 const form=e('form',null,'filters archive-filters'),labelQ=e('label','キーワード（本文・会議名）'),input=e('input');input.type='search';input.placeholder='例：補正予算、学校';input.maxLength=200;input.value=(params.get('q')||'').slice(0,200);labelQ.append(input);
 const labelY=e('label','掲載年'),select=e('select');for(const y of (yearFixed?[yearFixed]:['',...years])){const o=e('option',y||'すべて');o.value=y;select.append(o);}labelY.append(select);
 if(!yearFixed&&years.includes(params.get('year')))select.value=params.get('year');
 const labelK=e('label','会議種別'),kindSel=e('select');kindOptions(kindSel,rows);
 if(!yearFixed&&Array.from(kindSel.options).some(x=>x.value===params.get('kind')))kindSel.value=params.get('kind');
 labelK.append(kindSel);
 const go=e('button','検索');go.type='submit';go.className='outline';
 const reset=button('解除',()=>{input.value='';if(!yearFixed)select.value='';kindSel.value='';run();});
 form.append(labelQ,labelY,labelK,go,reset);
 const status=e('p',null,'archive-status');status.setAttribute('role','status');const list=e('div',null,'archive-list');
 const cover=e('p',null,'muted');const allAvailable=rows.filter(r=>r.available).length;cover.textContent='掲載 '+rows.length+'件 ｜ 本文検索対象 '+allAvailable+'件 ｜ 原本案内のみ '+(rows.length-allAvailable)+'件';
 if(manifest.earlierFailure)host.append(e('p','追加年度を取得できません。時間をおいて再読み込みしてください。','notice'));host.append(notice,form,cover,status,list);
 function paint(results,failed,unavailable,term,indexNote=''){
  list.replaceChildren(...results.map(x=>row(x.r,x.hits)));
  if(!results.length)list.append(e('p','該当する会議録がありません。'));
  status.textContent=results.length+'件'+(term?'の検索結果':'')+(failed?' ｜ '+failed+'件の本文取得失敗': '')+(term&&unavailable?' ｜ '+unavailable+'件は本文未収録（会議名のみ検索）':'')+indexNote;
 }
 async function run(){
  const runId=++active,q=input.value.trim(),terms=termsFrom(q);
  const candidates=rows.filter(r=>(!select.value||String(r.year)===select.value)&&accepts(r,kindSel.value));
  const url=new URL(location.href);if(kindSel.value)url.searchParams.set('kind',kindSel.value);else url.searchParams.delete('kind');if(q)url.searchParams.set('q',q);else url.searchParams.delete('q');if(!yearFixed&&select.value)url.searchParams.set('year',select.value);else url.searchParams.delete('year');history.replaceState(null,'',url.href);
  if(!terms.length){paint(candidates.map(r=>({r,hits:null})),0,0,false);return;}
  status.textContent='検索索引を確認しています…';list.replaceChildren();
  const indexed=manifest.records.filter(r=>r.available&&!r.added);
  const lookup=mode!=='archive'?null:await loadIndex(new URL('fulltext/',base),indexed.map(r=>archiveKey(r.sourceTitle?{...r,title:r.sourceTitle}:r)),terms);
  if(runId!==active)return;
  const selected=lookup?new Set(lookup.positions.map(i=>indexed[i].id)):null;
  if(indexes.size){
   const [{possible},{grams}]=await Promise.all([import('./meeting-index.mjs'),import('./fulltext-index.mjs')])
   const keys=terms.flatMap(t=>[...grams(t)])
   for(let r of candidates)if(!terms.some(t=>norm(r.title+' '+r.year).includes(t))&&!possible(indexes.get(r),keys))r.skipToken=runId
  }
  const filtered=candidates.filter(r=>r.skipToken!==runId).filter(r=>r.sourceTitle||r.added||!r.available||!selected||selected.has(r.id));
  const indexNote=lookup?' ｜ 索引で '+candidates.length+'件から '+filtered.length+'件に絞り込み・取得本文を照合':' ｜ 全文走査（索引未使用）';
  status.textContent='本文を照合しています（0/'+filtered.length+'件）…';let done=0,failed=0,unavailable=0;const result=[];
  for(let i=0;i<filtered.length;i+=8){
   const sub=await Promise.all(filtered.slice(i,i+8).map(async r=>{
    const title=norm(r.title+' '+r.year),titleMatch=terms.every(t=>title.includes(t));
    if(!r.available){unavailable++;return titleMatch?{r,hits:null}:null;}
    try{
     const d=await loadDocument(r),pageText=d.pages.map(p=>norm(p.text)),all=title+' '+pageText.join('');
     if(!terms.every(t=>all.includes(t)))return null;
     const hits=pageText.flatMap((p,i)=>terms.some(t=>p.includes(t))?[d.pages[i].number]:[]);
     return {r,hits};
    }catch{failed++;return titleMatch?{r,hits:null}:null;}
   }));
   if(runId!==active)return;result.push(...sub.filter(Boolean));done+=sub.length;status.textContent='本文を検索しています（'+done+'/'+filtered.length+'件）…';
  }
  if(runId===active)paint(result,failed,unavailable,true,indexNote);
 }
 const indexes=new Map(rows.filter(r=>r.speechIndex).map(r=>[r,r.speechIndex]))
 if(host.dataset.speechIndex==='1'&&code!=='47328'){
  try{
   const {fetchMetadata,signature}=await import('./meeting-index.mjs')
   const metadata=await fetchMetadata(code)
   for(let r of rows)if(metadata.records[r.id]?.sig===signature(r))indexes.set(r,metadata.records[r.id])
  }catch{}
 }
 finder({indexes,host,code,rows,load:loadDocument,url:readerURL,status,list,form,input,year:select,kind:kindSel,category:kind,standard:run,stop:()=>active++});run();
}
async function detail(){
 const id=params.get('id'),r=manifest.records.find(x=>x.id===id||(mode==='direct'&&x.id.slice(0,16)===id));
 if(!r){host.replaceChildren(e('h1','会議録を選択してください'),a('会議録検索に戻る',new URL('search/',base).href));return;}
 document.title=r.title+'｜'+manifest.name;
 host.replaceChildren(a('← '+r.year+'年の会議録一覧',new URL(r.added?'search/?year='+r.year:r.year+'/',base).href),e('h1',r.title),e('p',manifest.name+' ｜ '+label(r)+(continuousReader(r)?'':' ｜ '+(r.pages||0)+(r.sourceType==='html'?'掲載区分':'ページ')),'hdi-demo-meta'),e('aside',coverage(r),'notice'),ext(sourceLabel(r)+'を見る ↗',originalURL(r)));
 if(r.dateWarning)host.append(e('p',r.dateWarning,'notice'));if(!r.available){host.append(e('p','本文の掲載準備中です。公式原本からご覧ください。'));return;}
 const status=e('p','本文を読み込んでいます…');status.setAttribute('role','status');host.append(status);
 try{
  const d=await loadDocument(r);const date=exactMeetingDate(r),seatContext={council:code,meetingId:r.id,date,kind:meetingKind(r),allowLocal:!!date&&r.status==='text',changeDay:/議席(?:の)?(?:指定|変更)|仮議席/.test(d.pages.map(p=>p.text).join('')),assignments:await loadSeatAssignments(code),...committeeContext(r.title,d.pages.map(p=>p.text).join(''),await loadCommitteeHistory(code),{date,allow:r.status==='text'&&!r.ocrPages&&!r.missingPages})};status.textContent=r.characters.toLocaleString('ja-JP')+'字'+(continuousReader(r)?'':' ｜ '+d.pages.length+(r.sourceType==='html'?'掲載区分':'ページ'));
  if(r.ocrPages||r.missingPages)status.textContent+=' ｜ OCR '+r.ocrPages+'ページ・読取不可 '+r.missingPages+'ページ';
  if(continuousReader(r)){
   const u=new URL(location.href);u.searchParams.delete('page');history.replaceState(null,'',u.href);
   const out=e('div');host.append(out);
   const text=d.continuous;
   mountReader({text,registeredTables:d.tables,sourceBlocks:d.blocks,seatContext,layoutKey:code+"-"+r.id,layoutHash:r.sha256,pdfUrl:r.url,unverified:!!(r.ocrPages||r.missingPages),ext:r.sourceType==='word'?'docx':'pdf',file:r.title+(r.sourceType==='word'?'.docx':'.pdf'),title:r.title},out,e('div'));return;
  }
  const pagebar=e('section',null,'archive-pagebar'),pl=e('label',r.sourceType==='html'?'掲載開始頁を選ぶ ':r.sourceType==='word'?'変換ページを選ぶ ':'原本のページを選ぶ '),sel=e('select');const all=e('option','全ページ');all.value='';sel.append(all);
  for(const p of d.pages){const o=e('option',p.number+unit(r)+(p.status==='ocr'?'（OCR）':p.status==='missing'?'（本文未収録）':p.status==='blank'?'（空白）':''));o.value=String(p.number);sel.append(o);}pl.append(sel);pagebar.append(pl);
  const out=e('div');host.append(pagebar,out);
  const pageParam=params.get('page');if(d.pages.some(p=>String(p.number)===pageParam))sel.value=pageParam;
  function render(){
   const selected=sel.value?d.pages.filter(p=>String(p.number)===sel.value):d.pages;
   const u=new URL(location.href);if(sel.value)u.searchParams.set('page',sel.value);else u.searchParams.delete('page');history.replaceState(null,'',u.href);
   out.replaceChildren();
   const text=selected.map(p=>p.text||(p.status==='blank'?'［空白ページ］':'［本文未収録・公式原本を確認してください］')).join('\n\n');
   mountReader({text,registeredTables:d.tables,sourceBlocks:d.blocks,seatContext,layoutKey:code+"-"+r.id,layoutHash:r.sha256,pdfUrl:r.url,webPages:r.sourceType==='html'?selected:null,unverified:!!(r.ocrPages||r.missingPages),ext:r.sourceType==='html'?'html':r.sourceType==='word'?'docx':'pdf',file:r.title+(r.sourceType==='html'?'.html':r.sourceType==='word'?'.docx':'.pdf'),title:r.title},out,e('div'));
  }
  sel.onchange=render;render();
 }catch(err){status.textContent='本文を開けませんでした。'+err.message+' 公式原本をご確認ください。';}
}
if(host){
 try{manifest=await loadManifest();host.hidden=false;if(fallback)fallback.hidden=true;if(host.dataset.mode==='detail')await detail();else await searchView();}
 catch(err){host.hidden=false;host.replaceChildren(e('p','本文検索機能を読み込めませんでした。'+err.message,'notice'));if(fallback)fallback.hidden=false;}
}
