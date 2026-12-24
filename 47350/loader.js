'use strict';
window.COUNCIL_READY=(async()=>{
 const d=window.COUNCIL_DATA,root=document.body.dataset.root,route=document.body.dataset.route||'';
 const q=new URLSearchParams(location.search),years=d.annual.map(y=>String(y.year));
 let wanted=[];
 if(route==='search' && q.toString() && q.get('scope')!=='catalog'){
   const from=years.includes(q.get('from')||q.get('year'))?(q.get('from')||q.get('year')):'';
   const to=years.includes(q.get('to')||q.get('year'))?(q.get('to')||q.get('year')):'';
   wanted=years.filter(y=>(!from||Number(y)>=Number(from))&&(!to||Number(y)<=Number(to)));
 }else if(route.split('/').length===3 && years.includes(route.split('/')[0]))wanted=[route.split('/')[0]];
 const loadYear=async year=>{
   const p=d.payloads[year];
   const chunks=await Promise.all(p.parts.map(async name=>{
     const r=await fetch(root+'data/'+name);
     if(!r.ok)throw Error('data unavailable');
     return new Uint8Array(await r.arrayBuffer());
   }));
   const length=chunks.reduce((n,b)=>n+b.byteLength,0);
   if(length!==p.bytes)throw Error('incomplete year');
   const bytes=new Uint8Array(length);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length}
   if(crypto.subtle){
     const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
     if(hash!==p.sha256)throw Error('data integrity mismatch');
   }
   if(typeof DecompressionStream==='undefined')throw Error('browser lacks gzip support');
   const payload=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
   const days=d.days.filter(x=>String(x.year)===year);
   if(payload.length!==p.count||days.length!==p.count)throw Error('incomplete document list');
   const map=new Map(payload.map(x=>[x.id,x.document]));
   if(map.size!==days.length)throw Error('duplicate document');
   for(const x of days){
     const doc=map.get(x.id),meta=x.document;
     if(!doc||doc.sha256!==meta.sha256||doc.characters!==meta.characters||doc.speeches!==meta.speeches||doc.blocks.length!==meta.blockCount)throw Error('document mismatch');
     x.document=doc;
   }
 };
 await Promise.all(wanted.map(loadYear));
})();
