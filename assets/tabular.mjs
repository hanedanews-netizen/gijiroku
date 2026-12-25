// Recover cells only from explicit separators in the published web transcript.
export function tabLayouts(pages){
 const results=[];let offset=0;
 for(const {number,text} of pages){
  const starts=[...text.matchAll(/^(?:発言\r?\n?順序|順序|件[ 　]*名|(?:組合議会|委員会)(?=\t議席番号)|受理年月日)\t/gm)];
  for(const [i,hit] of starts.entries()){
   const start=hit.index,stop=starts[i+1]?.index??text.length;
   const body=text.slice(start,stop).split(/[─━]{3,}/)[0],end=body.lastIndexOf('\t')+1;
   const cells=body.slice(0,end).split('\t').slice(0,-1).map(x=>x.trim());
   const key=cells[0]?.replace(/\s/g,'');if(!key||cells.length<4)continue;
   const pair=key==='件名',roster=key==='委員会'||key==='組合議会';
   const width=pair?2:key==='受理年月日'?6:3;
   const rows=[];let j=0;
   while(j<cells.length){
    if(roster&&/^[０-９0-9]+$/.test(cells[j])){rows.push(['',...cells.slice(j,j+2)]);j+=2}
    else if(width===6&&j>=12){rows.push([cells.slice(j).join('\t')]);break}
    else{rows.push(cells.slice(j,j+width));j+=width}
   }
   results.push({p:number,start:offset+start,end:offset+start+end,rows,width,pair,k:'web'});
  }
  offset+=text.length+2;
 }
 return results;
}
export function webTable(x){
 const t=document.createElement('table');t.className='mt-web';
 for(const [i,cells] of x.rows.entries()){
  const row=t.insertRow();
  for(const [j,value] of cells.entries()){
   const header=x.pair?j===0:i===0;
   const cell=document.createElement(header?'th':'td');
   if(header)cell.scope=x.pair?'row':'col';
   if(j===cells.length-1&&cells.length<x.width)cell.colSpan=x.width-cells.length+1;
   cell.textContent=value;row.append(cell);
  }
 }
 return t;
}
