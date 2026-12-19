'use strict';
// Operates on an isolated copy. No network or filesystem writes.
function processMedia(a,ext,write=false){
 if(ext==='gif')return gif(a,write);
 if(['webm','mkv'].includes(ext))return ebml(a,ext,write);
 if(a.view&&a.length>=8&&String.fromCharCode(...a.subarray(4,8))==='ftyp'&&['heic','heix','hevc','hevx','mif1','avif','heim','heis','hevm','hevs'].includes(String.fromCharCode(...a.subarray(8,12))))throw Error('Formato incompatível.');
 if(a.view&&['II','MM','RI'].includes(String.fromCharCode(a[0],a[1]))||a.view&&[255,137].includes(a[0]))throw Error('Selecione o formato correto.');
 const d=a.view||new DataView(a.buffer,a.byteOffset,a.length), N=a.length, tags=new Map(), notes=new Set();
 const check=(test,msg='Estrutura inválida ou não suportada. Original preservado.')=>{if(!test)throw Error(msg)};
 const tag=k=>tags.set(k,(tags.get(k)||0)+1);
 const str=(p,n)=>String.fromCharCode(...a.subarray(p,p+n)),u=p=>d.getUint32(p),h=p=>d.getUint16(p);
 const put=(p,s)=>{for(let i=0;i<s.length;i++)a[p+i]=s.charCodeAt(i)};
 const zero=(p,e,name)=>{check(p>=0&&e<=N&&p<=e);if(a.nonzero?a.nonzero(p,e):a.subarray(p,e).some(Boolean)){tag(name);if(write)a.fill(0,p,e)}};
 const parts=[];let start=0,format='',result=a;
 function remove(p,e,label,replacement){
  check(p>=start&&p<e&&e<=N);tag(label);
  if(write){parts.push(a.subarray(start,p));if(replacement)parts.push(replacement)}
  start=e;
 }
 function join(){
  if(!write||!parts.length)return;
  parts.push(a.subarray(start));result=new Uint8Array(parts.reduce((n,v)=>n+v.length,0));let k=0;
  for(const v of parts){result.set(v,k);k+=v.length}
 }
 function exifFields(p,end){
  if(str(p,6)==='Exif\0\0')p+=6;
  const fields=new Set();
  if(end-p<8||!['II','MM'].includes(str(p,2)))return 'EXIF';
  const le=a[p]===73,off=p+d.getUint32(p+4,le);
  if(off+2>end)return 'EXIF';
  const names={271:'fabricante',272:'câmera',305:'software',306:'data',315:'autoria',270:'descrição',34853:'GPS',33432:'direitos autorais',34665:'dados de captura'};
  for(let i=off+2;i<off+2+12*d.getUint16(off,le)&&i+12<=end;i+=12){
   const name=names[d.getUint16(i,le)];if(name)fields.add(name)
  }
  return fields.size?'EXIF · '+[...fields].join(', '):'EXIF'
 }
 function orientation(p,end){
  if(str(p,6)==='Exif\0\0')p+=6;
  if(end-p<8||!['II','MM'].includes(str(p,2)))return 1;
  const le=a[p]===73,off=p+d.getUint32(p+4,le);
  if(off+2>end)return 1;
  for(let i=off+2;i<off+2+12*d.getUint16(off,le)&&i+12<=end;i+=12)
   if(d.getUint16(i,le)===274&&d.getUint16(i+2,le)===3){let v=d.getUint16(i+8,le);if(v>1&&v<=8)return v}
  return 1;
 }
 function exif(p,e,b,end){
  const v=orientation(b,end);let mini;
  if(v>1){
   notes.add('Orientação de exibição preservada.');
   let t=Uint8Array.of(77,77,0,42,0,0,0,8,0,1,1,18,0,3,0,0,0,1,0,v,0,0,0,0,0,0);
   if(format==='JPEG')mini=Uint8Array.of(255,225,0,34,69,120,105,102,0,0,...t);
   if(format==='WebP')mini=Uint8Array.of(69,88,73,70,26,0,0,0,...t);
   if(format==='PNG'){
    mini=Uint8Array.of(0,0,0,26,101,88,73,102,...t,0,0,0,0);
    let crc=-1;for(let i=4;i<34;i++){crc^=mini[i];for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
    new DataView(mini.buffer).setUint32(34,~crc)
   }
   if(e-p===mini.length&&mini.every((x,i)=>x===a[p+i]))return true;
  }
  remove(p,e,exifFields(b,end),mini);return !!mini
 }
 if(a[0]===255&&a[1]===216){
  format='JPEG';let p=2,scan=false,done=false;
  while(p<N){
   check(a[p]===255);while(a[p]===255)p++;
   const m=a[p++],s=p-2;
   if(m===217){done=true;if(p<N){check(!(a[p]===255&&a[p+1]===216),'JPEG com múltiplas imagens.');remove(p,N,'Dados após a imagem')}break}
   check(m!==0&&m!==216);if(m===1||m>=208&&m<=215)continue;
   let e=p+h(p),b=p+2;check(e>=b&&e<=N);
   if(m===225&&str(b,6)==='Exif\0\0')exif(s,e,b,e);
   else if(m===224&&str(b,5)==='JFIF\0'){if(e>b+14){let z=a.slice(s,b+14);z[2]=0;z[3]=16;z.fill(0,z.length-2);remove(s,e,'Miniatura',z)}}
   else if(m===226&&str(b,12)==='ICC_PROFILE\0')notes.add('Perfil de cor preservado.');
   else if(m===226&&str(b,4)==='MPF\0')throw Error('JPEG com múltiplas imagens ou mapa de ganho.');
   else if(m===238&&str(b,5)==='Adobe'){}
   else if(m===254||m>=224&&m<=239)remove(s,e,({225:'XMP / APP1',235:'JUMBF / APP11',237:'IPTC / Photoshop',254:'Comentário'})[m]||'Dados de aplicativo');
   p=e;if(m===218){scan=true;while(p<N){p=a.indexOf(255,p);check(p>=0);if(a[p+1]===0||a[p+1]>=208&&a[p+1]<=215)p+=2;else break}}
  }
  check(done&&scan);join()
 }else if(u(0)===0x89504e47&&u(4)===0x0d0a1a0a){
  format='PNG';let p=8,img=false,done=false;
  check(str(12,4)==='IHDR');
  while(p<N){
   const e=p+12+u(p),k=str(p+4,4);check(e<=N);
   if(k==='IDAT')img=true;
   if(k==='eXIf')exif(p,e,p+8,e-4);
   else if(['tEXt','iTXt','zTXt','tIME','caBX','dSIG','exIf','meTa'].includes(k))
    remove(p,e,({tIME:'Data de edição',caBX:'C2PA / JUMBF',dSIG:'Assinatura digital'})[k]||'Texto / XMP');
   else if(k==='iCCP')notes.add('Perfil de cor preservado.');
   p=e;if(k==='IEND'){done=true;if(p<N)remove(p,N,'Dados após a imagem');break}
  }check(done&&img);join()
 }else if(str(0,4)==='RIFF'&&str(8,4)==='WEBP'){
  format='WebP';let p=12,flag=0,o=false,img=false;
  check(d.getUint32(4,true)===N-8);
  while(p<N){
   const k=str(p,4),n=d.getUint32(p+4,true),e=p+8+n+(n%2);check(e<=N);
   if(k==='VP8X'){check(n>=10&&p===12);flag=p+8}
   if(['VP8 ','VP8L','ANMF'].includes(k))img=true;
   if(k==='EXIF')o=exif(p,e,p+8,p+8+n)||o;
   if(['XMP ','C2PA','JUMB','IPTC','LIST'].includes(k))remove(p,e,k.trim());
   if(k==='ICCP')notes.add('Perfil de cor preservado.');p=e
  }check(img);if(write&&flag)a[flag]=(a[flag]&~12)|(o?8:0);join();if(write)new DataView(result.buffer).setUint32(4,result.length-8,true)
 }else if(['II','MM'].includes(str(0,2))){
  format='TIFF';const le=a[0]===73,r=p=>d.getUint16(p,le),l=p=>d.getUint32(p,le),first=l(4);
  check(r(2)===42&&first>=8);
  let q=first,base=0,previous=0;const pages=[],visited=new Set();
  while(q){
  check(q>=8&&q<N&&!visited.has(q)&&visited.size<100);visited.add(q);
  let count=r(q);check(count<4096);const next=l(q+2+12*count);
  // Rebuild a classic TIFF page from its rendering tags and original compressed strips.
  const keep=new Set([256,257,258,259,262,266,273,274,277,278,279,282,283,284,290,291,292,293,296,297,301,317,318,319,320,322,323,324,325,332,334,336,338,339,340,341,347,529,530,531,532,34675]);
  const fields=new Map();
  for(let i=0;i<count;i++){
   let b=q+2+12*i,k=r(b),type=r(b+2),num=l(b+4);
   if(!keep.has(k)){check(![330,513,514,50706].includes(k),'TIFF com subimagens ou RAW não suportado.');tag(({34665:'EXIF',34853:'GPS',700:'XMP',33723:'IPTC',315:'Autor',306:'Data',305:'Software',52545:'C2PA'})[k]||'Outros campos TIFF');continue}
   let len=[0,1,1,2,4,8,1,1,2,4,8,4,8][type]*num,src=len<=4?b+8:l(b+8);
   check(!fields.has(k)&&len>0&&src+len<=N);
   fields.set(k,{b,type,num,len,src})
  }
  const offsets=fields.get(273)||fields.get(324),sizes=fields.get(279)||fields.get(325);
  check(fields.has(256)&&fields.has(257)&&offsets&&sizes&&offsets.num===sizes.num&&offsets.num<500000);
  const val=(f,i)=>{check([3,4].includes(f.type));return f.type===3?r(f.src+2*i):l(f.src+4*i)};
  if(fields.has(259))check([1,5,7,8,32773,32946].includes(val(fields.get(259),0)),'Compressão TIFF não suportada.');
  let pos=14+fields.size*12,blocks=[];
  for(const f of fields.values()){f.size=f===offsets?4*f.num:f.len;if(f.size>4){f.dst=pos;pos+=f.size+f.size%2}}
  for(let i=0;i<offsets.num;i++){let b=val(offsets,i),n=val(sizes,i);check(n>0&&b+n<=N&&pos+n<=N*1.2+65536);blocks.push([b,n,pos]);pos+=n+n%2}
  if(write){
   check(base+pos<=N*1.25+65536,'Estrutura TIFF incompatível.');
   result=new Uint8Array(pos);const v=new DataView(result.buffer),set=(p,n)=>v.setUint32(p,n,le);
   result.set(a.subarray(0,4));set(4,8);v.setUint16(8,fields.size,le);let b=10;
   for(const f of fields.values()){
    result.set(a.subarray(f.b,f.b+8),b);if(f.dst)set(b+8,f.dst+base);
    if(f===offsets){v.setUint16(b+2,4,le);blocks.forEach(([src,n,to],i)=>{set((f.dst||b+8)+i*4,to+base);result.set(a.subarray(src,src+n),to)})}
    else result.set(a.subarray(f.src,f.src+f.len),f.dst||b+8);
    b+=12
   }
   if(next)set(b,base+pos);
   pages.push(base?result.subarray(8):result);base+=pos-8;
  }
  q=next
  }
  if(write&&pages.length>1){result=new Uint8Array(base+8);let t=0;for(const page of pages){result.set(page,t);t+=page.length}}
 }else{
  let budget=200000;
  function boxes(p,end){
   let items=[];while(p<end){
    check(--budget>0&&p+8<=end);let size=u(p),k=str(p+4,4),b=p+8;
    if(size===1){check(u(b)===0);size=u(b+4);b+=8}else if(!size)size=end-p;
    check(p+size>=b&&p+size<=end);items.push({p,b,e:p+size,k});p+=size
   }return items
  }
  const top=boxes(0,N),ft=top.find(x=>x.k==='ftyp'),brand=ft?str(ft.b,4):'';
  const media=top.filter(x=>x.k==='mdat');check(media.length,'Arquivo sem mídia reconhecida.');
  const blank=(x,label)=>{tag(label);if(write){put(x.p+4,'free');a.fill(0,x.b,x.e)}};
  function common(x){
   let {k,b,e}=x;
   if(['free','skip','wide'].includes(k))zero(b,e,'Espaço reservado com dados');
   else if(k==='uuid'&&a.view&&!['be7acfcb97a942e89c71999491e3afac','d8fec3d61b0e483c92975828877ec481'].includes(Array.from(a.subarray(b,Math.min(b+16,e)),v=>v.toString(16).padStart(2,'0')).join(''))){notes.add('Bloco UUID desconhecido mantido para proteger a reprodução.')}
   else if(['uuid','jumb','xml ','XMP_','Exif','c2pa','JUMB'].includes(k))blank(x,k==='uuid'?'UUID / possíveis credenciais':'XMP / credenciais');
   else return false;return true
  }
  if(['avif','heic','heix','mif1','hevc','hevx','heim','heis','hevm','hevs'].includes(brand)){
   format=brand==='avif'||ext==='avif'?'AVIF':'HEIC';check(!top.some(x=>x.k==='moov'),'Sequência HEIC não suportada.');
   const meta=top.find(x=>x.k==='meta');check(meta);top.forEach(common);
   const list=boxes(meta.b+4,meta.e),find=k=>list.find(x=>x.k===k);
   const info=find('iinf'),loc=find('iloc'),ref=find('iref');check(info&&loc);
   list.forEach(common);
   const read=(p,n)=>{if(n===0)return 0;if(n===1)return a[p];if(n===2)return h(p);if(n===8&&u(p)===0)return u(p+4);check(n===4);return u(p)};
   function pack(box,p,n,rows){
    if(!write||!rows.some(r=>r.drop))return;
    let w=p+n,count=0;
    for(const row of rows)if(!row.drop){a.copyWithin(w,row.p,row.e);w+=row.e-row.p;count++}
    if(n===2)d.setUint16(p,count);if(n===4)d.setUint32(p,count);
    a.fill(0,w,box.e);check(box.b===box.p+8&&box.e-w>=8);d.setUint32(box.p,w-box.p);d.setUint32(w,box.e-w);put(w+4,'free')
   }
   const gone=new Set(),sz=a[info.b]?4:2,rows=boxes(info.b+4+sz,info.e);
   check(rows.length===read(info.b+4,sz));
   for(const row of rows){
    const b=row.b;check(row.k==='infe'&&[2,3].includes(a[b]));
    const w=a[b]===2?2:4,id=read(b+4,w),kind=str(b+6+w,4);
    if(['Exif','mime','uri ','jumb'].includes(kind)){
     if(kind==='mime')check(/xml|rdf|json|c2pa/i.test(str(b,Math.min(256,row.e-b))),'Bloco MIME HEIC desconhecido.');
     gone.add(id);row.drop=true;tag(kind==='Exif'?'EXIF':'XMP / dados anexos')
    }
   }
   let b=loc.b,ver=a[b],os=a[b+4]>>4,ls=a[b+4]&15,bs=a[b+5]>>4,ix=ver?a[b+5]&15:0,w=ver===2?4:2;
   check(ver<=2);let p=b+6+w,entries=[],ranges=[];
   for(let i=0,n=read(b+6,w);i<n;i++){
    let s=p,id=read(p,w);p+=w;let method=ver?h(p)&15:0;if(ver)p+=2;
    check(h(p)===0&&method<=1);p+=2;let base=read(p,bs);p+=bs;let cnt=h(p);p+=2;
    check(cnt>0&&cnt<65535);
    for(let j=0;j<cnt;j++){
     p+=ix;let off=base+read(p,os);p+=os;let len=read(p,ls);p+=ls;
     if(method){const data=find('idat');check(data&&off+len<=data.e-data.b);off+=data.b}
     else check(media.some(m=>off>=m.b&&off+len<=m.e));
     check(len>0&&p<=loc.e&&ranges.length<100000);ranges.push({off,end:off+len,drop:gone.has(id)})
    }entries.push({p:s,e:p,drop:gone.has(id)})
   }
   check(p===loc.e&&entries.filter(t=>t.drop).length===gone.size);
   ranges.sort((x,y)=>x.off-y.off);let end=0;
   for(const r of ranges){check(r.off>=end);end=r.end;if(write&&r.drop)a.fill(0,r.off,r.end)}
   const props=find('iprp');
   if(props&&gone.size)for(const prop of boxes(props.b,props.e).filter(z=>z.k==='ipma')){
    const t=prop.b,step=(a[t+3]&1)?2:1,width=a[t]?4:2;
    let j=t+8;
    for(let n=0;n<u(t+4);n++){
     const id=read(j,width);j+=width;
     const end=j+1+a[j]*step;check(end<=prop.e);
     check(!gone.has(id),'HEIC com propriedades ligadas aos metadados. Original preservado.');j=end
    }
   }
   if(ref){
    let rr=boxes(ref.b+4,ref.e),width=a[ref.b]?4:2;
    for(const t of rr){t.drop=gone.has(read(t.b,width));let n=h(t.b+width);check(t.b+width+2+n*width<=t.e);for(let i=0;i<n;i++)check(!gone.has(read(t.b+width+2+i*width,width)))}
    pack(ref,ref.b+4,0,rr)
   }
   pack(info,info.b+4,sz,rows);pack(loc,b+6,w,entries)
  }else{
   format=brand==='qt  '||!brand?'MOV':ext==='m4v'?'M4V':'MP4';
   check(top.filter(x=>x.k==='moov').length===1&&!top.some(x=>x.k==='moof'),'Vídeo fragmentado ou incompatível.');
   let video=false;
   function videoLabels({b,e,k}){
    const title=k==='udta'?'Dados do usuário':k==='meta'?'Metadados do contêiner':'Etiquetas';
    const buf=new TextDecoder('latin1').decode(a.subarray(b,Math.min(e,b+524288)));
    const keys=[[/©xyz|loci|location.ISO6709|gps /i,'localização'],[/©nam|quicktime.title/,'título'],[/©ART|©aut|quicktime.author/,'autoria'],[/©too|quicktime.software/,'software'],[/©day|creationdate/,'data'],[/xmpmeta/i,'XMP']];
    const names=keys.filter(t=>t[0].test(buf)).map(t=>t[1]);
    return names.length?title+' · '+names.join(', '):title
   }
   function walk(items,parent){
    for(const x of items){
     let {b,e,k}=x;
     if(common(x))continue;
     if(['udta','meta','ilst','Xtra','ID32','loci','gps ','©xyz','©nam','©too','©ART','©day','©cmt','©aut','©cpy'].includes(k)){
      blank(x,videoLabels(x));continue
     }
     if(['moov','trak','mdia','minf','stbl','edts'].includes(k)){
      check(({'moov':'file','trak':'moov','mdia':'trak','minf':'mdia','stbl':'minf','edts':'trak'})[k]===parent);
      walk(boxes(b,e),k)
     }else if(['mvhd','tkhd','mdhd'].includes(k)){
      let len=a[b]===1?16:8;check(a[b]<=1&&b+4+len<=e);zero(b+4,b+4+len,'Datas de criação e edição')
     }else if(k==='hdlr'&&parent==='mdia'){
      check(b+24<=e);let kind=str(b+8,4);check(['vide','soun','subt','sbtl','text','clcp','tmcd'].includes(kind),'Faixa de dados especial não suportada.');if(kind==='vide')video=true;else if(kind!=='soun')notes.add('Legendas ou timecode mantidos.');
      zero(b+24,e,'Nome da faixa')
     }else if(k==='stsd'){
      for(let entry of boxes(b+8,e)){
       check(!['encv','enca'].includes(entry.k),'Vídeo protegido não suportado.');
       if(['avc1','avc3','hvc1','hev1','mp4v','vp09','av01','jpeg','apch','apcn'].includes(entry.k)){
        check(entry.b+78<=entry.e);zero(entry.b+42,entry.b+74,'Nome do codificador')
       }
      }
     }
    }
   }
   walk(top,'file');check(video,'Nenhuma faixa de vídeo compatível.');
   notes.add('Faixas de áudio e vídeo preservadas. O tamanho pode ficar igual.')
  }
 }
 check(({JPEG:['jpg','jpeg'],PNG:['png'],WebP:['webp'],TIFF:['tif','tiff'],HEIC:['heic','heif'],AVIF:['avif'],MOV:['mov','mp4','m4v'],MP4:['mov','mp4','m4v'],M4V:['m4v']})[format].includes(ext),'O conteúdo não corresponde à extensão do arquivo.');
 return {format,found:[...tags],notes:[...notes],result}
}
