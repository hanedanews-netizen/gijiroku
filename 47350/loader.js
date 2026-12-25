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
 // Search-only index and small verified document groups. Normal readers keep their existing data path.
 if(route==='search'&&wanted.length){
   const term=q.get('q')||'',mode=q.get('match')||'and';
   const {loadIndex,southKey,normalizeSouth,gunzipBytes,verifyBytes}=await import(new URL(root+'../assets/fulltext-index.mjs?v=rust2',location.href).href);
   const rawTerms=(mode==='phrase'?[term]:term.trim().split(/\s+/).filter(Boolean)).map(normalizeSouth);
   const terms=rawTerms.filter(Boolean);
   const rows=d.days.filter(r=>r.document);
   const lookup=terms.length&&rawTerms.every(Boolean)?await loadIndex(new URL(root+'fulltext/',location.href),rows.map(r=>southKey(r,d.payloads[r.year])),terms,mode==='or'?'or':'and'):null;
   if(lookup){
     const candidates=new Set(lookup.positions.map(i=>rows[i].id));
     const allGroups=lookup.manifest.groups;
     const allIds=Array.isArray(allGroups)?allGroups.flatMap(g=>Array.isArray(g.ids)?g.ids:[]):[];
     const valid=allIds.length===rows.length&&new Set(allIds).size===rows.length&&rows.every(r=>allIds.includes(r.id))&&allGroups.every(g=>/^docs-[a-f0-9]{16}\.json\.gz$/.test(g.file)&&/^[a-f0-9]{64}$/.test(g.sha)&&Array.isArray(g.ids)&&g.ids.every(id=>rows.some(r=>r.id===id&&r.year===g.year)));
     if(valid){
       const counts={before:0,after:0};
       await Promise.all(wanted.map(async year=>{
         const yr=rows.filter(r=>String(r.year)===year), wantedIds=yr.filter(r=>candidates.has(r.id));
         counts.before+=yr.length;counts.after+=wantedIds.length;
         if(!wantedIds.length)return;
         if(wantedIds.length>=yr.length*0.6){await loadYear(year);return;}
         const groups=allGroups.filter(g=>String(g.year)===year&&g.ids.some(id=>candidates.has(id)));
         try{
           const docs=(await Promise.all(groups.map(async g=>{
             const raw=await gunzipBytes(new URL(root+'fulltext/'+g.file,location.href));await verifyBytes(raw,g.sha);
             const arr=JSON.parse(new TextDecoder().decode(raw));if(!Array.isArray(arr)||arr.length!==g.ids.length||g.ids.some(id=>!arr.some(x=>x.id===id)))throw Error('group mismatch');
             return arr;
           }))).flat();
           const map=new Map(docs.map(x=>[x.id,x.document]));
           for(const r of wantedIds){const doc=map.get(r.id),meta=r.document;if(!doc||doc.sha256!==meta.sha256||doc.characters!==meta.characters||doc.speeches!==meta.speeches||doc.blocks.length!==meta.blockCount)throw Error('document mismatch');}
           for(const r of wantedIds)r.document=map.get(r.id);
         }catch{await loadYear(year);}
       }));
       window.COUNCIL_SEARCH_INFO={indexed:true,...counts,ids:candidates};
       return;
     }
   }
 }
 await Promise.all(wanted.map(loadYear));
})();

