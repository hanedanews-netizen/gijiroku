// Reflow a single display span. Parsing, search and source offsets stay unchanged.
const boundary=/^(?:[○◯〇●◎◆◇■□△▲▽▼※●①-⑳【〔［≪]|[0-9０-９]+番[（( 　]|[OoＯ]議長|日程第|議事日程|議案第|報告第|陳情第|請願第|出席議員|欠席議員|説明員|第[０-９0-9一二三四五六七八九十]+[章節条款項号]|[０-９0-9]+[、．.]\s|[（(][0-9０-９一二三四五六七八九十]+[）)]|午[前後]\s*[０-９0-9]|(?:開議|閉会|開会|散会|再開|休憩)(?:\s|$)|[─―━]{1,}|[^、。\s]{0,16}(?:議長|議員|委員長|委員|教育長|事務局長|課長|部長|町長|村長|市長)[（(：:\s])/u;
const prose=/[ぁ-ん、]/u,grid=/\t|[ 　]{3,}|(?:\d|[０-９])\s{2,}[0-9０-９]/u;
export function readingFlow(text,speech=false){
 if(!text.includes('\n'))return text;
 const lines=text.split(/\r?\n/);
 let out=lines[0],prev=lines[0].trim();
 for(let i=1;i<lines.length;i++){
  const line=lines[i],next=line.trim();
  const join=prev&&next&&!/^[\t 　]/u.test(line)&&!/[。！？!?：:][」』】）)]*$/u.test(prev)
   &&(!boundary.test(next)||speech&&/(?:から|並びに|及び|追加|、|の|に基づく)$/u.test(prev)&&/^(?:午[前後]|[①-⑳]|第|日程第|議案第)/u.test(next))&&!grid.test(prev)&&!grid.test(next)
   &&!/^([─━―－-]+|[０-９0-9]+頁?$|【|〔|日程第|議事日程|出席議員|欠席議員)/u.test(prev)
   &&(speech||prev.length>=14&&prose.test(prev+next))
   &&(prev.length>=7||speech&&i===1&&prose.test(prev+next)||/[、，]$/u.test(prev));
  if(join)out=out.trimEnd()+(/[a-zA-Z]$/.test(prev)&&/^[a-zA-Z]/.test(next)?' ':'')+line;
  else out+='\n'+line;
  prev=next;
 }
 return out;
}
