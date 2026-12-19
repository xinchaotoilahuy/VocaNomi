const SHELL_CACHE='vocanomi-shell-v14';
const ASSET_CACHE='vocanomi-assets-v1';
const READER=[
  "./pronunciada/text-worker.js",
  "./pronunciada/text-engine.mjs",
  "./pronunciada/text/core.zip",
  "./pronunciada/text/data-en.zip",
  "./pronunciada/text/manifest.json",
  "./pronunciada/text/pyodide/numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl",
  "./pronunciada/text/pyodide/pyodide-lock.json",
  "./pronunciada/text/pyodide/pyodide.asm.mjs",
  "./pronunciada/text/pyodide/pyodide.asm.wasm",
  "./pronunciada/text/pyodide/pyodide.mjs",
  "./pronunciada/text/pyodide/python_stdlib.zip"
];
const SHELL=[...READER,'./index.html','./manifest.webmanifest','./app-icon-192.png','./app-icon-512.png','./desktop-downloads.js','./pronunciada/engine.html','./pronunciada/score-worker.js','./pronunciada/pronunciada.js','./pronunciada/pronunciada-wasm-main.js','./pronunciada/pronunciada-wasm-main.wasm'];
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(SHELL_CACHE).then(cache=>cache.addAll(SHELL.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('vocanomi-shell-')&&key!==SHELL_CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 const scope=new URL(self.registration.scope),relative=url.pathname.slice(scope.pathname.length);
 if(!url.pathname.startsWith(scope.pathname))return;
 if(relative==='index.html'&&request.headers?.get('X-VocaNomi-Refresh')==='1'){
  event.respondWith((async()=>{
   const res=await fetch(request);
   if(res.ok&&!res.redirected&&res.headers.get('content-type')?.includes('text/html')){
    const source=await res.clone().text();
    if(!source.includes('id="qModes"')||!source.includes('id="vh-phoneme-loader"'))return res;
    const cache=await caches.open(SHELL_CACHE).catch(()=>null);
    const previous=await cache?.match('./index.html');
    if(previous&&await previous.text()===source)return res;
    if(cache){
     await cache.put('./index.html',res).catch(()=>{});
     event.waitUntil(Promise.allSettled(SHELL.slice(1).filter(path=>!path.endsWith('.wasm')).map(path=>cache.add(new Request(new URL(path,scope),{cache:'reload'})))));
    }
    return new Response(source,{headers:{'Content-Type':'text/html; charset=utf-8','X-VocaNomi-Changed':'1'}});
   }
   return res;
  })());
  return;
 }
 const deep=request.mode==='navigate'&&new RegExp('^(?:tieng-anh-[6-9]|eng[6-9]|c[a-z0-9]+)/(?:home|learn|list|quiz|game|ai|class|ranking|programs|settings|lab|dex|help|edit)(?:/[a-zA-Z0-9_-]+){0,2}/?$').test(relative);
 if(deep||request.mode==='navigate'&&(relative===''||relative==='index.html')){
  event.respondWith((async()=>{
   const cache=await caches.open(SHELL_CACHE).catch(()=>null);
   const saved=await cache?.match('./index.html').catch(()=>null);
   const controller=new AbortController();
   const timeout=saved?setTimeout(()=>controller.abort(),5000):null;
   try{
    const response=await fetch(deep?new URL('index.html',scope):request,{signal:controller.signal});
    if(!response.ok)return saved||response;
    if(cache&&!response.redirected&&response.headers.get('content-type')?.includes('text/html')){
     event.waitUntil(cache.put('./index.html',response.clone()).catch(()=>{}));
    }
    return response;
   }catch(error){return saved||Response.error()}
   finally{clearTimeout(timeout)}
  })());
  return;
 }
 if(!relative.startsWith('img/')&&!relative.startsWith('pronunciada/')&&!SHELL.some(path=>path.slice(2)===relative))return;
 event.respondWith((async()=>{
  const shell=SHELL.some(path=>path.slice(2)===relative);
  const cache=await caches.open(shell?SHELL_CACHE:ASSET_CACHE).catch(()=>null);
  const cached=await cache?.match(request,{ignoreSearch:shell}).catch(()=>null);
  if(cached)return cached;
  try{
   const response=await fetch(request);
   if(cache&&response.status===200&&response.headers.get('content-type')?.startsWith('image/')&&relative.startsWith('img/'))event.waitUntil(cache.put(request,response.clone()).catch(()=>{}));
   return response;
  }catch(error){return Response.error()}
 })());
});
