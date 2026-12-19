'use strict';
// Bounded random access for BMFF files. Only metadata edits are materialized.
function videoSource(file){
 const reader=new FileReaderSync(),size=file.size,patches=[];
 let page=new Uint8Array(0),base=-1;
 function load(p,n){
  if(p<0||p+n>size)throw RangeError();
  if(base<0||p<base||p+n>base+page.length){
   base=p;page=new Uint8Array(reader.readAsArrayBuffer(file.slice(p,p+Math.max(n,131072))))
  }
  return page.subarray(p-base,p-base+n)
 }
 const value=(p,n)=>{let x=0;for(let v of load(p,n))x=x*256+v;return x};
 const view={getUint16:p=>value(p,2),getUint32:p=>value(p,4)};
 const patch=(p,e,data)=>{if(p<0||e>size||p>e||patches.length>200000)throw RangeError();if(e>p)patches.push({p,e,data})};
 const api={length:size,view,subarray:(p,e)=>load(p,Math.min(e,size)-p),
  nonzero(p,e){for(let i=p;i<e;i+=131072)if(load(i,Math.min(e-i,131072)).some(Boolean))return true;return false},
  fill(v,p,e){patch(p,e,null)},
  build(){
   let start=0,parts=[],blank;
   for(const {p,e,data} of patches.sort((x,y)=>x.p-y.p)){
    if(p<start)throw Error('Blocos sobrepostos.');
    if(start<p)parts.push(file.slice(start,p));
    if(data)parts.push(data);else{
     blank??=new Blob([new Uint8Array(1048576)]);
     for(let i=p;i<e;i+=blank.size)parts.push(blank.slice(0,Math.min(e-i,blank.size)))
    }start=e
   }
   if(start<size)parts.push(file.slice(start));
   return new Blob(parts,{type:file.type||'video/mp4'})
  }};
 return new Proxy(api,{get:(o,k)=>k in o?o[k]:load(Number(k),1)[0],set:(o,k,v)=>{patch(+k,+k+1,Uint8Array.of(v));return true}})
}
