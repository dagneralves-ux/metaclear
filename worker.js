'use strict';
importScripts('engine.js','video.js','claims.js','audit.js','formats.js','check.js','classify.js');
let last=-1;
function progress(percent,stage){
 percent=Math.floor(percent);
 if(last!==percent){last=percent;postMessage({percent,stage})}
}
const step=1024*1024;
function compare(a,b,before,after,heic){
 const original=new Set(before.ranges.map(r=>r.join(':')));
 if(heic&&!after.ranges.every(r=>original.has(r.join(':')))||!heic&&after.ranges.length!==before.ranges.length)throw Error('Estrutura de mídia divergente.');
 const total=after.ranges.reduce((s,[p,e])=>s+e-p,0);
 let checked=0;
 for(let i=0;i<after.ranges.length;i++){
  const [p,e]=after.ranges[i],[old,end]=heic?[p,e]:before.ranges[i];
  if(e-p!==end-old)throw Error('Tamanho interno divergente.');
  for(let x=0;x<e-p;x+=step){
   const n=Math.min(step,e-p-x),left=a.subarray(old+x,old+x+n),right=b.subarray(p+x,p+x+n);
   for(let j=0;j<n;j++)if(left[j]!==right[j])throw Error('Conteúdo da mídia divergente. Download bloqueado.');
   checked+=n;progress(56+43*checked/total,'Comparando mídia')
  }
 }
 return checked
}
async function media(file,ext,clean){
 const video=['mov','mp4','m4v','webm','mkv'].includes(ext);
 if(video&&file.size>1e9||!video&&file.size>1e8)throw Error('Acima do limite de tamanho.');
 const digest=clean?undefined:await fingerprint(file);
 let src;
 if(video)src=videoSource(file);
 else{
  src=new Uint8Array(file.size);
  for(let i=0;i<file.size;i+=step){
   const part=new Uint8Array(await file.slice(i,i+step).arrayBuffer());
   src.set(part,i);progress(14+(clean?2:34)*(i+part.length)/file.size,'Lendo imagem')
  }
 }
 progress(clean?16:52,'Lendo metadados');
 const {format,found,notes}=processMedia(src,ext,false);
 if(video===['JPEG','PNG','TIFF','HEIC','WebP','AVIF','GIF'].includes(format))throw Error('Extensão incompatível.');
 progress(clean?24:76,'Conferindo estrutura');
 async function details(bytes,blob){
  const r=['GIF','WebM','MKV'].includes(format)?processMedia(bytes,ext):examine(bytes,format==='AVIF'?'HEIC':format);
  r.format=format;
  if(format==='PNG')await pngAudit(bytes,r);
  if(video)videoDetails(bytes,r);else r.decode=await decodeImage(blob,r);
  classify(r);return r
 }
 const before=await details(src,file);
 const answer={...(digest?{digest}:{}),decode:before.decode,format,found,notes,claims:before.claims,tech:before.tech,fields:before.fields,unknown:before.unknown};
 if(clean){
  progress(31,'Removendo metadados');
  const out=processMedia(src,ext,true).result;
  const copy=video?out.build():new Blob([out],{type:file.type||'application/octet-stream'});
  const final=video?videoSource(copy):out;
  if(video&&copy.size!==file.size)throw Error('Tamanho de vídeo divergente.');
  progress(45,'Relendo a cópia');
  if(processMedia(final,ext).found.length)throw Error('Restaram blocos removíveis. Download bloqueado.');
  const after=await details(final,copy);
  if(!video){
   if(before.decode.res!==after.decode.res||before.decode.alpha!==after.decode.alpha)throw Error('A prévia ou a transparência mudou. Cópia bloqueada.');
   answer.afterDecode=after.decode
  }
  if(JSON.stringify(before.tech)!==JSON.stringify(after.tech))throw Error('Os dados técnicos mudaram. Cópia bloqueada.');
  const checked=compare(video?videoSource(file):new Uint8Array(await file.arrayBuffer()),final,before,after,['HEIC','AVIF'].includes(format));
  Object.assign(answer,{blob:copy,checked,after:after.tech,afterClaims:after.claims,remaining:after.fields,unknown:after.unknown});
 }
 progress(100,'Concluído');postMessage(answer)
}
// Store-only ZIP: preserves media bytes. Reuse Blob slices, read CRC in chunks.
async function archive(items){
 const crcTable=Uint32Array.from({length:256},(_,v)=>{for(let j=0;j<8;j++)v=(v>>>1)^((v&1)?0xedb88320:0);return v});
 const total=items.reduce((s,v)=>s+v.blob.size,0),body=[],central=[];
 let offset=0,done=0,dir=0;
 function record(...fields){
  let buf=[];
  for(let f of fields){if(f instanceof Uint8Array)buf.push(...f);else{let x=Array.isArray(f)?f[0]:f;for(let j=0;j<(Array.isArray(f)?4:2);j++){buf.push(x&255);x>>>=8}}}
  return Uint8Array.from(buf)
 }
 const date=new Date(),dt=((date.getFullYear()-1980)<<9)|((date.getMonth()+1)<<5)|date.getDate(),tm=(date.getHours()<<11)|(date.getMinutes()<<5)|(date.getSeconds()>>1);
 for(const {name,blob} of items){
  const filename=new TextEncoder().encode(name);
  let crc=-1;
  for(let i=0;i<blob.size;i+=step){
   const data=new Uint8Array(await blob.slice(i,i+step).arrayBuffer());
   for(const x of data)crc=crcTable[(crc^x)&255]^(crc>>>8);
   done+=data.length;progress(100*done/total,'Montando ZIP')
  }
  const fields=[20,2048,0,tm,dt,[~crc],[blob.size],[blob.size],filename.length,0];
  const head=record([0x04034b50],...fields,filename);
  const entry=record([0x02014b50],20,...fields,0,0,0,[0],[offset],filename);
  central.push(entry);dir+=entry.length;body.push(head,blob);offset+=head.length+blob.size
 }
 postMessage({zip:new Blob([...body,...central,record([0x06054b50],0,0,items.length,items.length,[dir],[offset],0)],{type:'application/zip'})})
}
self.onmessage=async({data:{file,ext,clean,items}})=>{
 try{if(items)await archive(items);else await media(file,ext,clean)}
 catch(e){postMessage({error:e instanceof RangeError?'Arquivo incompleto ou incompatível.':e.message||'Leitura interrompida.'})}
}
