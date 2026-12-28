// Keep the historical citation visible even if a website has moved.
function flagSource(a){
 const state=typeof linkIssues==='undefined'?null:linkIssues[a.href.split('#')[0]];
 if(!state)return;
 const [reason,alt]=state, note=document.createElement('span');
 note.className='link-warning';
 note.textContent=' '+reason+'（'+linkCheckDate+'確認）';
 if(reason.includes('404')){
  a.title=a.href;
  a.removeAttribute('href');
  a.setAttribute('aria-disabled','true');
 }
 if(alt){
  const link=document.createElement('a');
  link.textContent=' 公式案内を開く ↗';link.href=alt;
  link.target='_blank';link.rel='noopener noreferrer';
  note.append(link);
 }
 a.after(note);
}
