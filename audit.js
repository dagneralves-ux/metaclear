'use strict';
// Separate reader. Walk media ranges independently from the removal routines.
function examine(a,format){
 const claims=credentials(),len=a.length, fields=[], unknown=new Set(), ranges=[], tech={}, decoder=new TextDecoder();
 const fail=()=>{throw Error('Não foi possível confirmar a estrutura da mídia.')};
 let budget=250000;
 function span(p,n){if(p<0||n<0||p+n>len||!Number.isSafeInteger(p+n))fail();return a.subarray(p,p+n)}
 function num(p,w=4,le=false){const v=span(p,w);let r=0;for(let i=0;i<w;i++)r=r*256+v[le?w-i-1:i];return r}
 const id=(p,w=4)=>String.fromCharCode(...span(p,w));
 function text(p,n){return decoder.decode(span(p,Math.min(4096,n))).replace(/[\x00-\x1f]+/g,' ').trim().slice(0,500)}
 function field(k,v){if(fields.length<240&&String(v).trim())fields.push([k,String(v).slice(0,500)])}
 function range(p,e){if(e<=p||e>len||ranges.length>600000)fail();ranges.push([p,e])}
 function res(w,h){if(w&&h&&!tech.res)tech.res=w+' × '+h}
 function xml(p,n){
  claims.take(span(p,Math.min(n,524288)),"xmp");
  const s=text(p,n);
  let seen=false;
  for(const m of s.matchAll(/(?:\w+:)?(CreatorTool|Software|Creator|Make|Model|CreateDate|ModifyDate|GPSLatitude|GPSLongitude|Description|Author|title|prompt)(?:=["']|>)([^"'<>]{1,350})/ig)){
   field('XMP · '+m[1],m[2]);seen=true
  }
  if(!seen)field('XMP',n+' bytes · XML')
 }
 const names={270:'Descrição',271:'Fabricante',272:'Modelo',274:'Orientação',305:'Software',306:'Data',315:'Autoria',33432:'Copyright',36867:'Captura',36868:'Digitalização',37510:'Comentário',42033:'Série',42036:'Lente',42037:'Série da lente',34855:'ISO',33434:'Exposição',33437:'Abertura',700:'XMP',33723:'IPTC',52545:'C2PA'};
 function iptc(p,end){
  const labels={5:'Nome',15:'Categoria',25:'Palavra-chave',40:'Instruções',55:'Data',65:'Software',80:'Autor',90:'Cidade',95:'Estado',101:'País',105:'Título',110:'Crédito',115:'Origem',116:'Copyright',120:'Legenda',122:'Redator'};
  let seen=false;
  while(p+5<=end&&fields.length<240){
   if(a[p]!==28||a[p+1]!==2){p++;continue}
   const key=a[p+2],size=num(p+3,2);
   if(size>=32768||p+5+size>end){p++;continue}
   if(labels[key]){field('IPTC · '+labels[key],text(p+5,size));seen=true}
   p+=5+size
  }
  if(!seen)field('IPTC / Photoshop','Bloco binário')
 }
 function tiff(base,end,full=false){
  if(end-base<8||!['II','MM'].includes(id(base,2))){if(full)fail();else return}
  const le=id(base,2)==='II',r=(p,n=4)=>{if(p<base||p+n>end)fail();return num(p,n,le)},seen=new Set();
  function visit(q,type,depth){
   if(depth>5||seen.has(q))return;seen.add(q);
   const c=r(q,2);if(c>4096)fail();const map=new Map();
   for(let i=0;i<c;i++){
    if(--budget<0)fail();
    const off=q+2+12*i,k=r(off,2),t=r(off+2,2),n=r(off+4),w=[0,1,1,2,4,8,1,1,2,4,8,4,8][t];
    if(!w||!n)continue;
    const size=n*w,p=size>4?base+r(off+8):off+8;
    if(p+size>end)continue;
    const val=j=>t===5||t===10?Number((r(p+j*w)/Math.max(1,r(p+j*w+4))).toFixed(6)):r(p+j*w,w);
    map.set(k,{n,val});
    if([34665,34853,40965].includes(k)){visit(base+r(p),k===34853?'GPS':'EXIF',depth+1);continue}
    const label=type==='GPS'?({1:'Latitude · hemisfério',2:'Latitude',3:'Longitude · hemisfério',4:'Longitude',6:'Altitude',29:'Data GPS'})[k]||'GPS '+k:names[k];
    if(k===52545)claims.take(span(p,Math.min(size,16777216)),'jumb');
    if(k===33723)iptc(p,p+size);
    else if(k===34675)field('Perfil ICC','Perfil de cor incorporado');
    else if(k===700)xml(p,size);
    else if(label){
     let v=t===2||k===37510?text(p,size):[1,3,4,5].includes(t)&&n<=8?Array.from({length:n},(_,j)=>val(j)).join(' · '):size+' bytes';
     field(label,v)
    }else if(!full&&!([256,257,282,283,296,40962,40963,40961,36864].includes(k)))field(type+' 0x'+k.toString(16),t===2?text(p,size):size+' bytes')
   }
   if(full&&type==='TIFF'){
    res(map.get(256)?.val(0),map.get(257)?.val(0));
    const b=map.get(273)||map.get(324),n=map.get(279)||map.get(325);
    if(!b||!n||b.n!==n.n||b.n>500000)fail();
    for(let j=0;j<b.n;j++){const p=b.val(j);range(p,p+n.val(j))}
    tech.pages=(tech.pages||0)+1;
    return r(q+2+12*c)
   }
  }
  let q=r(base+4);
  if(full){while(q){if(seen.has(q))fail();q=visit(q,'TIFF',0)}}
  else if(q)visit(base+q,'EXIF',0)
 }
 function exif(p,e){try{tiff(id(p,Math.min(4,e-p))==='Exif'?p+6:p,e)}catch{field('EXIF','Valores não legíveis')}}
 if(format==='JPEG'){
  let p=2;
  while(p<len-1){
   if(--budget<0||a[p]!==255)fail();while(a[p]===255)p++;
   const m=a[p++];if(m===217)break;if(m===1||m>=208&&m<216)continue;
   const b=p+2,e=p+num(p,2);if(e<b||e>len)fail();
   if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m))res(num(b+3,2),num(b+1,2));
   if(m===225){if(e-b>=4&&id(b)==='Exif')exif(b,e);else xml(b,e-b)}
   if(m===254)field('Comentário',text(b,e-b));
   if(m===237)iptc(b,e);
   if(m===226&&e-b>=12&&id(b,11)==='ICC_PROFILE')field('Perfil ICC','Perfil de cor incorporado');
   if(m===235)claims.take(span(b,e-b),'app11');
   if(m===235)field('APP11 / JUMBF',e-b+' bytes');
   p=e;
   if(m===218){
    while(p<len){p=a.indexOf(255,p);if(p<0)fail();let t=a[p+1];if(!t||t>=208&&t<=215)p+=2;else break}
    range(b,p)
   }
  }
 }else if(format==='PNG'||format==='WebP'){
  const png=format==='PNG';let p=png?8:12;
  while(p<len){
   if(--budget<0)fail();const k=id(p+(png?4:0)),n=num(p+(png?0:4),4,!png),b=p+8,e=b+n;
   if(e>len)fail();
   if(['caBX','C2PA','JUMB'].includes(k))claims.take(span(b,Math.min(n,16777216)),k);
   if(k==='ICCP'||k==='iCCP')field('Perfil ICC','Perfil de cor incorporado');
   if(k==='IHDR')res(num(b),num(b+4));
   if(k==='VP8X')res(num(b+4,3,true)+1,num(b+7,3,true)+1);
   if(k==='VP8 ')res(num(b+6,2,true)&16383,num(b+8,2,true)&16383);
   if(k==='VP8L'){let v=num(b+1,4,true);res(1+(v&16383),1+((v>>>14)&16383))}
   if(['IDAT','fdAT','VP8 ','VP8L','ANMF','ALPH'].includes(k)&&n)range(b,e);
   if(['eXIf','EXIF'].includes(k))exif(b,e);
   if(k==='XMP ')xml(b,n);
   if(['iTXt','tEXt','zTXt'].includes(k)){
    let v=span(b,Math.min(128,n)).indexOf(0);if(v<0)v=0;
    const key=text(b,v);if(key.includes('XML'))xml(b,n);
    else field(key||k,k==='zTXt'||k==='iTXt'&&a[b+v+1]===1?'Texto comprimido':text(b+v+1,Math.max(0,n-v-1)))
   }
   if(k==='tIME'&&n===7)field('Data',[num(b,2),...span(b+2,5)].join(' · '));
   if(!'IHDR PLTE IDAT IEND acTL fcTL fdAT iCCP gAMA sRGB tRNS cHRM pHYs bKGD sBIT hIST cICP mDCv cLLi VP8X VP8L VP8  ANIM ANMF ALPH ICCP eXIf EXIF iTXt tEXt zTXt tIME XMP  caBX C2PA JUMB IPTC LIST dSIG'.split(' ').includes(k)&&!['VP8 ','XMP '].includes(k))unknown.add(k);
   p=e+(png?4:n%2);if(k==='IEND')break
  }
 }else if(format==='TIFF')tiff(0,len,true);
 else{
  function walk(p,end,depth=0,parent=''){
   if(depth>12)fail();
   while(p<end){
    if(--budget<0||end-p<8)fail();
    let n=num(p),k=id(p+4),b=p+8;
    if(n===1){n=num(b,8);b+=8}if(!n)n=end-p;
    const e=p+n;if(e>end||e<b)fail();
    if(['uuid','c2pa','jumb','JUMB'].includes(k))claims.take(span(b,Math.min(16777216,e-b)),k);
    if(k==='mdat'&&format!=='HEIC')range(b,e);
    else if(['moov','mdia','trak','minf','stbl','iprp','ipco'].includes(k))walk(b,e,depth+1,k);
    else if(k==='meta'&&format==='HEIC')walk(b+4,e,depth+1,k);
    else if(k==='ispe'&&format==='HEIC')res(num(b+4),num(b+8));
    else if(k==='iloc'&&format==='HEIC'){
     let j=b+6,version=a[b],w=version===2?4:2;
     function take(m){let x=num(j,m);j+=m;if(j>e)fail();return x}
     const count=take(w);
     for(let i=0;i<count;i++){
      take(w);let method=version?take(2)&15:0;take(2);let base=take(a[b+5]>>4);
      for(let m=take(2);m;m--){
       if(version)take(a[b+5]&15);
       const start=base+take(a[b+4]>>4),size=take(a[b+4]&15);
       if(!method){
        range(start,start+size);
        if(size>12&&size<16777216){
         const off=num(start);
         if(off<size-12&&['II','MM'].includes(id(start+4+off,2)))exif(start+4+off,start+size);
         else if(id(start,1)==='<')xml(start,size);
        }
       }
      }
     }
    }else if(k==='idat'&&format==='HEIC')range(b,e);
    else if(k==='mvhd'||k==='tkhd'||k==='mdhd'){
     let w=a[b]?8:4;
     for(let i=0;i<2;i++){
      const s=num(b+4+w*i,w);
      if(s&&s<8e12)field((i?'Edição':'Criação')+' · '+k,new Date((s-2082844800)*1000).toISOString())
     }
     if(k==='mvhd'){let hz=num(b+4+2*w),duration=num(b+8+2*w,w);if(hz&&duration/hz<1e7)tech.seconds=duration/hz}
    }else if(k==='hdlr'&&parent==='mdia'){field('Nome da faixa',text(b+24,e-b-24));}
    else if(k==='stsd')walk(b+8,e,depth+1,k);
    else if(parent==='stsd'){
     const codec=({avc1:'H.264',avc3:'H.264',hvc1:'HEVC',hev1:'HEVC',av01:'AV1',vp09:'VP9',mp4v:'MPEG-4',jpeg:'JPEG',apch:'ProRes',apcn:'ProRes'})[k];
     if(codec){tech.codec=codec+' ('+k+')';res(num(b+24,2),num(b+26,2));field('Codificador',text(b+43,Math.min(a[b+42],31)))}
     else if(['mp4a','alac','ac-3','Opus'].includes(k))tech.audio=k==='mp4a'?'MPEG-4 Audio':k;
     else if(!tech.codec)tech.codec=k
    }else if(['udta','meta','ilst'].includes(k)){
     try{walk(b+(k==='meta'?4:0),e,depth+1,k)}catch{field('Bloco '+k,(e-b)+' bytes')}
    }else if(['ilst','udta'].includes(parent)){
     const key=({'©nam':'Título','©too':'Software','©ART':'Artista','©day':'Data','©xyz':'Localização','©cmt':'Comentário','©aut':'Autoria',loci:'Localização',cprt:'Copyright'})[k]||k;
     if(k==='loci'&&e-b>=20){
      let s=b+6;while(s<e&&a[s])s++;s+=2;
      if(s+8<=e)field(key,((num(s+4)|0)/65536).toFixed(5)+', '+((num(s)|0)/65536).toFixed(5))
     }else if(k==='covr')field('Capa',e-b+' bytes');
     else field(key,text(e-b>=16&&id(b+4)==='data'?b+16:Math.min(b+4,e),e-b>=16&&id(b+4)==='data'?e-b-16:Math.max(0,e-b-4)))
    }else if(k==='uuid')field('UUID',e-b+' bytes');
    else if(!parent&&!['ftyp','free','skip','wide','mdat','pdin','sidx','styp','mfra','moof','jumb','XMP_','xml ','JUMB','c2pa'].includes(k))unknown.add(k)
    p=e
   }
  }walk(0,len)
 }
 if(!ranges.length)fail();
 return {claims:claims.finish(),tech,fields,unknown:[...unknown].slice(0,20),ranges}
}
