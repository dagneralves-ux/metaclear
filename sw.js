const prefix='metaclear:'+self.registration.scope+':',key=prefix+'1.1.0';
const files=['./','index.html','app.css','app.js','brand.svg','art.svg','worker.js','engine.js','video.js','claims.js','audit.js','manifest.webmanifest','icon-192.png','icon-512.png','apple.png',...[400,500,600,700,800].map(w=>'fonts/inter-'+w+'.woff')];
const urls=new Set(files.map(n=>new URL(n,self.registration.scope).href));
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(files)).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.keys().then(names=>Promise.all(names.filter(n=>n.startsWith(prefix)&&n!==key).map(n=>caches.delete(n)))).then(()=>self.clients.claim()));
self.onfetch=e=>{
 const req=e.request;
 if(req.method==='GET'&&urls.has(req.url))e.respondWith(caches.open(key).then(c=>c.match(req)).then(r=>r||fetch(req)))
};
