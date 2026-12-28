(()=>{
 const root=document.querySelector('#all-councils');
 const input=root.querySelector('input'),[area,feature]=root.querySelectorAll('select');
 const fold=s=>s.normalize('NFKC').replace(/\s/g,'').toLowerCase();
 const groups=Array.from(root.querySelectorAll('.area'),group=>{
  const name=group.querySelector('summary span').textContent;
  const rows=Array.from(group.querySelectorAll('[data-listed]'),row=>({
   row,key:fold(row.textContent),features:row.dataset.features.split(' '),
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
 root.addEventListener('click',event=>{
  const link=event.target.closest('a[href^="#"]');
  if(!link||event.metaKey||event.ctrlKey||event.shiftKey)return;
  const section=document.querySelector(link.hash),code=link.closest('article').dataset.listed;
  const row=section.querySelector('[data-town-code="'+code+'"],[data-tokyo="'+code+'"],[data-source-code="'+code+'"],[data-council="'+code+'"]');
  if(!row)return;
  event.preventDefault();
  for(let el=row.parentElement;el;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true;
  const field=section.querySelector('input[type=search]');
  if(field){
   section.querySelector('button').click();
   field.value=code;field.dispatchEvent(new Event('input',{bubbles:true}));
   section.scrollIntoView();field.focus({preventScroll:true});
  }else{
   row.tabIndex=-1;row.focus();row.scrollIntoView({block:'center'});
  }
 });
 filter();
 // Keep the secondary source and coverage directories compact as well.
 for(const group of document.querySelectorAll('#public-records .pr-group,#test-councils [data-region],#tokyo-cities .tc-list')){
  const box=document.createElement('details'),head=document.createElement('summary');
  const heading=group.querySelector('h3');
  if(heading){head.append(...heading.childNodes);heading.remove()}
  else head.textContent='東京都の市議会（26市）';
  box.className='source-fold';box.append(head,...group.childNodes);group.append(box);
  const section=group.closest('section');
  const sync=()=>{box.open=!group.hidden&&Array.from(section.querySelectorAll('select,input[type=search]')).some(x=>x.value)};
  section.addEventListener('input',sync);section.addEventListener('change',sync);
  section.querySelector('button')?.addEventListener('click',sync);
 }
 for(const a of document.querySelectorAll('article a[href^="http"]')) flagSource(a);
})();
