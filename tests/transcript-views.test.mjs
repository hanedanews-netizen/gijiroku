import test from 'node:test';
import assert from 'node:assert/strict';
import '../assets/transcript-views.js';
const V=globalThis.HDITranscriptViews;
const rows=[{role:'member',label:'<議員>',text:'発言１<&',id:'a'},{role:'official',label:'町長',text:'回答２',id:'b'},{role:'procedure',label:'',text:'休憩',id:'c'}];
const E=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const adapter={meta:()=>'',src:()=>'',tag:()=>'',h:x=>'<h3>'+E(x.label)+'</h3>',p:x=>'<p>'+E(x.text)+'</p>',jumpAttr:x=>' id="'+x.id+'"',content:x=>E(x.text),label:x=>E(x.label),date:()=>''};
test('eight shared modes plus two archive modes; legacy card links work',()=>{assert.equal(V.views.length,8);assert.equal(V.minutes.length,10);assert.equal(V.normalize('card'),'cards');assert.equal(V.normalize('bogus'),'standard');});
for(const [mode] of V.minutes.filter(([m])=>m!=='raw'))test(mode+' retains every ordered record and escapes input',()=>{const html=V.render(mode,rows,adapter);for(const x of rows){assert.equal(html.split(E(x.text)).length,2);assert.equal(html.split('id="'+x.id+'"').length,2);}assert.ok(html.indexOf('発言１')<html.indexOf('回答２'));assert.ok(html.indexOf('回答２')<html.indexOf('休憩'));assert.ok(!html.includes('<議員>'));});
