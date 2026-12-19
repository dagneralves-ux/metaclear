'use strict';
function extraReader(format,tech,ranges,fields,found,unknown,result){
 return {format,tech,ranges,fields,found:[...found],unknown:[...unknown],notes:[],claims:{present:false,rows:[],signs:[],tools:[]},result}
}
function gif(a,write){
 const size=a.length,word=p=>a[p]+256*a[p+1],txt=(p,n)=>new TextDecoder().decode(a.subarray(p,p+n));
 const check=v=>{if(!v)throw Error('GIF danificado ou incompleto.')};
 check(['GIF87a','GIF89a'].includes(txt(0,6)));
 let p=13+(a[10]&128?6<<(a[10]&7):0),start=0,frames=0,done=false;
 const ranges=[],removed=new Map(),fields=[],unknown=new Set(),pieces=[],tech={res:word(6)+' × '+word(8)};
 function strip(s,k){removed.set(k,1+(removed.get(k)||0));if(write)pieces.push(a.subarray(start,s));start=p}
 function blocks(){let s='';while(p<size&&a[p]){let n=a[p++];if(s.length<500)s+=txt(p,n);p+=n}check(p<size);p++;return s.slice(0,500)}
 while(p<size){
  const s=p,t=a[p++];check(ranges.length+fields.length<100000);
  if(t===59){done=true;if(p<size){let e=p;p=size;strip(e,'Dados após a imagem')}break}
  if(t===44){p+=9;const flags=a[p-1];if(flags&128)p+=6<<(flags&7);p++;blocks();ranges.push([s,p]);frames++;continue}
  check(t===33);const kind=a[p++],id=txt(p+1,11),value=blocks();
  if(kind===254){fields.push(['Comentário',value]);strip(s,'Comentário')}
  else if(kind===255&&['XMP DataXMP','ICCRGBG1012'].includes(id)){
   if(id.startsWith('XMP')){fields.push(['XMP',value]);strip(s,'XMP')}else fields.push(['Perfil ICC','Preservado'])
  }else if(kind===249){if(a[s+3]&1)tech.alpha='Transparência GIF';ranges.push([s,p])}
  else if(kind===255&&['NETSCAPE2.0','ANIMEXTS1.0'].includes(id))ranges.push([s,p]);
  else unknown.add('Extensão GIF 0x'+kind.toString(16))
 }
 check(done&&frames);tech.frames=frames;
 let result=a;
 if(write&&pieces.length){pieces.push(a.subarray(start));result=new Uint8Array(pieces.reduce((n,x)=>n+x.length,0));let i=0;for(const x of pieces){result.set(x,i);i+=x.length}}
 return extraReader('GIF',tech,ranges,fields,removed,unknown,result)
}
// Matroska: keep all offsets stable, neutralize only descriptive elements.
function ebml(a,ext,write){
 const check=v=>{if(!v)throw Error('Estrutura Matroska/WebM incompatível. Original preservado.')};
 let budget=160000,scale=1e6,duration,doc,segment=false,video=false;
 const ranges=[],fields=[],found=new Map(),unknown=new Set(),tech={audioCount:0};
 const read=(p,n)=>{check(n<=8&&p+n<=a.length);let x=0;for(const b of a.subarray(p,p+n))x=x*256+b;return x};
 const txt=t=>new TextDecoder().decode(a.subarray(t.b,Math.min(t.e,t.b+500))).replace(/\0/g,'').trim();
 function vint(p,key){
  let mask=128,n=1;while(mask&&!(a[p]&mask)){mask>>=1;n++}
  check(mask&&n<=(key?4:8));let x=key?a[p]:a[p]&mask-1,open=!key&&x===mask-1;
  for(let j=1;j<n;j++){x=x*256+a[p+j];open=open&&a[p+j]===255}
  return [x,n,open]
 }
 function children(p,end){
  let list=[];while(p<end){
   check(--budget>0);
   const [k,w]=vint(p,true),[n,s,open]=vint(p+w,false),b=p+w+s;
   if(open)check(k===0x18538067);
   const e=open?end:b+n;check(e<=end&&e>=b);list.push({p,k,b,e});p=e
  }return list
 }
 function blank(t,label){
  if(label)found.set(label,(found.get(label)||0)+1);
  if(!write)return;
  const len=t.e-t.p;let w=1;while(len-1-w>=2**(7*w)-1)w++;
  const n=len-1-w;check(n>=0);a[t.p]=236;
  for(let i=0;i<w;i++)a[t.p+1+i]=Math.floor(n/256**(w-1-i))%256+(i?0:1<<(8-w));
  a.fill(0,t.p+1+w,t.e)
 }
 function tags(t,depth=0){
  if(depth>5)return;let name='Etiqueta';
  for(const v of children(t.b,t.e)){
   if(v.k===0x45a3)name=txt(v);
   if(v.k===0x4487&&fields.length<240)fields.push([name,txt(v)]);
   if([0x7373,0x67c8].includes(v.k))tags(v,depth+1)
  }
 }
 function walk(list,level,track){
  check(level<8);let dirty=false;
  for(const t of list){
   const {b,k,e}=t,val=()=>read(b,e-b);
   if(k===0x4282)doc=txt(t);
   else if(k===0x1f43b675)ranges.push([t.p,e]);
   else if(k===0x1254c367){tags(t);blank(t,'Etiquetas');dirty=true}
   else if(k===0x4dbb&&children(b,e).some(x=>x.k===0x53ab&&read(x.b,x.e-x.b)===0x1254c367)){blank(t,'Índice de etiquetas');dirty=true}
   else if([0x7ba9,0x4461,0x536e,0x7384,0x3c83ab,0x3e83bb].includes(k)){
    const label=k===0x4461?'Data UTC':k===0x7ba9?'Título':'Nome de faixa ou arquivo';
    fields.push([label,k===0x4461&&e-b===8?new Date(978307200000+Number(new DataView(a.subarray(b,e).buffer,a.subarray(b,e).byteOffset,8).getBigInt64(0))/1e6).toISOString():txt(t)]);
    blank(t,label);dirty=true
   }else if([0x5741,0x4d80].includes(k)){
    if(a.nonzero(b,e)){fields.push(['Software',txt(t)]);found.set('Software',(found.get('Software')||0)+1);if(write)a.fill(0,b,e);dirty=true}
   }else if(k===0x2ad7b1)scale=val();
   else if(k===0x4489){const v=a.subarray(b,e),view=new DataView(v.buffer,v.byteOffset,v.length);duration=e-b===4?view.getFloat32(0):view.getFloat64(0)}
   else if(k===0xae){
    const nodes=children(b,e),type=nodes.find(x=>x.k===0x83),id=type&&read(type.b,type.e-type.b);
    if(id===1)video=true;if(id===2)tech.audioCount++;
    if(walk(nodes,level+1,id))dirty=true
   }else if(k===0x86&&track===1)tech.codec=txt(t);
   else if(k===0x86&&track===2)tech.audio=txt(t);
   else if(k===0xb0&&track===1)tech.width=val();
   else if(k===0xba&&track===1)tech.height=val();
   else if(k===0x23e383&&track===1&&val())tech.fps=+(1e9/val()).toFixed(3);
   else if(k===0xb5&&track===2&&[4,8].includes(e-b)){
    const val=a.subarray(b,e),v=new DataView(val.buffer,val.byteOffset,val.length),rate=val.length===4?v.getFloat32(0):v.getFloat64(0);
    if(rate>0&&rate<1000000)tech.sampleRate=rate
   }
   else if(k===0x55ba)tech.hdr=({16:'PQ',18:'HLG'})[val()]||'SDR ou não identificado';
   else if(k===0x6d80)throw Error('Faixa codificada especial não suportada.');
   else if([0x1941a469,0x1043a770].includes(k))unknown.add('Capítulos ou anexos preservados');
   else if([0x1a45dfa3,0x18538067,0x1549a966,0x1654ae6b,0x114d9b74,0xe0,0xe1,0x55b0].includes(k)){
    if(k===0x18538067){check(!segment);segment=true}
    if(walk(children(b,e),level+1,track))dirty=true
   }
  }
  if(dirty)for(const t of list)if(t.k===191)blank(t);
  return dirty
 }
 walk(children(0,a.length),0);
 check(segment&&ranges.length&&video&&['matroska','webm'].includes(doc));
 if(tech.width&&tech.height)tech.res=tech.width+' × '+tech.height;
 if(duration>0&&duration*scale<1e16)tech.seconds=duration*scale/1e9;
 return extraReader(doc==='webm'?'WebM':'MKV',tech,ranges,fields,found,unknown,a)
}
