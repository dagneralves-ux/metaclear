'use strict';
const $=id=>document.getElementById(id);
const shapes={
 lock:'M5 10H19V21H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 help:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3M12 17h.01',
 photo:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 16l5-5 5 5 3-3 5 5M16 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
 video:'M4 5h10q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM16 10l6-4v12l-6-4',
 plus:'M12 5v14M5 12h14',upload:'M12 16V3M7 8l5-5 5 5M3 15v3q0 3 3 3h12q3 0 3-3v-3',
 scan:'M3 8V5q0-2 2-2h3M16 3h3q2 0 2 2v3M21 16v3q0 2-2 2h-3M8 21H5q-2 0-2-2v-3M3 12h18',
 layers:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
 shield:'M12 2l9 4c0 10-3 13-9 16C6 19 3 16 3 6ZM8 12l3 3 5-6',
 arrow:'M6 18 18 6M6 6h12v12',x:'M6 6l12 12M6 18 18 6',
 spark:'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6M16 5h6',
 down:'M12 3v13M7 11l5 5 5-5M3 16v5h18v-5'
};
function icon(k){return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[k]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i));
const config={image:{max:5,mb:100,ext:'jpg jpeg png webp heic heif tif tiff',label:'imagens',formats:'JPG  ·  PNG  ·  WebP  ·  HEIC  ·  TIFF'},video:{max:1,mb:256,ext:'mp4 mov m4v',label:'vídeo',formats:'MP4  ·  MOV  ·  M4V'}};
const queues={image:[],video:[]};
let mode='image',active=null;
const size=n=>n<1e6?Math.ceil(n/1000)+' KB':(n/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' MB';
const warn=t=>{$('notice').textContent=t;$('notice').hidden=!t};
function choose(m){
 mode=m;warn('');const c=config[m];
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
 $('files').multiple=c.max>1;$('files').accept=c.ext.split(' ').map(x=>'.'+x).join(',');
 $('limit').textContent=m==='image'?'Até 5 imagens · 100 MB por arquivo':'1 vídeo · Até 256 MB';
 $('invite').textContent=m==='image'?'Arraste suas imagens aqui':'Arraste seu vídeo aqui';
 $('formats').textContent=c.formats;$('pick').lastElementChild.textContent='Escolher '+c.label;
 render();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('drop').animate?.([{opacity:.5,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:240})
}
const node=(type,text='',cl='')=>{let el=document.createElement(type);el.textContent=text;el.className=cl;return el};
function button(k,text,action,label){
 const b=node('button');b.innerHTML=icon(k);b.append(text);b.onclick=action;b.setAttribute('aria-label',label||text);return b
}
function dispose(item){
 if(active===item){item.worker.terminate();active=null}
 if(item.url)URL.revokeObjectURL(item.url);
 if(item.thumb)URL.revokeObjectURL(item.thumb)
}
function render(){
 const q=queues[mode],n=q.length;
 $('welcome').hidden=!!n;$('work').hidden=!n;$('count').textContent=n+' / '+config[mode].max;$('add').hidden=n>=config[mode].max;
 $('list').replaceChildren();
 for(const it of q){
  const row=node('div','','row'),thumb=node('div','','thumb'),info=node('div','','details');
  const placeholder=()=>thumb.innerHTML=icon(mode==='image'?'photo':'video');
  placeholder();
  if(it.format&&it.format!=='TIFF'&&it.format!=='HEIC'){
   it.thumb??=URL.createObjectURL(it.file);
   const el=node(mode==='image'?'img':'video');el.alt='';el.muted=true;el.playsInline=true;el.preload='metadata';el.onerror=placeholder;el.src=it.thumb;thumb.replaceChildren(el)
  }
  const name=node('strong',it.file.name);name.title=it.file.name;info.append(name);
  info.append(node('p',(it.format||it.ext.toUpperCase())+' · '+size(it.file.size)+(it.blob?' → '+size(it.blob.size):'')));
  if(it.error)info.append(node('p',it.error,'error'));
  else if(it.task)info.append(node('p',it.task==='scan'?'Analisando…':'Removendo e verificando…','busy'));
  else if(it.found.length){
   const box=node('details'),total=it.found.reduce((s,x)=>s+x[1],0),ul=node('ul');
   box.open=it.expanded??(n===1);box.ontoggle=()=>it.expanded=box.open;
   const summary=node('summary',total+(total===1?' bloco ':' blocos ')+(it.blob?'removido'+(total===1?'':'s'):'para remover'));
   box.append(summary,ul);
   for(const [label,c] of it.found)ul.append(node('li',label+(c>1?' × '+c:'')));
   info.append(box)
  }else info.append(node('p','Nenhum campo removível reconhecido.'));
  if(it.blob)info.append(node('p','Verificado · 0 blocos removíveis detectados','good'));
  for(const note of it.notes||[])info.append(node('p',note));
  row.append(thumb,info);
  if(it.blob){
   const save=button('down','Baixar cópia',()=>{const link=node('a');link.download=it.file.name.replace(/\.[^.]+$/,'-limpo.'+it.ext);link.href=it.url;document.body.append(link);link.click();link.remove()});
   save.className='primary';row.append(save)
  }
  row.append(button('x','',()=>{dispose(it);q.splice(q.indexOf(it),1);warn('');render();next()},'Retirar '+it.file.name));
  $('list').append(row)
 }
 const ready=q.filter(canClean),processing=q.some(it=>it.task);
 $('run').disabled=processing;$('run').hidden=!processing&&!ready.length;
 $('summary').textContent=processing?'Processando no dispositivo…':ready.length?'O original será preservado.':q.some(x=>x.blob)?'Baixe as cópias antes de sair.':'Análise concluída.'
}
function canClean(it){return !it.task&&!it.error&&!it.blob&&it.found?.length}
function next(){
 if(active)return;
 const item=[...queues.image,...queues.video].find(x=>x.task);if(!item)return;
 active=item;
 function done(data){
  if(active!==item)return;
  item.worker?.terminate();item.worker=null;active=null;item.task=null;Object.assign(item,data);
  if(item.blob)item.url=URL.createObjectURL(item.blob);
  render();next()
 }
 try{
  const worker=item.worker=new Worker('engine.js');
  worker.onmessage=e=>done(e.data);
  worker.onerror=()=>done({error:'Falha ao iniciar o analisador. Abra o aplicativo pelo GitHub Pages e recarregue.'});
  worker.postMessage({file:item.file,ext:item.ext,clean:item.task==='clean'})
 }catch{done({error:'Abra o aplicativo em um servidor web, como GitHub Pages.'})}
}
function add(files){
 const errors=[];let first=true;
 for(const file of files){
  const ext=file.name.split('.').pop().toLowerCase(),type=Object.keys(config).find(t=>config[t].ext.split(' ').includes(ext));
  if(!type){errors.push('Formato não aceito.');continue}
  if(first){choose(type);first=false}
  const c=config[type],q=queues[type];
  if(type!==mode){errors.push('Adicione imagens e vídeos separadamente.');continue}
  if(q.length>=c.max){errors.push('Limite atingido. Retire um arquivo para adicionar outro.');break}
  if(!file.size||file.size>c.mb*1e6){errors.push('Arquivo vazio ou acima de '+c.mb+' MB.');continue}
  if(q.some(it=>it.file.name===file.name&&it.file.size===file.size&&it.file.lastModified===file.lastModified)){errors.push('Arquivo já listado.');continue}
  q.push({file,ext,task:'scan'})
 }
 warn([...new Set(errors)].join(' '));render();next()
}
$('files').onchange=e=>{add([...e.target.files]);e.target.value=''};
$('welcome').onclick=$('add').onclick=()=>$('files').click();
$('clear').onclick=()=>{queues[mode].forEach(dispose);queues[mode]=[];warn('');render();next()};
$('run').onclick=()=>{for(const it of queues[mode].filter(canClean))it.task='clean';render();next()};
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>choose(b.dataset.mode));
window.ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};
window.ondragleave=e=>{if(!e.relatedTarget)$('drop').classList.remove('over')};
window.ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');add([...e.dataTransfer.files])};
$('help').onclick=$('limits').onclick=()=>$('info').showModal();
$('close').onclick=()=>$('info').close();
document.querySelectorAll('article').forEach(x=>x.onpointermove=e=>{const r=x.getBoundingClientRect();x.style.setProperty('--x',e.clientX-r.left+'px');x.style.setProperty('--y',e.clientY-r.top+'px')});
choose(mode);
