// Keep official additions independent of temporary update exercises.
const base=new URL('../',import.meta.url),main=document.querySelector('main');
const parts=location.pathname.slice(base.pathname.length).replace(/index\.html$/,'').split('/').filter(Boolean);
const code=parts[0]||'';
async function attach(){
 if(!main||parts.length>2||(code&&!/^\d{5}$/.test(code)))return;
 const r=await fetch(new URL('registered/catalog.json',base),{cache:'no-cache'});
 if(!r.ok)return;
 const entries=(await r.json()).filter(x=>!code||x.code===code);
 if(!entries.length)return;
 const nav=document.createElement('nav');nav.setAttribute('aria-label','追加公開の会議録');
 nav.style.cssText='background:#fff;color:#12334a;border:1px solid #adc7d3;padding:16px;margin:16px auto;max-width:1000px;border-radius:10px';
 const title=document.createElement('strong');title.textContent='追加公開の会議録';nav.append(title);
 for(const [key,name] of new Map(entries.map(x=>[code?x.year:x.code,code?x.year+'年':x.name]))){
  const a=document.createElement('a');a.textContent=name;
  a.href=new URL('registered/?code='+(code||key)+(code?'&year='+key:''),base);
  a.style.cssText='display:inline-block;color:#104a69;padding:6px 12px;text-decoration:underline';
  nav.append(a);
 }
 main.prepend(nav);
}
attach().catch(()=>console.warn('追加会議録の一覧を読み込めませんでした。'));
