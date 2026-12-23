'use strict';
const $=id=>document.getElementById(id);
const norm=x=>x.normalize('NFKC').toLowerCase();
const p=new URLSearchParams(location.search);
if($('records')){
 const fields=['q','year','kind','session'];
 for(const id of fields){const v=p.get(id);if(v)$ (id).value=v;}
 const cards=[...document.querySelectorAll('.record')];
 function filter(){let n=0;for(const el of cards){const match=(! $('q').value||norm(el.textContent).includes(norm($('q').value.trim())))&&(!$('year').value||el.dataset.date.startsWith($('year').value))&&(!$('kind').value||el.dataset.kind===$('kind').value)&&(!$('session').value||el.dataset.name===$('session').value);el.hidden=!match;if(match)n++;}$('count').textContent=n+'件';$('empty').hidden=n!==0;}
 fields.forEach(id=>$(id).addEventListener('input',filter));$('reset').addEventListener('click',()=>{fields.forEach(id=>$(id).value='');filter();});filter();
}
if($('detail')){
 const rows=JSON.parse($('meeting-data').textContent);const row=rows.find(r=>r.id===p.get('id'));const target=$('detail');
 function el(tag,text,parent){const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;}
 function link(url,text,parent){const a=el('a',text,parent);a.href=url;return a;}
 target.replaceChildren();
 if(!row){el('h2','会議が見つかりません',target);link('search.html','一覧に戻る',target);}
 else {const box=el('div','',target);box.className='detail-box';el('h2',row.title+' '+row.session_label,box);el('p',row.date+'　｜　'+row.category,box);el('p',row.record_type+'　｜　'+row.formats.join(' / '),box);el('p','会議録本文は公式の掲載ページからご確認ください。',box);link(row.source_url,'公式掲載ページ ↗',box);for(const a of row.originals){const div=el('p','',box);link(a.url,a.format+'原本 ↗',div);} }
}
