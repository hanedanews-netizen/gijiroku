(()=>{
 const root=document.querySelector('#public-records');
 const input=root.querySelector('input'),[pref,format]=root.querySelectorAll('select');
 const groups=[...root.querySelectorAll('.pr-group')];
 const total=root.querySelectorAll('article').length;
 const fold=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
 function apply(){
  let found=0;
  for(const group of groups){
   let count=0;
   for(const row of group.querySelectorAll('article')){
    const visible=[...row.querySelectorAll('[data-format]')].map(link=>{
     link.hidden=!!format.value && format.value!==link.dataset.format;
     return link.hidden?'':link.textContent;
    }).join('');
    row.hidden=!visible || (!!pref.value && pref.value!==group.dataset.pref) ||
      !fold(group.dataset.pref+row.firstElementChild.textContent+visible).includes(fold(input.value));
    if(!row.hidden)count++;
   }
   group.hidden=!count;
   group.querySelector('small').textContent=count+'議会';
   found+=count;
  }
  root.querySelector('output').textContent=found+' / '+total+'議会';
 }
 root.querySelector('button').onclick=()=>{input.value=pref.value=format.value='';apply();input.focus()};
 input.oninput=pref.onchange=format.onchange=apply;
 apply();
})();
