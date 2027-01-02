(()=>{
 const root=document.querySelector('#all-councils');
 const input=root.querySelector('input'),[area,feature]=root.querySelectorAll('select');
 const fold=s=>s.normalize('NFKC').replace(/\s/g,'').toLowerCase();
 const groups=Array.from(root.querySelectorAll('.area'),group=>{
  const name=group.querySelector('summary span').textContent;
  const rows=Array.from(group.querySelectorAll('[data-listed]'),row=>({
   row,key:fold(row.textContent+" "+name+row.querySelector("strong").textContent),features:row.dataset.features.split(' '),
   kind:row.querySelector('strong').textContent.match(/([市区町村])議会$/)?.[1]||'その他'
  }));
  const types=[];
  for(const label of ['市','区','町','村','その他']){
   const entries=rows.filter(x=>x.kind===label);
   if(!entries.length)continue;
   const box=document.createElement('details'),head=document.createElement('summary'),size=document.createElement('small');
   box.className='municipal-kind';
   head.append(label,size);box.append(head,...entries.map(x=>x.row));
   group.append(box);types.push({box,size,entries});
  }
  return {group,name,types,rows};
 });
 const total=groups.reduce((n,g)=>n+g.rows.length,0);
 function filter(){
  const words=fold(input.value);let count=0;
  for(const {group,name,types} of groups){
   const before=count;
   for(const {box,size,entries} of types){
    const first=count;
    for(const {row,key,features} of entries){
     const visible=(!area.value||area.value===name)&&(!feature.value||features.includes(feature.value))&&key.includes(words);
     row.hidden=!visible;
     if(visible)count++;
    }
    box.hidden=count===first;
    box.open=!box.hidden&&!!words;
    size.textContent=(count-first)+'議会';
   }
   group.hidden=count===before;
   group.open=!group.hidden&&!!(words||area.value);
   group.querySelector('summary small').textContent=(count-before)+'議会';
  }
  root.querySelector('output').textContent=count+' / '+total+'議会';
 }
 input.oninput=area.onchange=feature.onchange=filter;
 root.querySelector('button').onclick=()=>{input.value=area.value=feature.value='';filter();input.focus()};
 const legacy={'#town-councils':'','#tokyo-cities':'東京都','#public-records':'file','#test-councils':'archive','#trial-councils':'archive'};
 function follow(){
  if(Object.hasOwn(legacy,location.hash)){
   const key=legacy[location.hash];
   input.value='';area.value=key==='東京都'?key:'';feature.value=area.value?'':key;
   filter();root.scrollIntoView();
  }
 }
 filter();follow();window.addEventListener('hashchange',follow);
 for(const a of document.querySelectorAll('article a[href^="http"]')) flagSource(a);
})();

if (!document.querySelector('[data-hdi-operator]')) document.querySelector('footer')?.insertAdjacentHTML('beforeend','<div data-hdi-operator="1" role="group" aria-label="運営者情報" style="box-sizing:border-box;display:block;max-width:900px;margin:16px auto 0;padding:14px 16px;border-top:1px solid #cbd5df;background:#f5f8fb;color:#23394b;font:400 14px/1.8 system-ui,sans-serif;text-align:left;white-space:normal;overflow-wrap:anywhere"><strong>運営者情報</strong><br>媒体名　羽田ゆきまさ報道局<wbr>　代表・編集責任者　羽田ゆきまさ（筆名）<wbr>　活動拠点　東京都<br>事業内容　地方議会・選挙・行政に関する取材及び調査報道、公共情報の収集・分析・データベース化、情報公開と行政の効率化に資するウェブサイトの構築・運営及びソフトウェアの開発・提供。<br>お問い合わせ　<a style="color:#075a80;text-decoration:underline" href="https://money.hanedanews.com/contact/">お問い合わせフォーム</a></div>');
