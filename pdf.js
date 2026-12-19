'use strict';
// Local, selectable PDF text. A Unicode mapping also covers characters outside WinAnsi.
function makePDF(lines,name){
 const enc=new TextEncoder(),chunks=[],offsets=[],pages=[],codes=new Map();
 let bytes=0,s='',y=0;
 const put=t=>{const b=typeof t==='string'?enc.encode(t):t;chunks.push(b);bytes+=b.length};
 function obj(id,t){offsets[id]=bytes;put(id+' 0 obj\n'+t+'\nendobj\n')}
 function stream(id,info,data){
  offsets[id]=bytes;put(id+' 0 obj\n<< '+info+' /Length '+data.length+' >>\nstream\n');put(data);put('\nendstream\nendobj\n')
 }
 const font=metaFont, toHex=n=>n.toString(16).padStart(4,'0');
 const clean=t=>Array.from(String(t).normalize('NFC').replace(/\s+/gu,' ').trim());
 const glyph=ch=>font.map[ch]||font.map['?'];
 const width=(ch,sz)=>glyph(ch)[1]*sz/1000;
 const navy='.05 .10 .18',blue='.05 .32 .65',slate='.28 .35 .45',sky='.4 .72 1';
 const rect=(x,top,w,h,c)=>s+=c+' rg '+x+' '+(842-top-h)+' '+w+' '+h+' re f\n';
 function text(v,x,top,sz,color){
  let hex='';
  for(const ch of clean(v)){const [g,w]=glyph(ch);codes.set(g,[font.map[ch]?ch:'?',w]);hex+=toHex(g)}
  s+=color+' rg BT /F '+sz+' Tf '+x+' '+(842-top)+' Td <'+hex+'> Tj ET\n'
 }
 function begin(){
  s='';rect(0,0,595,73,navy);rect(0,73,595,2,sky);
  s+='q 0.35 0 0 0.35 34 788 cm .29 .6 1 rg 0 0 100 100 re f '+navy+' rg 14 64 m 50 84 l 74 71 l 38 51 l h f 14 47 m 38 34 l 84 60 l 84 46 l 38 20 l 14 33 l h f 1 1 1 rg 75 88 m 78 77 l 90 73 l 78 69 l 75 58 l 71 69 l 60 73 l 71 77 l h f Q\n';
  text('MetaClear',80,44,20,'1 1 1');text('RELATÓRIO DE METADADOS',386,43,11,sky);
  rect(34,799,527,1,'.84 .88 .93');text('MetaClear 1.3    /    '+new Date().toLocaleDateString('pt-BR'),35,818,9,slate);
  text('Página '+(pages.length+1),489,818,9,slate);y=98
 }
 function next(){pages.push(s);begin()}
 function wrap(value,length,sz){
  const out=[];let line='',w=0;
  for(const ch of clean(value)){
   let cw=width(ch,sz);
   if(w+cw>length){const pos=line.lastIndexOf(' ');if(pos>line.length*.55){out.push(line.slice(0,pos));line=line.slice(pos+1);w=Array.from(line).reduce((v,c)=>v+width(c,sz),0)}else{out.push(line);line='';w=0}}
   line+=ch;w+=cw
  }
  out.push(line);return out
 }
 begin();
 for(const [kind,val] of lines){
  if(kind==='title'){
   const rows=wrap(val,498,12);if(y+rows.length*17+50>790)next();y+=6;
   rect(34,y,527,rows.length*17+11,'.90 .94 1');rect(34,y,3,rows.length*17+11,blue);
   for(const line of rows){text(line,46,y+18,12,blue);y+=17}y+=14;continue
  }
  let cols=val.split('   |   ');if(cols.length!==3){const split=val.indexOf(' · ');cols=split>0&&split<60?[val.slice(0,split),val.slice(split+3)]:[val]}
  const widths=cols.length===1?[527]:cols.length===2?[165,362]:[165,181,181];
  const rows=cols.map((v,i)=>wrap(v,widths[i]-18,10));
  const count=Math.max(...rows.map(r=>r.length));
  if(y+count*14+10>790&&count<43)next();
  for(let i=0;i<count;i++){
   if(y+20>790)next();
   let x=43;rows.forEach((r,j)=>{text(r[i]||'',x,y+14,10,j===0&&rows.length>1?slate:navy);x+=widths[j]});y+=14
  }
  y+=7;rect(34,y,527,.55,'.87 .9 .94')
 }
 pages.push(s);
 put('%PDF-1.7\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(8+i*2)+' 0 R').join(' ')+'] >>');
 obj(3,'<< /Type /Font /Subtype /Type0 /BaseFont /Inter-Regular /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 7 0 R >>');
 const mappings=[...codes].sort((a,b)=>a[0]-b[0]);
 obj(4,'<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Inter-Regular /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 5 0 R /CIDToGIDMap /Identity /W ['+mappings.map(([g,[,w]])=>g+' ['+w+']').join(' ')+'] >>');
 obj(5,'<< /Type /FontDescriptor /FontName /Inter-Regular /Flags 32 /FontBBox [-600 -400 1500 1200] /ItalicAngle 0 /Ascent 970 /Descent -242 /CapHeight 730 /StemV 80 /FontFile2 6 0 R >>');
 const raw=Uint8Array.from(atob(font.bytes),ch=>ch.charCodeAt(0));stream(6,'/Length1 '+raw.length,raw);
 let cmap='/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Inter-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
 for(let i=0;i<mappings.length;i+=80){
  const part=mappings.slice(i,i+80);cmap+=part.length+' beginbfchar\n';
  for(const [g,[ch]] of part)cmap+='<'+toHex(g)+'> <'+toHex(ch.charCodeAt(0))+'>\n';
  cmap+='endbfchar\n'
 }
 stream(7,'',enc.encode(cmap+'endcmap\nCMapName currentdict /CMap defineresource pop\nend end'));
 pages.forEach((page,i)=>{let n=8+i*2;obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 3 0 R >> >> /Contents '+(n+1)+' 0 R >>');stream(n+1,'',enc.encode(page))});
 const start=bytes;put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');offsets.slice(1).forEach(v=>put(String(v).padStart(10,'0')+' 00000 n \n'));
 put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF');
 downloadBlob(new Blob(chunks,{type:'application/pdf'}),name)
}
