'use strict';
// Read manifest statements only. Does not authenticate a signer.
function credentials(){
 const rows=[],signs=new Set(),packets=new Map(),seen=new Set(),tools=new Set();
 let present=false,limited=false,bytes=0;
 function add(k,v){
  if(!v||typeof v!=='string')return;
  v=v.replace(/[\x00-\x1f]+/g,' ').trim().slice(0,440);
  if(!v||seen.has(k+' '+v)||rows.length>=100)return;
  seen.add(k+' '+v);rows.push([k,v]);
  if(k==='Gerador'||k==='Ferramenta')tools.add(v)
 }
 function evidence(v){
  if(typeof v!=='string')return;
  for(const m of v.matchAll(/(?:compositeWithTrainedAlgorithmicMedia|trainedAlgorithmicMedia|compositeSynthetic|algorithmicallyEnhanced|syntheticImage)/gi))signs.add(m[0]);
  for(const m of v.matchAll(/(?:created|generated|edited) (?:by|with) (?:Google Generative AI|Google AI|Gemini|Adobe Firefly|OpenAI|DALL[·-]E|Midjourney)/gi))signs.add(m[0])
 }
 function values(data,depth=0){
  if(!data||depth>12||typeof data!=='object')return;
  if(data.claim_generator_info){
   for(const item of [data.claim_generator_info].flat())add('Gerador',item?.name)
  }
  add('Gerador',data.claim_generator);
  add('Ação',data.action);add('Descrição',data.description);
  add('Tipo de origem',data.digitalSourceType);add('Ferramenta',data.softwareAgent?.name||data.softwareAgent);
  evidence(data.digitalSourceType);evidence(data.description);
  for(const v of Object.values(data))values(v,depth+1)
 }
 function cbor(a){
  let p=0,left=18000;
  function read(depth){
   if(p>=a.length||depth>18||--left<0)throw RangeError();
   const x=a[p++],type=x>>5,info=x&31;
   let n=info;
   if(info>=24&&info<=27){n=0;for(let i=0;i<2**(info-24);i++)n=256*n+a[p++]}
   if(type<2||type===7)return null;
   if(type===6)return read(depth+1);
   if(type===2||type===3){
    if(info===31||n>a.length-p)throw RangeError();
    const sub=a.subarray(p,p+n);p+=n;
    return type===3?new TextDecoder().decode(sub.subarray(0,1024)):null
   }
   let obj=type===4?[]:Object.create(null);
   for(let i=0;info===31||i<n;i++){
    if(info===31&&a[p]===255){p++;break}
    let k=read(depth+1);
    if(type===4)obj.push(k);else{const v=read(depth+1);if(typeof k==='string')obj[k]=v}
   }
   return obj
  }
  return read(0)
 }
 function inspect(a,kind){
  if(!a.length)return;
  const s=new TextDecoder('latin1').decode(a);
  if(kind==='xmp'){
   const match=s.match(/digitalSourceType[^<]{0,250}?(compositeWithTrainedAlgorithmicMedia|trainedAlgorithmicMedia|compositeSynthetic|algorithmicallyEnhanced|syntheticImage)/i);
   if(match){add('Origem XMP',match[1]);evidence(match[1])}
   return
  }
  if(!/c2pa|jumb|jumbf/i.test(s)&&kind!=='caBX')return;
  if(!/c2pa/i.test(s)&&kind!=='caBX')return;
  present=true;
  if(/jumd[\s\S]{0,24}c2pa/i.test(s))add('Rótulo JUMBF','c2pa');
  for(const m of s.matchAll(/cbor|json/g)){
   if(m.index<4)continue;
   const n=new DataView(a.buffer,a.byteOffset+m.index-4,4).getUint32(0);
   if(n<9||n>a.length-m.index+4)continue;
   const payload=a.subarray(m.index+4,m.index+n-4);
   try{values(m[0]==='cbor'?cbor(payload):JSON.parse(new TextDecoder().decode(payload)))}catch{limited=true}
  }
  const google=s.match(/Google C2PA Core Generator Library/i);if(google&&!tools.size)add('Gerador',google[0]);
  const action=s.match(/Created by Google Generative AI\.?/i);if(action)add('Descrição',action[0]);
  if(!rows.some(x=>x[0]==='Tipo de origem'))evidence(s)
 }
 function take(a,kind){
  if(bytes>=16777216){limited=true;return}
  const part=a.slice(0,16777216-bytes);bytes+=part.length;
  if(part.length<a.length)limited=true;
  if(kind==='app11'&&part[0]===74&&part[1]===80&&part.length>=16){
   const view=new DataView(part.buffer,part.byteOffset),slot=view.getUint16(2),seq=view.getUint32(4);
   if(!packets.has(slot))packets.set(slot,[]);
   packets.get(slot).push([seq,part.subarray(seq>1?(view.getUint32(8)===1?24:16):8)])
  }else inspect(part,kind)
 }
 function finish(){
  for(const list of packets.values()){
   const a=new Uint8Array(list.reduce((s,x)=>s+x[1].length,0));let i=0;
   for(const [,v] of list.sort((a,b)=>a[0]-b[0])){a.set(v,i);i+=v.length}
   inspect(a,'jumb')
  }
  return {present,limited,rows,signs:[...signs],tools:[...tools]}
 }
 return {take,finish}
}
