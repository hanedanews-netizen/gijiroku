/* HDI-PDF-LAYOUT: original page graphics are separate from searchable text. */
let layoutIndexPromise,layoutEnginePromise,layoutQueue=Promise.resolve();
const layoutDocuments=new Map(),layoutTasks=new WeakMap();
function layoutIndex(){return layoutIndexPromise??=fetch('layout/layout-index-v2.json').then(r=>{if(!r.ok)throw Error('原本レイアウトDB HTTP '+r.status);return r.json()}).then(x=>{if(x.version!==1||!x.sources)throw Error('原本レイアウトDB版不一致');return x}).catch(e=>{layoutIndexPromise=null;throw e})}
function layoutSource(ix,url){const file=new URL(url).pathname.split('/').pop();const entry=ix?.sources?.[file];if(!entry||entry.asset!=='layout/'+file||!entry.pages)return null;return entry}
function layoutPageInfo(src,page){let r=src?.pages?.[String(page)];return Array.isArray(r)&&Number.isInteger(r[0])&&r[0]>0?r:src?.structured?.[String(page)]?[0,'表・新旧対照表（追加検出）']:null}
async function layoutDocument(src){
 if(!layoutEnginePromise)layoutEnginePromise=import('./layout/pdf.min.mjs').then(pdf=>{pdf.GlobalWorkerOptions.workerSrc=new URL('./layout/pdf.worker.min.mjs',location.href).href;return pdf}).catch(e=>{layoutEnginePromise=null;throw e});
 if(!layoutDocuments.has(src.asset)){const job=layoutEnginePromise.then(pdf=>pdf.getDocument({url:src.asset,isEvalSupported:false,enableXfa:false,disableFontFace:false,useSystemFonts:true}).promise).catch(e=>{layoutDocuments.delete(src.asset);throw e});layoutDocuments.set(src.asset,job)}
 return layoutDocuments.get(src.asset)
}
let layoutObserver;
function observeLayout(fig){if(typeof IntersectionObserver==='function'){layoutObserver??=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){layoutObserver.unobserve(e.target);loadLayout(e.target).catch(()=>{})}},{rootMargin:'500px'});layoutObserver.observe(fig)}else loadLayout(fig).catch(()=>{})}
function loadLayout(fig){const state=layoutTasks.get(fig);if(!state)return Promise.resolve();if(state.promise)return state.promise;
 const render=async()=>{if(!fig.isConnected) return;const pdf=await layoutDocument(state.src);if(!fig.isConnected)return;const page=await pdf.getPage(state.index),viewport=page.getViewport({scale:2});const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvas,viewport}).promise;if(!fig.isConnected)return;let output=canvas;const crop=state.src.crop?.[String(fig.dataset.sourcePage)];
 if(crop&&!fig.closest('.layout-original-mode')&&crop.length===4&&crop.every(Number.isFinite)&&crop[0]>=0&&crop[1]>=0&&crop[2]<=1&&crop[3]<=1&&crop[2]>crop[0]&&crop[3]>crop[1]){
  const l=Math.floor(crop[0]*canvas.width),t=Math.floor(crop[1]*canvas.height),r=Math.ceil(crop[2]*canvas.width),b=Math.ceil(crop[3]*canvas.height);
  output=document.createElement('canvas');output.width=r-l;output.height=b-t;output.getContext('2d').drawImage(canvas,l,t,r-l,b-t,0,0,r-l,b-t);fig.dataset.cropped='true';
 }state.image.src=output.toDataURL('image/png');if(output!==canvas)output.width=output.height=1;await state.image.decode();state.image.hidden=false;state.status.hidden=true;state.button.hidden=true;canvas.width=canvas.height=1;page.cleanup();fig.dataset.rendered='true'};
 state.promise=layoutQueue.then(render).catch(e=>{state.status.hidden=false;state.status.textContent='原本描画に失敗しました。公式PDFでご確認ください。';state.button.hidden=false;state.promise=null;fig.dataset.rendered='error';throw e});layoutQueue=state.promise.catch(()=>{});return state.promise
}
function layoutCard(src,m,pageNo,raw=false,q=null){const info=layoutPageInfo(src,pageNo);if(!info||(raw&&info[0]===0))return null;const fig=el('figure',undefined,'original-layout');fig.id='p'+pageNo;fig.dataset.sourcePage=String(pageNo);const cap=el('figcaption');cap.append(el('strong','原本レイアウト　PDF '+pageNo+'ページ'),el('span','（'+info[1]+'）','muted'));fig.append(cap);
 const controls=el('div',undefined,'layout-controls no-print'),zoom=button('拡大',()=>{const expanded=fig.classList.toggle('layout-expanded');zoom.textContent=expanded?'全体表示':'拡大';zoom.setAttribute('aria-pressed',String(expanded))});controls.append(zoom,link('公式PDFを開く',m.url+'#page='+pageNo));if(info[0])controls.append(link('原本レイアウトPDF',src.asset+'#page='+info[0]));fig.append(controls);
 if(!raw&&src.structured?.[pageNo]){fig.classList.add('structured-layout');fig.dataset.rendered='true';fig.append(renderTablePage(src.structured[pageNo],q));return fig}
 const stage=el('div',undefined,'layout-stage');const image=el('img');image.hidden=true;image.alt='公式原本 PDF '+pageNo+'ページのレイアウト';const status=el('p','原本ページを読み込みます。','muted'),load=button('原本を表示',()=>loadLayout(fig).catch(()=>{}));stage.append(image,status,load);fig.append(stage);
 layoutTasks.set(fig,{src,index:info[0],image,status,button:load,promise:null});observeLayout(fig);return fig
}
function layoutSegments(f,begin,end,src){const out=[];let pos=begin;for(const span of f.spans){if(!layoutPageInfo(src,span.page)||span.end<=begin||span.start>=end)continue;const a=Math.max(begin,span.start),b=Math.min(end,span.end);if(a>pos)out.push({begin:pos,end:a,page:null});if(b>a)out.push({begin:a,end:b,page:span.page});pos=b}if(pos<end)out.push({begin:pos,end,page:null});return out}
function appendLayoutContent(parent,m,f,begin,end,src,seen,q){for(const part of layoutSegments(f,begin,end,src)){let t=f.text.slice(part.begin,part.end);if(!part.page){const body=el('span');highlighted(body,t,q);parent.append(body);continue}
 if(!seen.has(part.page)){seen.add(part.page);parent.append(layoutCard(src,m,part.page,false,q))}
 else{const a=el('a','PDF '+part.page+'ページの原本レイアウトへ');a.href='#p'+part.page;a.className='layout-jump';parent.append(a)}
 const detail=el('details',undefined,'layout-extracted');detail.append(el('summary','検索用抽出テキスト（表の列順は原本参照）'));const body=el('div',undefined,'body');highlighted(body,t,q);detail.append(body);if(q){detail.classList.add('layout-search-match');detail.open=true}parent.append(detail)
}}
function layoutContinuous(m,f,src,q,target){const root=el('article',undefined,'page body');const seen=new Set();let position=0;
 // Non-table segments remain joined just as in the previous continuous reader.
 for(const part of layoutSegments(f,0,f.text.length,src)){if(part.page){appendLayoutContent(root,m,f,part.begin,part.end,src,seen,q)}else{
  for(const span of f.spans){if(span.start<part.begin||span.start>=part.end)continue;const a=el('span');a.id='p'+span.page;if(span.start>position&&position>=part.begin){const b=el('span');highlighted(b,f.text.slice(position,span.start),q);root.append(b)}root.append(a);position=span.start}
  const b=el('span');highlighted(b,f.text.slice(Math.max(position,part.begin),part.end),q);root.append(b)
 }position=part.end}return root
}
function layoutGallery(m,src,pp,q=null){const root=el('div',undefined,'layout-gallery');let n=0;for(const p of pp){const fig=layoutCard(src,m,p.p,false,q);if(fig){root.append(fig);n++}}if(!n)root.append(el('p','この会議日に原本レイアウトの対象ページはありません。','muted'));return root}
async function printWithLayouts(out){const figures=[...out.querySelectorAll('.original-layout')];try{for(const fig of figures)await loadLayout(fig);if(figures.some(f=>f.dataset.rendered!=='true'))throw Error('原本ページ未描画');window.print()}catch(e){window.alert('原本ページを印刷できませんでした。画面の公式PDFリンクからご確認ください。')}}
