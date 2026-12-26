// Minimal uncompressed OPC package. Only plain text and HTTPS links.
const bytes=s=>new TextEncoder().encode(s)
function zip(files){
 let records=[],central=[],offset=0,size=0
 for(let [key,value] of Object.entries(files)){
  let data=bytes(value),name=bytes(key),crc=-1
  for(let b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  let head=new DataView(new ArrayBuffer(30))
  head.setUint32(0,0x04034b50,true);head.setUint16(4,20,true);head.setUint16(12,33,true)
  head.setUint32(14,~crc,true);head.setUint32(18,data.length,true);head.setUint32(22,data.length,true);head.setUint16(26,name.length,true)
  let entry=new DataView(new ArrayBuffer(46));entry.setUint32(0,0x02014b50,true);entry.setUint16(4,20,true)
  new Uint8Array(entry.buffer).set(new Uint8Array(head.buffer,4),6);entry.setUint32(42,offset,true)
  records.push(head,name,data);central.push(entry,name)
  size+=46+name.length;offset+=30+name.length+data.length
 }
 let end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);for(let p of [8,10])end.setUint16(p,central.length/2,true)
 end.setUint32(12,size,true);end.setUint32(16,offset,true)
 return new Blob([...records,...central,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})
}
export function word(doc){
 const esc=t=>t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 let root='http://schemas.openxmlformats.org/',rel=root+'officeDocument/2006/relationships',links=[],body=''
 let wrap=t=>'<Relationships xmlns="'+root+'package/2006/relationships">'+t+'</Relationships>'
 for(let e of doc.body.children){
  let title=/^H/.test(e.tagName),link=e.tagName==='A'&&e.protocol==='https:',id='r'+links.length
  if(link)links.push('<Relationship Id="'+id+'" Type="'+rel+'/hyperlink" Target="'+esc(e.href)+'" TargetMode="External"/>')
  let text='<w:r><w:rPr>'+(title?'<w:b/><w:sz w:val="30"/>':link?'<w:color w:val="005486"/><w:u w:val="single"/>':'')+'</w:rPr><w:t xml:space="preserve">'+esc(e.textContent+(link?' '+e.href:'')).replaceAll('\n','</w:t><w:br/><w:t xml:space="preserve">')+'</w:t></w:r>'
  body+='<w:p>'+(link?'<w:hyperlink r:id="'+id+'">'+text+'</w:hyperlink>':text)+'</w:p>'
 }
 return zip({'[Content_Types].xml':'<Types xmlns="'+root+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 '_rels/.rels':wrap('<Relationship Id="r1" Type="'+rel+'/officeDocument" Target="word/document.xml"/>'),
 'word/_rels/document.xml.rels':wrap(links.join('')),
 'word/document.xml':'<w:document xmlns:w="'+root+'wordprocessingml/2006/main" xmlns:r="'+rel+'"><w:body>'+body+'</w:body></w:document>'})
}
