'use strict';
function metrics(t){
 if(!t)return [];
 const duration=t.seconds!=null?new Date(t.seconds*1000).toISOString().slice(11,19):null;
 return [['Resolução',t.res],['Duração',duration],['Codec',t.codec],['Áudio',t.audio],['Páginas',t.pages],['Quadros',t.frames],['FPS médio',t.fps],['Bitrate médio',t.bitrate],['Faixas de áudio',t.audioCount],['HDR',t.codec?t.hdr||'Não identificado':null],['Canal alfa',t.alpha],...ratioInfo(t)].filter(r=>r[1]!=null)
}
function risk(it){return !!(it.unknown?.length||it.claims?.warnings?.length||it.claims?.limited||it.decode?.partial||it.afterDecode?.partial||it.remaining?.some(x=>!['Orientação','Perfil ICC'].includes(x[0]))||it.afterClaims?.present||it.afterClaims?.signs.length||it.notes?.some(x=>/desconhecido|timecode/.test(x)))}
const blocks=it=>it.found.reduce((n,x)=>n+x[1],0);
function verdict(it){
 const c=it.claims;
 return c.label||'Análise inconclusiva'
}
function report(it,info){
 const partial=risk(it),has=it.blob;
 const status=has?(partial?'Limpeza parcial · revise o relatório':'Cópia verificada')+' · '+blocks(it)+(blocks(it)===1?' bloco removido':' blocos removidos'):!blocks(it)?'Nenhum bloco removível reconhecido':blocks(it)+(blocks(it)===1?' bloco para remover':' blocos para remover');
 info.append(node('p',status,has&&!partial?'good':partial?'caution':''));
 const badge=node('p',(has?'Original · ':'')+verdict(it)+(it.claims.tools.length?' · '+it.claims.tools.join(', '):''),'claimline');
 if(it.claims.signs.length||it.claims.warnings.length)badge.classList.add('caution');
 info.append(badge);
 if(it.digest&&queues[it.type].find(x=>x.digest===it.digest)!==it)info.append(node('p','Duplicado · conteúdo idêntico a outro arquivo da lista','caution'));
 const b=button('layers',has?'Comparar relatório':'Ver relatório',()=>openReport(it));b.className='link';info.append(b)
}
function dataFor(it){
 const groups={},add=(title,...rows)=>{if(rows.length)(groups[title]??=[]).push(...rows)};
 const c=it.claims,video=it.type==='video';
 add('Arquivo',['Nome',it.file.name],['Formato',it.format],['Extensão',it.ext.toUpperCase()],['Tamanho',size(it.file.size)],['Bytes',it.file.size]);
 if(it.tech.res)add('Arquivo',['Megapixels',(it.tech.res.split(' × ').reduce((n,x)=>n*+x,1)/1e6).toLocaleString('pt-BR',{maximumFractionDigits:4})]);
 add(video?'Vídeo e áudio':'Imagem',...metrics(it.tech));
 if(c.present)add('Credenciais C2PA',['C2PA','Presente · autenticidade não verificada']);
 add('Classificação',['Resultado',c.label],['Base da análise',c.confidence],...c.reasons.map(r=>['Contexto',r]));
 add('Avisos',...c.warnings.map(w=>['Leitura',w]));
 add('Procedência',...c.rows);
 if(c.apps.length)add('Software identificado',...c.apps.map(x=>['Nome',x]));
 add('Indícios de IA',...c.signs.map(s=>['Declaração',s]));
 for(const [k,v] of it.fields){
  const group=/localiza|latitude|longitude|altitude|gps/i.test(k)?'Localização':/software|codificador|ferramenta|gerador/i.test(k)?'Software':/IPTC/i.test(k)?'IPTC':/XMP|XML/i.test(k)?'XMP':/JUMBF|C2PA/i.test(k)?'Credenciais C2PA':/perfil|ICC/i.test(k)?'Perfil de cores':video?'Etiquetas de vídeo':/EXIF|autor|data|modelo|fabricante|orientação|captura|lente|descrição/i.test(k)?'EXIF e dados de captura':'Outros campos';
  add(group,[k,v])
 }
 add('Blocos removíveis',...it.found);
 add('Avisos',...it.notes.map(n=>['Observação',n]),...it.unknown.map(n=>['Bloco não interpretado',n]));
 if(c.limited)add('Avisos',['Leitura limitada','Não foi possível interpretar todas as credenciais.']);
 add('Integridade',['Original',it.decode?.text||'Não confirmado']);
 if(it.decode?.alpha)add('Integridade',['Transparência',it.decode.alpha]);
 if(it.blob){
  add('Integridade',['Cópia',it.afterDecode?.text||'Não confirmado'],['Dados comparados',it.checked.toLocaleString('pt-BR')+' bytes idênticos'],['Resultado',risk(it)?'Parcial · revise os avisos':'Verificação concluída nos blocos analisados']);
  add('Campos lidos na cópia',...it.remaining)
 }
 const comparison=it.blob?[['Tamanho',size(it.file.size),size(it.blob.size)],['Blocos removíveis',blocks(it),0],['C2PA',c.present?'Presente':'Não detectado',it.afterClaims.present?'Presente':'Não detectado'],['Indícios de IA',c.signs.length,it.afterClaims.signs.length],...metrics(it.tech).map(([k,v],i)=>[k,v,metrics(it.after)[i]?.[1]??'—']),['Abertura',it.decode.text,it.afterDecode.text]]:[];
 const description='O relatório descreve os campos lidos. Não valida assinaturas, não determina a origem pelos pixels e pode abreviar valores. A prévia testa a abertura, sem reproduzir cada quadro.';
 return {app:'MetaClear 1.3',arquivo:it.file.name,analise:verdict(it),grupos:groups,comparacao:comparison,observacao:description}
}
async function copyText(s,b){
 try{await navigator.clipboard.writeText(s);b.textContent='Copiado';setTimeout(()=>{if(b.isConnected)b.textContent=b.id==='copyReport'?'Copiar relatório':'Copiar'},1300)}
 catch{window.prompt('Copie o conteúdo abaixo',s)}
}
function downloadBlob(blob,name){const u=URL.createObjectURL(blob);save(u,name);setTimeout(()=>URL.revokeObjectURL(u),60000)}
function openReport(it,batch){
 const data=batch||dataFor(it),groups=data.grupos;
 const lines=[['title',data.arquivo],['text',data.analise]];
 const body=$('groups');body.replaceChildren();
 $('report').querySelector('h2').textContent=batch?'Relatório do lote':'Relatório da mídia';$('rName').textContent=data.arquivo;$('rStats').replaceChildren();
 const total=Object.entries(groups).filter(([k])=>!['Blocos removíveis','Avisos','Integridade','Campos lidos na cópia'].includes(k)).reduce((n,[k,a])=>n+a.length,0);
 for(const [n,t] of data.stats||[[total,'Campos listados'],[it.claims.signs.length,'Indícios de IA'],[Object.keys(groups).length,'Seções'],[blocks(it),it.blob?'Blocos removidos':'Blocos removíveis']]){
  const stat=node('div');stat.append(node('strong',n),node('span',t));$('rStats').append(stat);animateValue(stat.firstChild,n)
 }
 if(data.comparacao.length){
  const table=node('div','','comparison');lines.push(['title','Comparação · original / cópia']);
  for(const row of [['Verificação','Original','Cópia'],...data.comparacao]){
   for(const value of row)table.append(node('span',value));
   lines.push(['text',row.join('   |   ')])
  }body.append(table)
 }
 for(const [title,fields] of Object.entries(groups)){
  const box=node('details'),summary=node('summary'),ico=node('i');
  ico.innerHTML=icon(/IA/.test(title)?'spark':/Vídeo/.test(title)?'video':/Integridade|Credenciais/.test(title)?'shield':/Imagem/.test(title)?'photo':/Local/.test(title)?'lock':'layers');
  summary.append(ico,node('span',title),node('small',fields.length));box.append(summary);
  box.open=/Resumo do lote|Classificação|Integridade|Procedência|Avisos|Indícios/.test(title);
  lines.push(['title',title]);
  for(const [k,v] of fields){
   const row=node('div','','datum'),b=node('button','Copiar');
   b.onclick=()=>copyText(String(v),b);b.setAttribute('aria-label','Copiar '+k);
   row.append(node('span',k),node('b',v),b);box.append(row);
   lines.push(['text',k+' · '+v])
  }body.append(box)
 }
 lines.push(['text',data.observacao]);body.append(node('p',data.observacao));
 const search=$('find');search.value='';$('noResults').hidden=true;
 search.oninput=()=>{
  const norm=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const q=norm(search.value.trim());let n=0;
  for(const box of body.querySelectorAll('details')){
   const all=norm(box.firstChild.textContent).includes(q);
   for(const row of box.querySelectorAll('.datum'))row.hidden=!all&&!norm(row.textContent).includes(q);
   box.hidden=!box.querySelector('.datum:not([hidden])');if(!box.hidden)n++;box.open=!!q&&!box.hidden
  }
  const table=body.querySelector('.comparison');if(table)table.hidden=!!q;
  $('noResults').hidden=n>0
 };
 $('expand').onclick=()=>body.querySelectorAll('details').forEach(el=>el.open=true);
 $('collapse').onclick=()=>body.querySelectorAll('details').forEach(el=>el.open=false);
 const base=data.arquivo.replace(/\.[^.]*$/,'')+'-relatorio';
 $('exportJSON').onclick=()=>downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),base+'.json');
 $('exportPDF').onclick=()=>makePDF(lines,base+'.pdf');
 $('copyReport').textContent='Copiar relatório';
 $('copyReport').onclick=()=>copyText(lines.map(x=>x[1]).join('\n'),$('copyReport'));
 $('report').showModal();$('report').scrollTop=0
}
