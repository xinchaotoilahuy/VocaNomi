let domTime=0;
addEventListener('DOMContentLoaded',()=>{domTime=Math.round(performance.now())});
const monitor=setInterval(async()=>{
 const state=window.VHPhoneme?.status()?.state;
 if(!['ready','error'].includes(state))return;
 clearInterval(monitor);
 const mode=document.querySelector('iframe[src*="pronunciada/engine"]')?.contentDocument?.documentElement.dataset.runtime;
 const info=await window.VocaNomiDesktop?.info();
 const target=await window.VHPhoneme.target('Hello world').catch(()=>null);
 const ok=target?.words?.length===2&&state==='ready'&&navigator.mediaDevices&&info?.version&&document.querySelector('#tSettings');
 const op='test:'+(ok?'ok':state)+' '+mode+' DOM='+domTime+'ms ready='+Math.round(performance.now())+'ms';
 window.__TAURI_INTERNALS__.invoke('desktop',{op});
},200);
