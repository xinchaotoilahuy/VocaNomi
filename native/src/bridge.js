(()=>{
 if(window!==top||!['tauri://localhost','http://tauri.localhost','https://tauri.localhost'].includes(location.origin))return;
 const send=op=>window.__TAURI_INTERNALS__.invoke('desktop',{op});
 const update=Object.fromEntries(['check','status','download','install'].map(op=>[op,()=>send(op)]));
 window.VocaNomiDesktop={info:()=>send('info'),update};
 addEventListener('DOMContentLoaded',()=>{
  if(document.getElementById('tSettings') && window.VHPhoneme)send('ready');
  const check=()=>update.check().then(s=>{if(s.phase==='available')document.getElementById('tSettings')?.classList.add('vh-update-available')}).catch(()=>{});
  addEventListener('online',check);
  setTimeout(check,5000);
 });
})();
