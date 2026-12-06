'use strict';

const CACHE_PREFIX='umabubs-strength-tracker-assets-';
const CORE_CACHE=CACHE_PREFIX+'v342';
const LIBRARY_CACHE=CACHE_PREFIX+'library-v340';
const CORE=[
  "./",
  "./index.html",
  "./motion-guides.js?v=3.4.0",
  "./data.js?v=3.4.0",
  "./style.css?v=3.4.0",
  "./ai.css?v=3.4.0",
  "./machines.json",
  "./images/workouts/a-lower-body.webp",
  "./images/workouts/b-upper-body.webp",
  "./images/workouts/c-full-body.webp",
  "./images/workouts/d-home.webp",
  "./manifest.webmanifest",
  "./images/skull-crusher.webp",
  "./images/conventional-deadlift.webp",
  "./images/battle-rope-waves.webp",
  "./images/back-extension-45.webp",
  "./images/ua-face.webp",
  "./images/ub-overhead-triceps.webp",
  "./images/ub-pallof.webp",
  "./images/lb-side-plank.webp",
  "./icon-192.png",
  "./icon-512.png",
  "./images/home_cool_1.webp",
  "./images/home_cool_2.webp",
  "./images/home_cool_3.webp",
  "./images/home_cool_4.webp",
  "./images/home_cool_5.webp",
  "./images/home_fun_1.webp",
  "./images/home_fun_2.webp",
  "./images/home_fun_3.webp",
  "./images/home_fun_4.webp",
  "./images/home_fun_5.webp",
  "./images/home_fun_6.webp",
  "./images/home_iso_1.webp",
  "./images/home_iso_2.webp",
  "./images/home_iso_3.webp",
  "./images/home_iso_4.webp",
  "./images/home_iso_5.webp",
  "./images/home_iso_6.webp",
  "./images/home_mob_1.webp",
  "./images/home_mob_2.webp",
  "./images/home_mob_3.webp",
  "./images/home_mob_4.webp",
  "./images/home_mob_5.webp",
  "./images/la1.webp",
  "./images/la2.webp",
  "./images/la3.webp",
  "./images/la4.webp",
  "./images/la5.webp",
  "./images/la6.webp",
  "./images/la7.webp",
  "./images/lb1.webp",
  "./images/lb2.webp",
  "./images/lb3.webp",
  "./images/lb4.webp",
  "./images/lb5.webp",
  "./images/lb6.webp",
  "./images/ua1.webp",
  "./images/ua2.webp",
  "./images/ua3.webp",
  "./images/ua4.webp",
  "./images/ua5.webp",
  "./images/ua6.webp",
  "./images/ua7.webp",
  "./images/ua8.webp",
  "./images/ub1.webp",
  "./images/ub2.webp",
  "./images/ub3.webp",
  "./images/ub4.webp",
  "./images/ub5.webp",
  "./images/ub6.webp",
  "./images/ub7.webp",
  "./images/ub8.webp",
  "./catalogue-data.js?v=3.4.0",
  "./manifest.webmanifest?v=3.4.0",
  "./icon-192.png?v=3.4.0",
  "./icon-512.png?v=3.4.0",
  "./icon-maskable.png?v=3.4.0"
];
const total=876;
let downloading;

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CORE_CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(Promise.all([
    caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(CACHE_PREFIX)&&key!==CORE_CACHE&&key!==LIBRARY_CACHE)
      .map(key=>caches.delete(key)))),
    self.clients.claim()
  ]));
});

async function libraryReport(ready,failed){
  const clients=await self.clients.matchAll({type:'window'});
  clients.forEach(client=>client.postMessage({type:'strength-offline-library',ready,total,failed}));
}
async function cacheLibrary(){
  const cache=await caches.open(LIBRARY_CACHE);
  const complete=new Set((await cache.keys()).map(request=>new URL(request.url).pathname));
  const urls=Array.from({length:total},(_,i)=>new URL('images/library/'+(i+1)+'.webp',self.registration.scope))
    .filter(url=>!complete.has(url.pathname));
  let ready=total-urls.length, failed=0, next=0;
  await libraryReport(ready,false);
  const worker=async()=>{
    while(next<urls.length){
      const url=urls[next++];
      try{await cache.add(url.href);ready++;}
      catch{failed++;}
      if((ready+failed)%24===0)await libraryReport(ready,false);
      if(failed>=24)break;
    }
  };
  await Promise.all(Array.from({length:Math.min(5,urls.length)},worker));
  await libraryReport(ready,ready!==total);
}
self.addEventListener('message',event=>{
  if(event.data?.type!=='strength-cache-library')return;
  downloading??=cacheLibrary().catch(()=>libraryReport(0,true)).finally(()=>{downloading=null;});
  event.waitUntil(downloading);
});
self.addEventListener('fetch',event=>{
  const request=event.request, url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
  const library=url.pathname.startsWith(new URL('images/library/',self.registration.scope).pathname);
  event.respondWith((async()=>{
    const cache=await caches.open(library?LIBRARY_CACHE:CORE_CACHE);
    const cached=await cache.match(request);
    if(cached&&request.mode!=='navigate')return cached;
    try{
      const response=await fetch(request);
      if(response.ok)await cache.put(request,response.clone()).catch(()=>{});
      return response;
    }catch{
      if(cached)return cached;
      if(request.mode==='navigate')return await cache.match(new URL('index.html',self.registration.scope))||Response.error();
      return Response.error();
    }
  })());
});
