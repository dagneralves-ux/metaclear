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
const config={image:{max:20,mb:100,ext:'jpg jpeg png webp heic heif tif tiff',label:'imagens',formats:'JPG  ·  PNG  ·  WebP  ·  HEIC  ·  TIFF'},video:{max:1,mb:1000,ext:'mp4 mov m4v',label:'vídeo',formats:'MP4  ·  MOV  ·  M4V'}};
const queues={image:[],video:[]};
let mode='image',active=null;
const size=n=>n<1e6?Math.ceil(n/1000)+' KB':(n/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' MB';
const warn=t=>{$('notice').textContent=t;$('notice').hidden=!t};
function choose(m){
 mode=m;warn('');$('paste').hidden=m!=='image';const c=config[m];
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
 $('files').multiple=c.max>1;$('files').accept=c.ext.split(' ').map(x=>'.'+x).join(',');
 $('limit').textContent=m==='image'?'Até 20 imagens · 100 MB por arquivo':'1 vídeo · Até 1 GB';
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
let viewing,zipWorker;
function save(url,name){
 const link=node('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove()
}
const outputName=it=>it.file.name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_').slice(0,170)+'-limpo.'+it.ext;
function show(it,copy){
 viewing=it;
 const v=node(it.type==='video'?'video':'img');
 $('original').setAttribute('aria-pressed',!copy);$('copy').setAttribute('aria-pressed',copy);
 $('copy').hidden=!it.blob;
 v.controls=true;v.playsInline=true;v.alt='Prévia';
 v.onerror=()=>{if(v.parentElement)$('screen').replaceChildren(node('p','Este navegador não exibe a prévia deste formato.'))};
 v.src=copy?it.url:it.thumb;$('screen').replaceChildren(v);
 if(!$('viewer').open)$('viewer').showModal()
}
$('viewer').onclose=()=>{viewing=null;$('screen').replaceChildren()};
$('original').onclick=()=>show(viewing,false);$('copy').onclick=()=>show(viewing,true);$('exit').onclick=()=>$('viewer').close();
function metrics(t){
 if(!t)return [];
 return [['Resolução',t.res],['Duração',t.seconds!=null?new Date(t.seconds*1000).toISOString().slice(11,19):null],['Codec',t.codec],['Áudio',t.audio],['Páginas',t.pages]].filter(x=>x[1])
}
function risk(it){return Boolean(it.unknown?.length||it.claims?.limited||it.remaining?.some(x=>x[0]!=='Orientação')||it.afterClaims?.present||it.afterClaims?.signs.length||it.notes?.some(x=>x.includes('desconhecido')||x.includes('timecode')))}
function section(where,label,rows,open=false){
 if(!rows.length)return;
 const box=node('details'),table=node('dl');box.open=open;
 box.append(node('summary',label+' · '+rows.length),table);
 for(const [k,v] of rows)table.append(node('dt',k),node('dd',v));
 where.append(box)
}
function report(it,info){
 const c=it.claims,has=it.blob,partial=risk(it);
 const total=it.found.reduce((s,v)=>s+v[1],0);
 if(has)info.append(node('p',partial?'Limpeza parcial · revise o relatório':'Cópia verificada · '+total+(total===1?' bloco removido':' blocos removidos'),partial?'caution':'good'));
 else if(!total)info.append(node('p',partial?'Sem blocos removíveis · há dados a revisar':'Nenhum bloco removível reconhecido.'));
 if(c.signs.length||c.present||c.rows.length){
  const badge=node('div','', 'claim');
  badge.append(node('strong',(has?'Original · ':'')+(c.signs.length?c.signs.length+(c.signs.length===1?' indício de IA nos metadados':' indícios de IA nos metadados'):c.present?'Credenciais C2PA encontradas':'Dados de procedência')));
  if(c.tools.length)badge.append(node('p',c.tools.join(' · ')));
  if(c.signs.length)badge.append(node('p',c.signs.join(' · ')));
  if(has)badge.append(node('p','Cópia · '+(it.afterClaims.present?'C2PA ainda presente':'C2PA não detectado')+' · '+it.afterClaims.signs.length+' indício(s) de IA nos campos lidos'));
  info.append(badge)
 }else if(!it.blob){
  info.append(node('p',c.limited?'Leitura de procedência limitada.':'Sem indícios de IA nos campos lidos.'))
 }
 const panel=node('details','','report');
 panel.open=it.expanded??false;panel.ontoggle=()=>it.expanded=panel.open;
 panel.append(node('summary',has?'Comparar antes e depois':'Ver relatório · '+total+(total===1?' bloco removível':' blocos removíveis')));
 if(has){
  const table=node('div','','comparison');
  const line=(a,b,c)=>table.append(node('span',a),node('span',b),node('span',c));
  line('Verificação','Original','Cópia');line('Tamanho',size(it.file.size),size(it.blob.size));
  line('Blocos removíveis',total,0);
  if(c.present||it.afterClaims.present)line('C2PA',c.present?'Presente':'—',it.afterClaims.present?'Presente':'Não detectado');
  line('Indícios de IA',c.signs.length,it.afterClaims.signs.length);
  for(const [i,[k,v]] of metrics(it.tech).entries())line(k,v,metrics(it.after)[i]?.[1]||'—');
  panel.append(table,node('p','Conteúdo de mídia conferido · '+size(it.checked)+' idênticos nos blocos comparados.','good'))
 }
 const suffix=has?' no original':'';
 section(panel,'Procedência'+suffix,[...(c.present?[['C2PA','Presente · assinatura não verificada']]:[]),...c.rows,...c.signs.map(x=>['Indício de IA',x])],true);
 section(panel,'Campos lidos'+suffix,it.fields,true);
 section(panel,has?'Blocos removidos':'Blocos para remover',it.found,true);
 if(has)section(panel,'Campos lidos na cópia',it.remaining,true);
 const dim=it.tech.res?.split(' × ').map(Number);
 section(panel,'Informações do arquivo',[['Nome',it.file.name],['Formato',it.format],['Extensão',it.ext.toUpperCase()],['Tamanho',size(it.file.size)],...metrics(it.tech),...(dim?[['Megapixels',(dim[0]*dim[1]/1e6).toLocaleString('pt-BR',{maximumFractionDigits:4})]]:[])]);
 for(const note of it.notes)panel.append(node('p',note));
 if(c.limited)panel.append(node('p','Parte das credenciais não pôde ser interpretada.','caution'));
 if(it.unknown.length)panel.append(node('p','Blocos desconhecidos mantidos · '+it.unknown.join(', '),'caution'));
 panel.append(node('p','Os valores exibidos podem ser abreviados. O relatório cobre campos reconhecidos, sem análise de pixels ou validação de assinaturas.'));
 info.append(panel)
}
function render(){
 const q=queues[mode],n=q.length;
 $('welcome').hidden=!!n;$('work').hidden=!n;$('count').textContent=n+' / '+config[mode].max;$('add').hidden=n>=config[mode].max;
 $('list').replaceChildren();
 for(const it of q){
  const row=node('div','','row'),info=node('div','','details');
  const thumb=button(mode==='image'?'photo':'video','',()=>show(it,false),'Ampliar '+it.file.name);thumb.className='thumb';
  if(!it.error){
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
  if(!it.error)actions.append(button(mode==='video'?'video':'scan','Prévia',()=>show(it,!!it.blob)));
  if(it.blob){
   const download=button('down','Baixar cópia',()=>save(it.url,outputName(it)));
   download.className='primary';actions.append(download)
  }
  actions.append(button('x','',()=>{dispose(it);q.splice(q.indexOf(it),1);warn('');render();next()},'Retirar '+it.file.name));
  row.append(thumb,info,actions);$('list').append(row)
 }
 const ready=q.filter(canClean),processing=q.some(it=>it.task),done=q.filter(it=>it.blob);
 $('run').disabled=processing;$('run').hidden=!processing&&!ready.length;
 $('zip').hidden=mode!=='image'||done.length<2||processing||!!ready.length;
 $('summary').textContent=processing?'Processando no dispositivo…':ready.length?'O original será preservado.':done.length?done.length+' de '+n+' com cópia. Baixe antes de sair.':'Análise concluída.'
}
$('zip').onclick=()=>{
 if(zipWorker)return;
 const batch=queues.image.filter(it=>it.blob),used=new Set();
 const items=batch.map(it=>{
  let name=outputName(it),i=2;
  while(used.has(name.toLowerCase()))name=outputName(it).replace(/\.[^.]+$/, '-'+(i++)+'.'+it.ext);
  used.add(name.toLowerCase());return {name,blob:it.blob}
 });
 const worker=zipWorker=new Worker('worker.js');$('zip').disabled=true;
 function finish(){worker.terminate();zipWorker=null;$('zip').disabled=false;$('zip').textContent='Baixar ZIP'}
 worker.onerror=()=>{finish();warn('Falha ao montar o ZIP. As cópias individuais continuam disponíveis.')};
 worker.onmessage=({data})=>{
  if(data.percent!=null){$('zip').textContent='Criando ZIP · '+data.percent+'%';return}
  finish();if(data.error)return warn(data.error);
  const url=URL.createObjectURL(data.zip);save(url,'MetaClear-'+items.length+'-imagens.zip');setTimeout(()=>URL.revokeObjectURL(url),60000)
 };
 worker.postMessage({items})
};
document.addEventListener('paste',e=>{
 if(document.querySelector('dialog[open]'))return;
 const images=Array.from(e.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'));
 if(images.length){e.preventDefault();add(images);warn('A área de transferência pode já ter removido dados. Para analisar o original, use Escolher imagens.')}
});
let promptInstall;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptInstall=e;$('install').hidden=false});
$('install').onclick=async()=>{if(promptInstall){await promptInstall.prompt();promptInstall=null;$('install').hidden=true}};
window.addEventListener('appinstalled',()=>{$('install').hidden=true});
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{$('offline').textContent='• Disponível offline'}).catch(()=>{$('offline').textContent='• Offline indisponível'})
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
  const worker=item.worker=new Worker('worker.js');
  worker.onmessage=({data})=>{
   if(data.percent==null)return done(data);
   item.stage=data.stage;item.percent=data.percent;
   if(item.progress){item.progress.value=data.percent;item.message.textContent=data.stage+' · '+data.percent+'%'}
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
  if(type!==mode){errors.push('Adicione imagens e vídeos separadamente.');continue}
  if(q.length>=c.max){errors.push('Limite atingido. Retire um arquivo para adicionar outro.');break}
  if(!file.size||file.size>c.mb*1e6){errors.push('Arquivo vazio ou acima de '+c.mb+' MB.');continue}
  
  q.push({file,ext,task:'scan',type})
 }
 warn([...new Set(errors)].join(' '));render();next()
}
$('files').onchange=e=>{add([...e.target.files]);e.target.value=''};
$('welcome').onclick=$('add').onclick=()=>$('files').click();
$('clear').onclick=()=>{queues[mode].forEach(dispose);queues[mode]=[];warn('');render();next()};
$('run').onclick=()=>{for(const it of queues[mode].filter(canClean)){it.task='clean';it.percent=0;it.stage='Na fila'};render();next()};
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>choose(b.dataset.mode));
window.ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};
window.ondragleave=e=>{if(!e.relatedTarget)$('drop').classList.remove('over')};
window.ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');add([...e.dataTransfer.files])};
$('help').onclick=$('limits').onclick=()=>$('info').showModal();
$('close').onclick=()=>$('info').close();
document.querySelectorAll('article').forEach(x=>x.onpointermove=e=>{const r=x.getBoundingClientRect();x.style.setProperty('--x',e.clientX-r.left+'px');x.style.setProperty('--y',e.clientY-r.top+'px')});
choose(mode);
