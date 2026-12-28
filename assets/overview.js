(()=>{
 const root=document.querySelector('#all-councils');
 const input=root.querySelector('input'),[area,feature]=root.querySelectorAll('select');
 const fold=s=>s.normalize('NFKC').replace(/\s/g,'').toLowerCase();
 const groups=Array.from(root.querySelectorAll('.area'),group=>({
  group,name:group.querySelector('h3').textContent,
  rows:Array.from(group.querySelectorAll('[data-listed]'),row=>({
   row,key:fold(row.textContent),features:row.dataset.features.split(' ')
  }))
 }));
 const total=groups.reduce((n,g)=>n+g.rows.length,0);
 function filter(){
  const words=fold(input.value);let count=0;
  for(const {group,name,rows} of groups){
   const before=count;
   for(const {row,key,features} of rows){
    const visible=(!area.value||area.value===name)&&(!feature.value||features.includes(feature.value))&&key.includes(words);
    if(row.hidden===visible)row.hidden=!visible;
    if(visible)count++;
   }
   group.hidden=count===before;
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
  const field=section.querySelector('input[type=search]');
  if(field){
   section.querySelector('button').click();
   field.value=code;field.dispatchEvent(new Event('input'));
   section.scrollIntoView();field.focus({preventScroll:true});
  }else{
   row.tabIndex=-1;row.focus();row.scrollIntoView({block:'center'});
  }
 });
 filter();
 for(const a of document.querySelectorAll('article a[href^="http"]')) flagSource(a);
})();
