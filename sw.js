const C='gifts-v21';
const CORE=['./','index.html','manifest.json','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
/* завжди спершу свіжа версія з мережі (повз кеш браузера), без мережі — збережена копія */
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;
  const u=new URL(e.request.url),same=u.origin===location.origin;
  if(!same&&!/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))return; /* курс TON та інші API — завжди напряму, без кешу */
  e.respondWith(fetch(e.request,same?{cache:'no-store'}:undefined).then(r=>{const cp=r.clone();if(r.ok||r.type==='opaque')caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))))});
/* будильник на курс TON: push із сервера, навіть коли додаток закритий */
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:e.data&&e.data.text()}}
  e.waitUntil(self.registration.showNotification(d.title||'⏰ Будильник TON',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||'ton-alarm',renotify:true,requireInteraction:true,data:d}))});
self.addEventListener('notificationclick',e=>{e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if('focus' in c)return c.focus()}return self.clients.openWindow('./')}))});
