function contextDetails(d,m,index,turns,f,entries,i){
 const root=el('details',undefined,'context-review no-print');root.append(el('summary',d.kind==='unknown'?'判定保留：前後3発言を確認':'自動再判定：'+labels[d.kind]+'（前後3発言）'));
 let loaded=false;root.addEventListener('toggle',()=>{if(!root.open||loaded)return;loaded=true;
 const panel=el('div',undefined,'context-panel');panel.append(el('p',d.detail+' ｜ '+d.review,'muted'));
 if(d.window[0]!==Math.max(0,i-3)||d.window.at(-1)!==Math.min(turns.length-1,i+3)){panel.append(el('p','文脈参照が一致しません。','note'));root.append(panel);return}
 for(const k of d.window){const t=turns[k],offset=k-i,p=index.people[t[3]-1],r=index.roles[t[4]-1];
 const row=el('article',undefined,'context-turn'+(offset===0?' context-target':'')+(d.evidence.includes(offset)?' context-evidence':''));
 const tag=offset===0?'対象発言':offset<0?'前'+(-offset)+'発言':'後'+offset+'発言';
 row.append(el('strong',tag+' ｜ '+p.name+' '+r.name+(d.evidence.includes(offset)?' ｜ 判定根拠':'')),el('p',[...new Set(entries[k].map(x=>labels[x[0]]))].join('・'),'muted'));
 const body=el('div',undefined,'context-text');if(offset===0){body.append(document.createTextNode(f.text.slice(t[1],d.start)),el('mark',f.text.slice(d.start,d.end)),document.createTextNode(f.text.slice(d.end,t[2])))}else body.textContent=f.text.slice(t[1],t[2]);row.append(body,link('公式原本 PDF '+t[5]+'ページ',m.url+'#page='+t[5]));panel.append(row)
 }
 if(d.window.length<7)panel.append(el('p','会議の開始・終了位置では存在する発言のみ表示します。','muted'));
 root.append(panel)
 });return root
}
async function contextReviewPage(){
 clear();const g=generation;view.append(el('h2','発言種別の文脈確認'),el('p','前後3発言による再判定結果です。二次判定20区間と全区間の再検査による変更23区間。分類は自動判定であり、抽出本文の原典比較と分類の正しさは別です。'));
 try{const [index,cl]=await Promise.all([getSpeakerIndex(),classification()]);if(g!==generation)return;
 const all=[];for(const m of D.meetings){const e=cl.meetings[m.date];for(const [i,parts] of Object.entries(e?.decisions||{}))for(const [j,d] of Object.entries(parts))all.push({m,i:+i,j:+j,d})}
 const pending=all.filter(x=>x.d.kind==='unknown').length, second=all.filter(x=>x.d.round===2).length,third=all.filter(x=>x.d.round===3).length;view.append(el('p','対象 '+all.length+'区間 ｜ 自動再判定 '+(all.length-pending)+'区間 ｜ 二次判定 '+second+'区間 ｜ 全区間再検査の変更 '+third+'区間 ｜ 保留 '+pending+'区間','note'));
 const sel=el('select');sel.setAttribute('aria-label','判定状態');sel.append(new Option('全区間再検査の変更（'+third+'区間）','third'),new Option('今回の二次判定（'+second+'区間）','second'),new Option('判定保留のみ','unknown'),new Option('自動再判定済み','classified'),new Option('全対象','all'));const list=el('div');view.append(sel,list);
 function draw(){list.replaceChildren();for(const {m,i,j,d} of all.filter(x=>sel.value==='all'||(sel.value==='third'?x.d.round===3:sel.value==='second'?x.d.round===2:sel.value==='unknown'?x.d.kind==='unknown':x.d.kind!=='unknown'))){const t=index.meetings[m.date].turns[i],p=index.people[t[3]-1];const row=el('article',undefined,'card');row.append(el('strong',m.date+' ｜ '+p.name+' ｜ '+labels[d.kind]),el('p','発言 '+(i+1)+'・区間 '+(j+1)+' ｜ '+d.detail,'muted'));
 const open=button('前後3発言を表示',async()=>{open.disabled=true;try{const pp=await pages(m);if(g!==generation)return;const f=flow(pp,m.url),turns=verifiedTurns(index,m,f),entries=assertClassification(cl,index,m,turns,f);const details=contextDetails(d,m,index,turns,f,entries,i);open.replaceWith(details);details.open=true}catch(e){open.disabled=false;row.append(el('p',e.message,'note'))}});row.append(open,link('会議録の該当発言',turnUrl(m,i+1,t[5],'line')));list.append(row)}}
 sel.value=pending?'unknown':third?'third':second?'second':'classified';sel.onchange=draw;draw()
 }catch(e){fail(e,g)}
}
