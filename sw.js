const CACHE="plan-v983-offline", PREFIX="plan-v";
const SHELL=["./", "./index.html", "./app.js?v=983", "./seed.js", "./iglesia.js", "./church-format.js?v=62", "./cegic.jpeg", "./original-iglesia-2026.docx", "./original-iglesia-2026.pdf", "./config.js", "./manifest.json", "./icon.svg", "./icon-192.png", "./icon-512.png", "./consolidated.js","./org-lead.js","./offline-plan.js","./offline-core.js", "./offline-ready.js"], REMOTE=["https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js", "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js", "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js", "https://cdn.jsdelivr.net/npm/docx@9.5.5/dist/index.iife.js", "https://cdn.jsdelivr.net/npm/jszip@3.30.1/dist/jszip.min.js"], FIREBASE="https://www.gstatic.com/firebasejs/10.14.1/";
const allowed=u=>REMOTE.includes(u)||u.startsWith(FIREBASE)&&/\.js(?:$|\?)/.test(u);
async function warm(cache,urls=REMOTE,seen=new Set()){
 for(const url of urls){if(seen.has(url))continue;seen.add(url);
  let response=await cache.match(url);if(!response){response=await fetch(url,{mode:'cors',credentials:'omit'});if(!response.ok)throw Error(url);await cache.put(url,response.clone());}
  if(url.startsWith(FIREBASE)){const body=await response.text();const children=[...body.matchAll(/(?:from\s*|import\s*\(?\s*)["']([^"']+\.js)["']/g)].map(m=>new URL(m[1],url).href).filter(allowed);await warm(cache,children,seen);}
 }
}
self.addEventListener('install',event=>event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(SHELL.map(x=>new Request(new URL(x,self.registration.scope),{cache:"reload"})));try{await warm(c)}catch(e){console.warn('Bibliotecas pendientes',e)}await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{await Promise.all((await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim()})()));
self.addEventListener('message',event=>{if(event.data?.type==='PREPARE_OFFLINE')event.waitUntil((async()=>{try{await warm(await caches.open(CACHE));event.ports[0]?.postMessage({ready:true})}catch(e){event.ports[0]?.postMessage({ready:false})}})())});
self.addEventListener('fetch',event=>{
 const r=event.request;if(r.method!=='GET')return;const url=r.url;
 const local=url.startsWith(self.registration.scope);
 if(!local&&!allowed(url))return;
 // No cache de solicitudes de autenticación, tokens o API de Firestore.
 event.respondWith((async()=>{const cache=await caches.open(CACHE);
 if(!local){const hit=await cache.match(r);if(hit)return hit;const res=await fetch(r);if(res.ok)await cache.put(r,res.clone());return res}
 // Versiones del shell coherentes; actualizar al instalar un nuevo service worker.
 const hit=await cache.match(r);if(hit)return hit;
 try{const res=await fetch(r);if(res.ok&&SHELL.some(x=>new URL(x,self.registration.scope).href===url))await cache.put(r,res.clone());return res}catch(e){if(r.mode==='navigate')return await cache.match('./index.html')||Response.error();return Response.error()}
 })());
});
