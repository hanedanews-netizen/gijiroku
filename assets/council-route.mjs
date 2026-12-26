// Existing bookmarks remain usable when the annual pages are regenerated.
const p=new URLSearchParams(location.search),id=p.get('id')||location.hash.match(/^#m-([0-9a-f]{16})$/)?.[1];
if(id&&/^[a-f0-9-]{10,64}$/.test(id)){p.set('id',id);location.replace('reader/?'+p)}
else if(p.has('q'))location.replace('search/?'+p);
else if(/^202[1-5]$/.test(p.get('year')))location.replace('search/?year='+p.get('year'));
