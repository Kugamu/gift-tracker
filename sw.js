const C='gifts-v14';
const CORE=['./','index.html','manifest.json','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
/* завжди спершу свіжа версія з мережі (повз кеш браузера), без мережі — збережена копія */
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
  const u=new URL(e.request.url),same=u.origin===location.origin;
  if(!same&&!/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))return; /* курс TON та інші API — завжди напряму, без кешу */
  e.respondWith(fetch(e.request,same?{cache:'no-store'}:undefined).then(r=>{const cp=r.clone();if(r.ok||r.type==='opaque')caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))))});
