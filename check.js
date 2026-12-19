'use strict';
async function inflate(parts,limit,onBytes){
 if(typeof DecompressionStream==='undefined')throw Error('Sem suporte à descompressão');
 const stream=new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
 let bytes=0;
 try{while(true){const {done,value}=await stream.read();if(done)break;bytes+=value.length;if(bytes>limit)throw RangeError();onBytes?.(value)}}finally{stream.cancel().catch(()=>{})}
 return bytes
}
async function pngAudit(src,record){
 const view=new DataView(src.buffer,src.byteOffset),u=p=>view.getUint32(p),claims=credentials();
 let trns=false,p=8,metadata=0;const chunks=[],decoder=new TextDecoder();
 const crcTable=Uint32Array.from({length:256},(_,v)=>{for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0);return v});
 while(p<src.length){
  const n=u(p),k=String.fromCharCode(...src.subarray(p+4,p+8)),b=p+8,e=b+n;
  if(e+4>src.length)throw RangeError();
  let crc=-1;for(let i=p+4;i<e;i++)crc=crcTable[(crc^src[i])&255]^(crc>>>8);
  if((~crc>>>0)!==u(e))throw Error('PNG com bloco danificado ('+k+'). Original preservado.');
  if(k==='tRNS')trns=true;
  if(k==='IDAT')chunks.push(src.subarray(b,e));
  if(k==='iTXt'||k==='zTXt'){
   const sub=src.subarray(b,e);let q=sub.indexOf(0)+1;
   if(q&&(k==='zTXt'||sub[q]===1)){
    const key=decoder.decode(sub.subarray(0,q-1));
    try{
     if(k==='zTXt')q++;
     else{q+=2;for(let t=0;t<2;t++){q=sub.indexOf(0,q)+1;if(!q)throw RangeError()}}
     const pieces=[];metadata+=await inflate([sub.subarray(q)],8388608-metadata,v=>pieces.push(v));
     const data=new Uint8Array(await new Blob(pieces).arrayBuffer());
     record.fields=record.fields.filter(x=>x[0]!==key||x[1]!=='Texto comprimido');
     if(/xml|xmp/i.test(key)){
      claims.take(data,'xmp');
      const s=decoder.decode(data);
      for(const match of s.matchAll(/(?:\w+:)?(CreatorTool|Software|Creator|Make|Model|CreateDate|ModifyDate|GPSLatitude|GPSLongitude|Description|Author|title|DigitalSourceType)(?:=["']|>)([^"'<>]{1,350})/ig)){
       if(record.fields.length<240)record.fields.push(['XMP · '+match[1],match[2]])
      }
     }
     if(record.fields.length<240)record.fields.push([key+' · descomprimido',decoder.decode(data.subarray(0,450))])
    }catch{record.claims.limited=true;record.unknown.push('Texto comprimido não interpretado')}
   }
  }
  p=e+4;if(k==='IEND')break
 }
 const c=claims.finish();record.claims.signs=[...new Set([...record.claims.signs,...c.signs])];
 record.claims.rows.push(...c.rows);
 const channels=({0:1,2:3,3:1,4:2,6:4})[src[25]],bits=channels*src[24],width=u(16),height=u(20);
 const passes=src[28]?[[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]]:[[0,0,1,1]];
 let expected=0;
 for(const [x,y,dx,dy] of passes)if(width>x&&height>y)expected+=(1+Math.ceil(Math.ceil((width-x)/dx)*bits/8))*Math.ceil((height-y)/dy);
 if(!expected||expected>536870912)throw Error('Imagem muito grande para validar neste dispositivo.');
 if(typeof DecompressionStream==='undefined')record.unknown.push('Verificação de compressão limitada');
 else try{if(await inflate(chunks,expected)!==expected)throw RangeError()}catch{throw Error('PNG danificado. Os pixels não puderam ser descomprimidos.')}
 record.tech.alpha=[4,6].includes(src[25])||trns?'Canal ou máscara alfa':'Sem canal alfa'
}
async function decodeImage(blob,rec){
 if(!self.createImageBitmap||['TIFF','HEIC'].includes(rec.format))return {partial:true,text:'Decodificação indisponível para este formato'};
 const pixels=rec.tech.res?.split(' × ').reduce((n,v)=>n*Number(v),1);
 if(pixels>50000000)return {partial:true,text:'Abertura limitada por resolução'};
 let img;try{img=await createImageBitmap(blob)}
 catch{if(['AVIF','WebP'].includes(rec.format))return {partial:true,text:'Decodificação não confirmada pelo navegador'};throw Error('Falha ao decodificar a imagem. Verifique se o arquivo está íntegro.')}
 try{
  const res=img.width+' × '+img.height;
  let alpha='Não verificada';
  if(typeof OffscreenCanvas!=='undefined'&&img.width*img.height<=50000000){
   const canvas=new OffscreenCanvas(Math.min(1024,img.width),Math.min(512,img.height));
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   if(ctx){
    let empty=0,semi=0;
    for(let y=0;y<img.height;y+=canvas.height)for(let x=0;x<img.width;x+=canvas.width){
     const w=Math.min(canvas.width,img.width-x),h=Math.min(canvas.height,img.height-y);
     ctx.clearRect(0,0,w,h);
     ctx.drawImage(img,x,y,w,h,0,0,w,h);
     const data=ctx.getImageData(0,0,w,h).data;
     for(let i=3;i<data.length;i+=4){if(!data[i])empty++;else if(data[i]<255)semi++}
    }
    alpha=(empty+semi?empty+' transparentes · '+semi+' semitransparentes':'Opaca')+' (primeiro quadro)';
   }
  }
  return {res,alpha,text:'Abertura confirmada · '+res,partial:false}
 }finally{img.close()}
}
async function fingerprint(file){
 if(!crypto.subtle)return null;
 const sums=[];
 for(let i=0;i<file.size;i+=4194304){
  const data=await file.slice(i,i+4194304).arrayBuffer();
  sums.push(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
  progress(2+Math.min(1,(i+4194304)/file.size)*12,'Identificando duplicados')
 }
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await new Blob(sums).arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('')
}
function videoDetails(src,r){
 const t=r.tech;
 if(t.seconds>0)t.bitrate=Math.round(src.length*8/t.seconds/1000)+' kb/s';
 if(['WebM','MKV'].includes(r.format))return;
 let tracks=0;const u=src.view.getUint32,str=p=>String.fromCharCode(...src.subarray(p,p+4));
 function boxes(p,e){
  let list=[];while(p+8<=e&&list.length<50000){
   let n=u(p),k=str(p+4),b=p+8;if(n===1){n=u(b+4);b+=8}
   if(!n)n=e-p;if(p+n>e||p+n<b)break;
   list.push({b,e:p+n,k});p+=n
  }return list
 }
 function kids(o){return o?boxes(o.b,o.e):[]}
 function child(o,k){return kids(o).find(x=>x.k===k)}
 const moov=child({b:0,e:src.length},'moov');
 for(const tr of kids(moov).filter(x=>x.k==='trak')){
  const md=child(tr,'mdia'),hd=child(md,'hdlr');if(!hd)continue;
  if(str(hd.b+8)==='soun'){
   tracks++;
   const sd=child(child(child(tr,'mdia'),'minf'),'stbl'),audio=child(sd,'stsd');
   if(audio)for(const entry of boxes(audio.b+8,audio.e))if(entry.e-entry.b>=28){
    const hz=u(entry.b+24)>>>16;if(hz>=4000)t.sampleRate=hz
   }
  }
  if(str(hd.b+8)!=='vide')continue;
  const st=child(child(md,'minf'),'stbl'),sz=child(st,'stsz'),sd=child(st,'stsd'),time=child(md,'mdhd');
  if(sz&&time){
   const idx=time.b+(src[time.b]?20:12),scale=u(idx),duration=src[time.b]?u(idx+4)*4294967296+u(idx+8):u(idx+4);
   if(duration&&scale)t.fps=+(u(sz.b+8)*scale/duration).toFixed(3)
  }
  if(sd)for(const entry of boxes(sd.b+8,sd.e))for(const v of boxes(entry.b+78,entry.e)){
   if(v.k==='colr'&&v.e-v.b>=10&&['nclx','nclc'].includes(str(v.b)))t.hdr=({16:'PQ',18:'HLG'})[src.view.getUint16(v.b+6)]||'Sem sinalização PQ/HLG'
  }
 }
 t.audioCount=tracks
}
