/* HAVA v2.6.3: network-first documents, data, CSS and JavaScript; offline cache for reviewed static resources. */
const CACHE='hava-dmc-v2.6.3-privacy2';
const CORE=['./','./index.html','./app.js','./style.css','./data/content.js',
  './data/quality.js','./data/sales.js','./assets/units.js','./assets/site-nav-v26.css',
  './assets/icon.svg','./manifest.webmanifest','./units.html','./drawings.html',
  './quality.html','./chinese.html'];
const THUMBS=Array.from({length:11},(_,i)=>`./plans/thumb-${77+i}.webp`);
const scope=self.registration.scope;
const sensitive=new Set(['chinese.html','data/content.js'].map(path=>new URL(path,scope).pathname));
async function refresh(request,cache) {
  const url=new URL(request.url);
  const privateText=sensitive.has(url.pathname);
  if(privateText) url.search='?v=2.6.3-privacy2';
  const response=await fetch(privateText?url.href:request,{cache:'no-store'});
  if(!response.ok) throw Error('HTTP '+response.status);
  if(privateText && !(await response.clone().text()).includes('本站已隱藏具體單位及不分割份數')){
    throw Error('Unverified DMC version');
  }
  const key=new URL(request.url);
  key.search='';
  try { await cache.put(key.href,response.clone()); } catch {}
  return response;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await Promise.allSettled([...CORE,...THUMBS].map(path=>refresh(new Request(new URL(path,scope)),cache)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith('hava-dmc-')&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(scope)||request.headers.has('range'))return;
  const url=new URL(request.url);
  const critical=request.mode==='navigate'||/\.(js|css|json|html|webmanifest)$/i.test(url.pathname)||url.pathname.endsWith('/');
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    url.search='';
    if(!critical){
      const hit=await cache.match(url.href);
      if(hit)return hit;
    }
    try{return await refresh(request,cache);}
    catch{
      return (await cache.match(url.href))||Response.error();
    }
  })());
});
