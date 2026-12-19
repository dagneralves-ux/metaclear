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
const config={image:{max:20,mb:100,ext:'jpg jpeg png webp heic heif tif tiff gif avif',label:'imagens',formats:'JPG  ·  PNG  ·  WebP  ·  HEIC  ·  TIFF  ·  GIF  ·  AVIF'},video:{max:5,mb:1000,ext:'mp4 mov m4v webm mkv',label:'vídeos',formats:'MP4  ·  MOV  ·  M4V  ·  WebM  ·  MKV'}};
const queues={image:[],video:[]};
let mode='image',active=null;
const size=n=>n<1e6?Math.ceil(n/1000)+' KB':(n/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' MB';
const warn=t=>{$('notice').textContent=t;$('notice').hidden=!t};
function choose(m){
 mode=m;warn('');$('paste').hidden=m!=='image';const c=config[m];
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
 $('files').multiple=c.max>1;$('files').accept=c.ext.split(' ').map(x=>'.'+x).join(',');
 $('limit').textContent=m==='image'?'Até 20 imagens · 100 MB por arquivo':'Até 5 vídeos · 1 GB por arquivo';
 $('invite').textContent=m==='image'?'Arraste suas imagens aqui':'Arraste seus vídeos aqui';
 $('formats').textContent=c.formats;$('pick').lastElementChild.textContent='Escolher '+c.label;
 render();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('drop').animate?.([{opacity:.5,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:240})
}
const node=(type,text='',cl='')=>{let el=document.createElement(type);el.textContent=text;el.className=cl;return el};
function button(k,text,action,label){
 const b=node('button');b.innerHTML=icon(k);b.append(text);b.onclick=action;b.setAttribute('aria-label',label||text);return b
}
function dispose(item){
 if(active===item){item.worker?.terminate();item.stopProbe?.();active=null}
 if(item.url)URL.revokeObjectURL(item.url);
 if(item.thumb)URL.revokeObjectURL(item.thumb)
}
let viewing,zipWorker;
function save(url,name){
 const link=node('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove()
}
const prefs={image:{naming:'suffix',base:''},video:{naming:'suffix',base:''}};
function stop(it){
 if(it===active){it.worker?.terminate();it.stopProbe?.();active=null}
 if(it.task==='scan')it.error='Análise cancelada. Adicione o arquivo novamente para analisar.';
 it.task=null;it.worker=null
}
function probe(blob,it){
 return new Promise(resolve=>{
  const v=document.createElement('video'),url=URL.createObjectURL(blob);
  let done=false;
  function finish(ok){
   if(done)return;done=true;clearTimeout(timer);
   const res=v.videoWidth+' × '+v.videoHeight;
   v.removeAttribute('src');v.load();URL.revokeObjectURL(url);it.stopProbe=null;
   resolve({partial:!ok,res,text:ok?'Primeiro quadro · '+res:'Reprodução não confirmada neste navegador'})
  }
  const timer=setTimeout(()=>finish(false),6500);
  it.stopProbe=()=>finish(false);v.muted=true;v.preload='auto';v.playsInline=true;
  v.onloadeddata=()=>finish(v.videoWidth>0);v.onerror=()=>finish(false);v.src=url
 })
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('folder').onclick=$('moreFolder').onclick=e=>{e.stopPropagation();$('directory').click()};
$('directory').onchange=e=>{add([...e.target.files]);e.target.value=''};
$('all').onchange=e=>{queues[mode].forEach(x=>x.selected=e.target.checked);render()};
$('naming').onchange=e=>{prefs[mode].naming=e.target.value;render();if(!$('base').hidden)$('base').focus()};
$('base').oninput=e=>{prefs[mode].base=e.target.value;$('list').querySelectorAll('.row').forEach((el,i)=>{const t=el.querySelector('.target');if(t)t.textContent=outputName(queues[mode][i])})};
$('cancel').onclick=()=>{prefs[mode].run=null;for(const it of queues[mode])if(it.task)stop(it);render();next()};
$('finished').onclick=()=>{queues[mode]=queues[mode].filter(x=>{if(x.blob)dispose(x);return !x.blob});render()};
$('split').onclick=()=>{
 releaseScreen();if(viewing.type==='video')return syncPreview();
 const stage=$('screen'),slider=node('input'),box=node('div','','pair');
 slider.type='range';slider.min=0;slider.max=100;slider.value=50;slider.setAttribute('aria-label','Divisão entre original e cópia');
 for(const url of [viewing.thumb,viewing.url]){const im=node('img');im.src=url;box.append(im)}
 slider.oninput=()=>box.style.setProperty('--pos',slider.value+'%');
 stage.classList.add('split');stage.replaceChildren(box,slider);
 for(const k of ['original','copy','split'])$(k).setAttribute('aria-pressed',k==='split')
};
function show(it,copy){
 releaseScreen();viewing=it;
 $('split').hidden=!it.blob||it.decode?.partial||it.afterDecode?.partial;
 $('split').setAttribute('aria-pressed',false);
 $('screen').classList.remove('split');
 const v=node(it.type==='video'?'video':'img');
 $('original').setAttribute('aria-pressed',!copy);$('copy').setAttribute('aria-pressed',copy);
 $('copy').hidden=!it.blob;
 v.controls=true;v.playsInline=true;v.alt='Prévia';
 v.onerror=()=>{if(v.parentElement)$('screen').replaceChildren(node('p','Este navegador não exibe a prévia deste formato.'))};
 v.src=copy?it.url:it.thumb;$('screen').replaceChildren(v);
 if(!$('viewer').open)$('viewer').showModal()
}
$('viewer').onclose=()=>{viewing=null;releaseScreen()};
$('original').onclick=()=>show(viewing,false);$('copy').onclick=()=>show(viewing,true);$('exit').onclick=()=>$('viewer').close();
function render(){
 const q=queues[mode],n=q.length;document.querySelectorAll('[data-mode]').forEach(b=>{const c=queues[b.dataset.mode].length;b.dataset.total=c?String(c):''});
 $('welcome').hidden=!!n;$('work').hidden=!n;$('count').textContent=n+' / '+config[mode].max;$('add').hidden=n>=config[mode].max;
 $('list').replaceChildren();
 const grid=!!prefs[mode].grid;
 $('list').classList.toggle('grid13',grid);$('switchView').textContent=grid?'Lista':'Grade';
 $('auto').checked=!!prefs[mode].auto;
 $('removeDup').disabled=!q.some((x,i)=>x.digest&&q.findIndex(y=>x.digest===y.digest)<i);
 $('batchReport').disabled=q.some(x=>x.task);

 $('all').checked=q.every(x=>x.selected);$('all').indeterminate=!$('all').checked&&q.some(x=>x.selected);
 $('naming').value=prefs[mode].naming;$('base').value=prefs[mode].base;$('base').hidden=$('naming').value!=='batch';
 $('finished').disabled=!q.some(x=>x.blob);$('cancel').hidden=!q.some(x=>x.task);
 const volume=q.reduce((n,x)=>n+x.file.size,0);
 const estimate=Math.max(0,...q.map(x=>mode==='video'?12e6:3*x.file.size+(x.tech?.res?.split(' × ').reduce((s,n)=>s*+n,1)||0)*4));
 $('volume').textContent=q.filter(x=>x.selected).length+(q.filter(x=>x.selected).length===1?' selecionado · ':' selecionados · ')+size(volume)+' no lote · Área de trabalho estimada em '+size(estimate)+' + prévias e cópias';

 for(const it of q){
  const row=node('div','','row'),info=node('div','','details');
  const thumb=button(mode==='image'?'photo':'video','',()=>show(it,false),'Ampliar '+it.file.name);thumb.className='thumb';
  if(!it.error&&!it.task){
   it.thumb??=URL.createObjectURL(it.file);
   if(!['tif','tiff','heif','heic'].includes(it.ext)){
    const el=node(mode==='image'?'img':'video');el.alt='';el.muted=true;el.playsInline=true;el.preload='metadata';el.loading='lazy';
    el.onerror=()=>thumb.innerHTML=icon(mode==='image'?'photo':'video');el.src=it.thumb;thumb.replaceChildren(el)
   }
  }else thumb.disabled=true;
  const name=node('strong',it.file.name);name.title=it.file.name;info.append(name);
  info.append(node('p',[it.format||it.ext.toUpperCase(),size(it.file.size),...metrics(it.tech).map(x=>x[1])].join(' · ')));
  if(it.error)info.append(node('p',it.error,'error'));
  else if(it.task){
   it.message=node('p',it.stage||'Na fila…','busy');it.progress=node('progress');it.progress.max=100;it.progress.value=it.percent||0;
   info.append(it.message,it.progress)
  }else report(it,info);
  const actions=node('div','','rowbuttons');
  if(!it.error&&!it.task)actions.append(button(mode==='video'?'video':'scan','Prévia',()=>show(it,!!it.blob)));
  if(it.blob){
   const download=button('down','Baixar cópia',()=>save(it.url,outputName(it)));
   download.className='primary';actions.append(download)
  }
  actions.append(button('x','',()=>{const remove=()=>{if(q.includes(it)){dispose(it);q.splice(q.indexOf(it),1);warn('');render();next()}};
   if(row.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)row.animate([{opacity:1},{opacity:0,transform:'translateX(12px)'}],{duration:150}).finished.then(remove,remove);else remove()},'Retirar '+it.file.name));
  const select=node('input');select.type='checkbox';select.checked=it.selected;select.setAttribute('aria-label','Selecionar '+it.file.name);select.onchange=()=>{it.selected=select.checked;render()};
  if(it.task){thumb.classList.add('scanning');actions.append(button('x','Cancelar',()=>{stop(it);render();next()}))}
  if(it.blob||it.found?.length)info.append(node('p','','target'));
  row.append(select,thumb,info,actions);arrange(row,it,q.indexOf(it));$('list').append(row)
 }
 namesRefresh();
 const ready=q.filter(x=>x.selected&&canClean(x)),processing=q.some(it=>it.task),done=q.filter(it=>it.selected&&it.blob);
 $('run').disabled=processing;$('run').hidden=!processing&&!ready.length;
 $('zip').hidden=done.length<2||processing;
 $('summary').textContent=processing?'Processando no dispositivo…':ready.length?'O original será preservado.':done.length?done.length+' de '+n+' para baixar. Salve antes de sair.':'Análise concluída.'
}
$('zip').onclick=()=>{
 if(zipWorker)return;
 archiveFiles(queues[mode].filter(it=>it.selected&&it.blob))
};
function archiveFiles(batch){
 const used=new Set();
 if(batch.reduce((s,x)=>s+x.blob.size,0)>4000000000)return warn('O ZIP ultrapassa 4 GB. Selecione menos arquivos por vez.');
 $('stopZip').hidden=false;
 const items=batch.map(it=>{
  let name=outputName(it),i=2;
  while(used.has(name.toLowerCase()))name=outputName(it).replace(/\.[^.]+$/, '-'+(i++)+'.'+it.ext);
  used.add(name.toLowerCase());return {name,blob:it.blob}
 });
 const worker=zipWorker=new Worker('worker.js');$('zip').disabled=true;
 $('stopZip').onclick=()=>{finish();warn('ZIP cancelado. Cópias individuais mantidas.')};
 function finish(){$('stopZip').hidden=true;worker.terminate();zipWorker=null;$('zip').disabled=false;$('zip').textContent='Baixar ZIP'}
 worker.onerror=()=>{finish();warn('Falha ao montar o ZIP. As cópias individuais continuam disponíveis.')};
 worker.onmessage=({data})=>{
  if(data.percent!=null){$('zip').textContent='Criando ZIP · '+data.percent+'%';return}
  finish();if(data.error)return warn(data.error);
  const url=URL.createObjectURL(data.zip);save(url,'MetaClear-'+items.length+'-arquivos.zip');setTimeout(()=>URL.revokeObjectURL(url),60000)
 };
 worker.postMessage({items})
};
document.addEventListener('paste',e=>{
 if(document.querySelector('dialog[open]'))return;
 const images=Array.from(e.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'));
 if(images.length){e.preventDefault();add(images);warn('A área de transferência pode já ter removido dados. Para analisar o original, use Escolher imagens.')}
});
function canClean(it){return !it.task&&!it.error&&!it.blob&&it.found?.length}
function next(){
 if(active)return;
 const item=[...queues.image,...queues.video].find(x=>x.task);if(!item)return;
 active=item;const since=performance.now();
 async function done(data){
  if(active!==item)return;
  if(!data.error&&item.type==='video'){
   const test=await probe(data.blob||item.file,item);
   if(active!==item)return;
   if(data.blob){
    data.decode=item.decode;data.afterDecode=test;
    if(!item.decode.partial&&(test.partial||test.res!==item.decode.res))data={error:'Não foi possível confirmar a abertura da cópia.'};
   }else data.decode=test
  }
  if(data.blob&&data.decode?.partial&&data.afterDecode?.partial)data.notes.push('A verificação deste formato foi estrutural.');

  item.worker?.terminate();item.worker=null;active=null;item.task=null;Object.assign(item,data);
  if(item.blob)item.url=URL.createObjectURL(item.blob);
  render();finished13(item);next()
 }
 try{
  const worker=item.worker=new Worker('worker.js');
  worker.onmessage=({data})=>{
   if(data.percent==null)return done(data);
   item.stage=data.stage;item.percent=data.percent;
   if(item.progress){item.progress.value=data.percent;item.message.textContent=data.stage+' · '+data.percent+'%'+(item.type==='video'&&data.percent>4&&data.percent<99&&performance.now()-since>900?' · ~'+Math.ceil((performance.now()-since)/1000*(100-data.percent)/data.percent)+' s restantes':'')}
  };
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
  if(type!==mode)errors.push('A pasta contém imagens e vídeos. Confira as duas abas.');
  if(q.length>=c.max){errors.push('Limite atingido. Retire um arquivo para adicionar outro.');continue}
  if(!file.size||file.size>c.mb*1e6){errors.push('Arquivo vazio ou acima de '+c.mb+' MB.');continue}
  
  q.push({file,ext,task:'scan',type,selected:true})
 }
 warn([...new Set(errors)].join(' '));render();next()
}
$('files').onchange=e=>{add([...e.target.files]);e.target.value=''};
$('welcome').onclick=$('add').onclick=()=>$('files').click();
$('clear').onclick=()=>{prefs[mode].run=null;queues[mode].forEach(dispose);queues[mode]=[];warn('');render();next()};
$('run').onclick=()=>{prefs[mode].run=queues[mode].filter(x=>x.selected&&canClean(x));for(const it of prefs[mode].run){it.task='clean';it.percent=0;it.stage='Na fila'};render();next()};
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>choose(b.dataset.mode));
window.ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};
window.ondragleave=e=>{if(!e.relatedTarget)$('drop').classList.remove('over')};
window.ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');add([...e.dataTransfer.files])};
$('help').onclick=$('limits').onclick=()=>$('info').showModal();
$('close').onclick=()=>$('info').close();
document.querySelectorAll('article').forEach(x=>x.onpointermove=e=>{const r=x.getBoundingClientRect();x.style.setProperty('--x',e.clientX-r.left+'px');x.style.setProperty('--y',e.clientY-r.top+'px')});
init13();choose(new URLSearchParams(location.search).get('tab')==='video'?'video':'image');
