/* HAVA v2.6.3: network-first documents, data, CSS and JavaScript; offline cache for reviewed static resources. */
const CACHE='hava-dmc-v2.6.3-privacy3';
const CORE=['./','./index.html','./app.js','./style.css','./data/content.js',
  './data/quality.js','./data/sales.js','./assets/units.js','./assets/site-nav-v26.css',
  './assets/icon.svg','./manifest.webmanifest','./units.html','./drawings.html',
  './quality.html','./chinese.html'];
const THUMBS=Array.from({length:11},(_,i)=>`./plans/thumb-${77+i}.webp`);
const scope=self.registration.scope;
// Pin the exact bytes of both reviewed documents, including search metadata.
const reviewed={
  'chinese.html':'cd0d8f74cf6b72d2c59d8da6df490b76c9b3f5372beaaf18e0703447219fba1f',
  'data/content.js':'4a064ae591f8701b8d494abee168b137c39a3623146bb320dde3aaca17966c20'
};
const pins=new Map(Object.entries(reviewed).map(([p,d])=>[new URL(p,scope).pathname,d]));
function keyFor(request){
  const url=new URL(request.url);
  url.search='';
  return url;
}
async function verify(response,key){
  if(!response || !response.ok || response.status===206) throw Error('Resource unavailable');
  const expected=pins.get(key.pathname);
  if(expected){
    const bytes=await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer());
    const actual=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
    if(actual!==expected) throw Error('Unreviewed document');
  }
  return response;
}
async function refresh(request,cache,required=false){
  const key=keyFor(request);
  const target=pins.has(key.pathname)?key.href+'?v='+CACHE:request;
  const response=await verify(await fetch(target,{cache:'no-store'}),key);
  try{await cache.put(key.href,response.clone());}catch(e){if(required)throw e;}
  return response;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  async function preload(path){
    const request=new Request(new URL(path,scope));
    try{await refresh(request,cache,true);}
    catch{await refresh(request,cache,true);}
  }
  // Keep the current worker and cache intact until the new core is usable.
  const result=await Promise.allSettled(CORE.map(preload));
  if(result.some(item=>item.status==='rejected')){
    await caches.delete(CACHE);
    throw Error('Incomplete offline installation');
  }
  await Promise.allSettled(THUMBS.map(path=>refresh(new Request(new URL(path,scope)),cache)));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith('hava-dmc-')&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(scope))return;
  const url=new URL(request.url);
  if(request.headers.has('range')&&!pins.has(url.pathname))return;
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
      try{return await verify(await cache.match(url.href),url);}catch{return Response.error();}
    }
  })());
});
