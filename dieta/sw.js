const CACHE='dieta-v11';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)));
});
/* Avisos d'àpats (Firebase Cloud Messaging, missatges de dades) */
self.addEventListener('push',e=>{
  let j={};try{j=e.data?e.data.json():{}}catch(x){j={}}
  const d=j.data||j.notification||j||{};
  const title=d.title||'Dieta d\'esportista',url=d.url||'./#menjar';
  e.waitUntil(self.registration.showNotification(title,{body:d.body||'Recorda apuntar el que has menjat.',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||'dieta-avis',renotify:true,data:{url}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const url=new URL((e.notification.data&&e.notification.data.url)||'./#menjar',self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs){if(c.url.startsWith(self.registration.scope)&&'focus'in c){c.navigate(url).catch(()=>{});return c.focus()}}return self.clients.openWindow(url)}));
});
