const prefix='metaclear:'+self.registration.scope+':',key=prefix+'1.3.0';
const files=['./','index.html','app.css','v13.css','lab.js','pdf.js','fonts/report.js','classify.js','app.js','pwa.js','reports.js','brand.svg','art.svg','worker.js','engine.js','video.js','claims.js','audit.js','formats.js','check.js','manifest.webmanifest','icon-192.png','icon-512.png','maskable.png','apple.png',...[400,500,600,700,800].map(w=>'fonts/inter-'+w+'.woff')];
const urls=new Set(files.map(n=>new URL(n,self.registration.scope).href));
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})))));
self.onmessage=e=>{if(e.data==='activate')e.waitUntil(self.skipWaiting())};
self.onactivate=e=>e.waitUntil(caches.keys().then(names=>Promise.all(names.filter(n=>n.startsWith(prefix)&&n!==key).map(n=>caches.delete(n)))).then(()=>self.clients.claim()));
self.onfetch=e=>{
 const req=e.request;
 if(req.method==='POST'&&req.url===new URL('receive',self.registration.scope).href){
  let release;
  const keep=new Promise(resolve=>{release=resolve});
  e.waitUntil(keep);
  e.respondWith((async()=>{
   let token=crypto.randomUUID();
   try{
    const form=await req.formData(),files=form.getAll('media').filter(x=>x instanceof File);
    if(!files.length)throw Error();
    const stop=()=>{pending.delete(token);clearTimeout(timer);release()};
    const timer=setTimeout(stop,45000);
    pending.set(token,{files,stop})
   }catch{release();token='invalid'}
   return Response.redirect(new URL('./?received='+token,self.registration.scope),303)
  })());return
 }
 if(req.method!=='GET')return;
 const u=new URL(req.url);u.search='';
 if(urls.has(u.href))e.respondWith(caches.open(key).then(c=>c.match(u.href)).then(r=>r||fetch(req)))
};

// Only hold shared files in RAM, until handed to the opened client.
const pending=new Map();
self.addEventListener('message',event=>{
 const token=event.data?.received;
 if(!token||!event.ports[0]||!event.source?.url.startsWith(self.registration.scope))return;
 const entry=pending.get(token);
 event.ports[0].postMessage(entry?.files||[]);entry?.stop()
});
