'use strict';
(()=>{
 const id=k=>document.getElementById(k),install=id('install'),update=id('update'),status=id('offline');
 let prompt,registration,applying=false;
 function installed(){install.hidden=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}
 installed();
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;installed()});
 window.addEventListener('appinstalled',()=>{prompt=null;install.hidden=true});
 install.onclick=async()=>{if(!prompt)return id('guide').showModal();await prompt.prompt();prompt=null};
 id('applyUpdate').onclick=()=>update.click();id('later').onclick=()=>id('updateBar').hidden=true;
 if(!('serviceWorker' in navigator)||!isSecureContext||location.protocol==='file:'){
  status.textContent='Abra no GitHub Pages para instalar';return
 }
 const pending=()=>{id('updateBar').hidden=false;update.textContent='Atualizar para nova versão';update.classList.add('good')};
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(applying)location.reload()});
 navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{
  registration=reg;
  if(reg.waiting)pending();
  reg.addEventListener('updatefound',()=>{
   const sw=reg.installing;
   sw?.addEventListener('statechange',()=>{if(sw.state==='installed'&&navigator.serviceWorker.controller)pending()})
  });
  return navigator.serviceWorker.ready
 }).then(()=>{status.textContent='• Disponível offline'}).catch(()=>{status.textContent='• Offline indisponível'});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&navigator.onLine)registration?.update().catch(()=>{})});
 update.onclick=async()=>{
  try{
   if(!registration)throw Error();
   if(registration.waiting){
    if(!confirm('A atualização reinicia o aplicativo e descarta as cópias da fila. Já salvou seus arquivos?'))return;
    applying=true;registration.waiting.postMessage('activate');return
   }
   update.textContent='Procurando…';await registration.update();
   if(registration.waiting)pending();else update.textContent=registration.installing?'Preparando atualização…':'Versão atualizada'
  }catch{update.textContent='Verifique a conexão'}
 }
})();

window.addEventListener('DOMContentLoaded',async()=>{
 const token=new URLSearchParams(location.search).get('received');
 if(!token)return;
 history.replaceState(null,'','./');
 const fail=()=>warn('Não foi possível receber o compartilhamento. Abra o arquivo pelo seletor.');
 try{
  const sw=navigator.serviceWorker.controller;
  if(!sw||token==='invalid')return fail();
  const channel=new MessageChannel(),timeout=setTimeout(fail,9000);
  channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();if(e.data?.length)add(e.data);else fail()};
  sw.postMessage({received:token},[channel.port2])
 }catch{fail()}
});
