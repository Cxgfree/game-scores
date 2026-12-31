// Opens the app from the saved copy, so it works offline. Fetches a fresh copy for the next open.
const CACHE='game-scores-app',FILES=['./','manifest.webmanifest?v=trophy','trophy-180.png','trophy-512.png'];
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))))});
addEventListener('activate',e=>e.waitUntil(clients.claim()));
addEventListener('fetch',e=>{const u=new URL(e.request.url);
 if(e.request.method!=='GET'||!u.href.startsWith(registration.scope))return;
 e.respondWith((async()=>{const c=await caches.open(CACHE),key=e.request.mode==='navigate'?registration.scope:u.href,old=await c.match(key);
  const fresh=fetch(key,{cache:'no-cache'}).then(async r=>{if(r.ok)await c.put(key,r.clone());return r});
  if(!old)return fresh;e.waitUntil(fresh.catch(()=>{}));return old})())});
