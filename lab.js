'use strict';
function ratioInfo(t){
 if(!t?.res)return [];
 const [w,h]=t.res.split(' × ').map(Number);
 if(!w||!h)return [];
 function gcd(a,b){return b?gcd(b,a%b):a}
 const f=gcd(w,h);
 return [['Formato da tela',w===h?'Quadrado':w>h?'Horizontal':'Vertical'],['Proporção',w/f+':'+h/f],['Amostragem de áudio',t.sampleRate?t.sampleRate+' Hz':null]].filter(r=>r[1])
}
function describe(it){
 if(it.error)return 'Falha';
 if(it.task)return 'Em andamento';
 if(it.blob)return risk(it)?'Verificação parcial':'Cópia verificada';
 if(!it.found?.length)return 'Sem bloco removível';
 return 'Aguardando limpeza'
}
function batchReport(){
 const q=queues[mode],complete=q.filter(x=>x.blob),unique=new Set();
 let dup=0;
 for(const x of q)if(x.digest){if(unique.has(x.digest))dup++;unique.add(x.digest)}
 const totals=[['Total na fila',q.length],['Selecionados',q.filter(x=>x.selected).length],['Analisados',q.filter(x=>!!x.claims).length],['Cópias geradas',complete.length],['Duplicados',dup],['Com indícios de IA',q.filter(x=>x.claims?.signs.length).length],['Blocos removidos',complete.reduce((n,x)=>n+blocks(x),0)],['Verificação parcial',complete.filter(risk).length],['Falhas ou cancelamentos',q.filter(x=>x.error).length]];
 const grupos={'Resumo do lote':totals};
 q.forEach((x,i)=>{
  const rows=[['Arquivo',x.file.name],['Tamanho',size(x.file.size)],['Selecionado',x.selected?'Sim':'Não'],['Estado',describe(x)]];
  if(x.error)rows.push(['Motivo',x.error]);
  if(x.claims){
   rows.push(['Original',verdict(x)],['Evidência',x.claims.confidence],['Indícios',x.claims.signs.join(' / ')||'Nenhum nos campos lidos'],['Blocos removíveis',blocks(x)],...metrics(x.tech));
   if(x.blob)rows.push(['Cópia',outputName(x)],['Blocos removidos',blocks(x)],['Indícios restantes',x.afterClaims.signs.length],['Conferência',x.afterDecode.text]);
   if(x.unknown.length||x.claims.warnings.length)rows.push(['Avisos',[...x.unknown,...x.claims.warnings].join(' / ')])
  }
  grupos[String(i+1).padStart(2,'0')+' · '+x.file.name]=rows
 });
 openReport(null,{app:'MetaClear 1.3',arquivo:'Lote de '+(mode==='image'?'imagens':'vídeos'),grupos,comparacao:[],analise:'Resumo de todos os arquivos desta aba',observacao:'Inclui os itens não selecionados. A contagem de duplicados é feita por conteúdo. Resultados limitados aos campos analisados.',stats:[[q.length,'Arquivos'],[complete.length,'Cópias'],[dup,'Duplicados'],[totals[5][1],'Com indícios']]})
}
function cleanName(s){return s.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,100)}
function outputName(it){
 const opt=prefs[it.type],q=queues[it.type];
 if(opt.naming==='keep')return it.file.name.replace(/[\\/:*?"<>|]/g,'_');
 const suffix=cleanName(opt.suffix??'-limpo');
 if(opt.naming==='batch'){
  const eligible=q.filter(x=>x.selected&&!x.error&&(x.blob||x.found?.length||x.task));
  const ix=eligible.indexOf(it),start=Math.max(0,Math.min(999999,parseInt(opt.start??1,10)||0));
  const num=ix===-1?null:start+ix;
  if(num==null)return it.savedName||it.file.name.replace(/\.[^.]+$/,'')+'-limpo.'+it.ext;
  return (cleanName(opt.base)||'MetaClear')+(opt.separator??'-')+String(num).padStart(Number(opt.digits||2),'0')+cleanName(opt.tail||'')+'.'+it.ext
 }
 return it.file.name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_').slice(0,145)+suffix+'.'+it.ext
}
function namesRefresh(){
 const cfg=prefs[mode],batch=cfg.naming==='batch';
 for(const key of ['start','digits','separator','suffix','tail','base']){
  const el=$(key);el.hidden=key==='suffix'?cfg.naming!=='suffix':!batch;
  if(el!==document.activeElement)el.value=cfg[key]??({start:1,digits:'2',separator:'-',suffix:'-limpo'})[key]??''
 }
 $('list').querySelectorAll('.row').forEach((row,i)=>{
  const x=queues[mode][i],n=row.querySelector('.target');
  if(n)n.textContent=x.selected||x.blob?'→ '+outputName(x):'Fora da seleção'
 })
}
function moveIt(x,idx){
 const q=queues[mode],from=q.indexOf(x);
 if(from<0||idx<0||idx>=q.length||idx===from)return;
 q.splice(from,1);q.splice(idx,0,x);render()
}
let dragging;
function arrange(row,it,i){
 const controls=node('div','','arrange');
 const up=node('button','↑'),down=node('button','↓');
 up.title='Mover para cima';down.title='Mover para baixo';up.disabled=i===0;down.disabled=i===queues[mode].length-1;
 up.onclick=()=>moveIt(it,i-1);down.onclick=()=>moveIt(it,i+1);
 controls.append(up,down);row.prepend(controls);
 row.draggable=true;
 row.ondragstart=e=>{dragging=it;e.dataTransfer.setData('text/plain','MetaClear');e.dataTransfer.effectAllowed='move';row.classList.add('moving')};
 row.ondragend=()=>{dragging=null;row.classList.remove('moving');document.querySelectorAll('.over').forEach(x=>x.classList.remove('over'))};
 row.ondragover=e=>{if(dragging){e.preventDefault();e.stopPropagation();row.classList.add('over')}};
 row.ondragleave=e=>{if(!row.contains(e.relatedTarget))row.classList.remove('over')};
 row.ondrop=e=>{if(!dragging)return;e.preventDefault();e.stopPropagation();moveIt(dragging,i);dragging=null;$('drop').classList.remove('over')}
}
function animateValue(element,n){
 if(!n||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const start=performance.now();
 const run=t=>{const k=Math.min(1,(t-start)/370);element.textContent=Math.round(n*(1-(1-k)**3));if(k<1&&element.isConnected)requestAnimationFrame(run)};requestAnimationFrame(run)
}
function syncPreview(){
 const panel=$('screen'),videos=[viewing.thumb,viewing.url].map((u,i)=>{
  const v=node('video');v.src=u;v.muted=i===1;v.controls=!i;v.preload='auto';v.playsInline=true;return v
 });
 const [one,two]=videos;
 const align=()=>{if(two.readyState&&Math.abs(two.currentTime-one.currentTime)>.09)two.currentTime=one.currentTime};
 const play=()=>{align();two.play().catch(()=>{one.pause();$('syncHint').textContent='Reprodução simultânea indisponível neste aparelho.'})};
 one.onplay=play;one.onpause=()=>{two.pause();align()};one.onseeking=align;one.ontimeupdate=align;one.onratechange=()=>two.playbackRate=one.playbackRate;
 one.onwaiting=()=>two.pause();one.onplaying=play;
 panel.className='dual';panel.replaceChildren();
 for(let i=0;i<2;i++){
  const cell=node('div');cell.append(node('span',i?'Cópia':'Original'),videos[i]);panel.append(cell);
  videos[i].onerror=()=>{$('syncHint').textContent='O navegador não conseguiu abrir este formato.'}
 }
 const hint=node('p','Use os controles do original para comparar as duas versões.');hint.id='syncHint';panel.append(hint);
 for(const k of ['original','copy','split'])$(k).setAttribute('aria-pressed',k==='split')
}
function releaseScreen(){
 for(const v of $('screen').querySelectorAll('video')){
  v.onplay=v.onpause=v.ontimeupdate=v.onseeking=v.onwaiting=v.onplaying=v.onerror=null;v.pause();v.removeAttribute('src');v.load()
 }
 $('screen').className='';$('screen').replaceChildren()
}
function init13(){
 $('batchReport').onclick=batchReport;
 $('removeDup').onclick=()=>{
  const seen=new Set();let n=0;
  for(const it of queues[mode])if(it.digest&&it.selected){
   if(seen.has(it.digest)){it.selected=false;n++}else seen.add(it.digest)
  }
  render();feedback(n?n+' duplicado(s) desmarcado(s)':'Nenhuma repetição entre os selecionados')
 };
 $('switchView').onclick=()=>{prefs[mode].grid=!prefs[mode].grid;render()};
 for(const key of ['base','suffix','start','separator','digits','tail'])$(key).oninput=e=>{prefs[mode][key]=e.target.value;namesRefresh()};
 $('auto').onchange=e=>prefs[mode].auto=e.target.checked;
 $('report').addEventListener('close',()=>{
  $('groups').replaceChildren();$('rName').textContent='';$('rStats').replaceChildren();
  for(const k of ['exportPDF','exportJSON','copyReport','expand','collapse'])$(k).onclick=null;$('find').oninput=null
 });
 const conn=()=>{$('connection').textContent=navigator.onLine?'Online':'Sem conexão';$('connection').classList.toggle('away',!navigator.onLine)};
 window.addEventListener('online',conn);window.addEventListener('offline',conn);conn();
 setTimeout(()=>$('splash13').remove(),950)
}
let toastTimer;
function feedback(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3500)}
function finished13(it){
 const q=queues[it.type],run=prefs[it.type].run;
 if(q.some(x=>x.task))return;
 if(!run)return;
 prefs[it.type].run=null;
 const done=run.filter(x=>x.blob&&q.includes(x));
 if(!done.length)return;
 feedback(done.length===1?'Cópia pronta para baixar':done.length+' cópias prontas para baixar');
 if(!prefs[it.type].auto||done.some(x=>risk(x))||done.length!==run.length)return;
 if(done.length===1)save(done[0].url,outputName(done[0]));
 else if(!zipWorker)archiveFiles(done)
}
