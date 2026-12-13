const SHELL_CACHE='vocanomi-shell-v2';
const ASSET_CACHE='vocanomi-assets-v1';
const SHELL=['./index.html','./manifest.webmanifest','./app-icon-192.png','./app-icon-512.png','./desktop-downloads.js','./pronunciada/engine.html','./pronunciada/pronunciada.js','./pronunciada/pronunciada-wasm-main.js','./pronunciada/pronunciada-wasm-main.wasm'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(SHELL_CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('vocanomi-shell-')&&key!==SHELL_CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 const scope=new URL(self.registration.scope),relative=url.pathname.slice(scope.pathname.length);
 if(!url.pathname.startsWith(scope.pathname))return;
 if(request.mode==='navigate'&&(relative===''||relative==='index.html')){
  event.respondWith((async()=>{
   const cache=await caches.open(SHELL_CACHE);
   try{const response=await fetch(request);if(response.ok)await cache.put('./index.html',response.clone());return response}
   catch(error){return await cache.match('./index.html')||Response.error()}
  })());
  return;
 }
 if(!relative.startsWith('img/')&&!relative.startsWith('pronunciada/')&&!SHELL.some(path=>path.slice(2)===relative))return;
 event.respondWith((async()=>{
  const cached=await caches.match(request);
  if(cached)return cached;
  try{
   const response=await fetch(request);
   if(response.ok&&relative.startsWith('img/'))event.waitUntil(caches.open(ASSET_CACHE).then(cache=>cache.put(request,response.clone())).catch(()=>{}));
   return response;
  }catch(error){return Response.error()}
 })());
});
