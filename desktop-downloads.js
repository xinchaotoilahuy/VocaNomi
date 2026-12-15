(()=>{
'use strict';
const validRepo=value=>/^[\w.-]+\/[\w.-]+$/.test(value)&&!value.split('/').some(part=>part==='.'||part==='..');
function inferredRepo(){
 const match=location.hostname.match(/^([\w-]+)\.github\.io$/i);
 if(!match)return '';
 const segment=location.pathname.split('/').filter(Boolean)[0];
 return match[1]+'/'+(segment&&!segment.endsWith('.html')?segment:match[1]+'.github.io');
}
async function configuredRepo(){
 try{const response=await fetch('./desktop-release.json',{cache:'no-store'});if(response.ok){const config=await response.json();if(validRepo(config.repository))return config.repository}}catch(_){}
 return inferredRepo() || "xinchaotoilahuy/VocaNomi";
}
function newer(candidate,current){
 const a=candidate.replace(/^v/,'').split('.').map(Number),b=current.split('.').map(Number);
 if(a.length!==3||b.length!==3||[...a,...b].some(v=>!Number.isInteger(v)))return false;
 for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i];
 return false;
}
function mobileWeb(){
 const n=navigator;
 return !window.VocaNomiDesktop&&(n.userAgentData?.mobile||/Android|iPhone|iPad|iPod/i.test(n.userAgent||'')||(n.platform==='MacIntel'&&n.maxTouchPoints>1));
}
async function deviceInfo(){
 const native=await window.VocaNomiDesktop?.info();
 if(native)return native;
 const n=navigator,ua=n.userAgent||'';
 let hints={};try{if(n.userAgentData)hints=await n.userAgentData.getHighEntropyValues(['platform','architecture','bitness'])}catch(_){}
 const system=String(hints.platform||n.platform||ua).toLowerCase();
 const platform=system.includes('win')?'win32':system.includes('mac')?'darwin':system.includes('linux')?'linux':'';
 const value=String(hints.architecture||'').toLowerCase();
 let arch=/^(arm|arm64|aarch64)$/.test(value)?'arm64':/^(x86|x64|amd64|x86_64)$/.test(value)&&hints.bitness==='64'?'x64':'';
 if(!arch&&/arm64|aarch64/i.test(ua))arch='arm64';
 if(!arch&&platform==='linux'&&/x86_64|amd64/i.test(ua))arch='x64';
 return {platform,arch};
}
async function openCenter(){
 const overlay=document.createElement('div');overlay.className='gate';overlay.style.zIndex='30000';
 const card=document.createElement('div');card.className='gbox';card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-label','Tải và cập nhật');
 const title=document.createElement('div');title.className='lbl';title.textContent='Tải và cập nhật VocaNomi';
 const status=document.createElement('p');status.className='note';status.textContent='Đang kiểm tra bản mới…';
 const content=document.createElement('div');content.className='row';content.style.flexDirection='column';content.style.alignItems='stretch';
 const close=document.createElement('button');close.type='button';close.className='btn';close.textContent='Đóng';close.onclick=()=>overlay.remove();
 overlay.onclick=e=>{if(e.target===overlay)close.click()};overlay.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close.click()}};
 card.append(title,status,content,close);overlay.append(card);document.body.append(overlay);close.focus();
 const nativeUpdate=window.VocaNomiDesktop?.update;
 if(nativeUpdate){
  let stopped=false,timer,generation=0;
  async function poll(){
   if(stopped)return;
   const id=++generation;
   try{const state=await nativeUpdate.status();if(!stopped&&id===generation)await renderUpdate(state)}
   catch{if(!stopped&&id===generation)await renderUpdate({phase:'error',message:'Không lấy được trạng thái cập nhật.'})}
  }
  const oldClose=close.onclick;close.onclick=()=>{stopped=true;clearTimeout(timer);oldClose()};
  async function renderUpdate(state){
   if(stopped)return;content.replaceChildren();
   const labels={idle:'Sẵn sàng kiểm tra cập nhật.',checking:'Đang kiểm tra phiên bản mới…',current:'Bạn đang dùng phiên bản mới nhất.',available:'Đã có phiên bản '+state.version+'.',downloading:'Đang tải bản cập nhật: '+state.percent+'%',verifying:'Đang kiểm tra bản cập nhật…',ready:'Đã tải xong phiên bản '+state.version+'. Hãy lưu các thay đổi đang chỉnh sửa trước khi khởi động lại.',installing:'Đang cài đặt và khởi động lại…',error:state.message||'Không thể cập nhật.',unsupported:'Bản ứng dụng này chưa hỗ trợ cập nhật tự động.'};
   status.textContent=labels[state.phase]||state.message||'';
   if(state.message&&state.phase!=='error')status.textContent+=' '+state.message;
   const add=(label,action)=>{
    const button=document.createElement('button');button.type='button';button.className='btn primary';button.textContent=label;
    button.onclick=async()=>{
     button.disabled=true;
     try{
      if(action===nativeUpdate.install){
       status.textContent='Đang kiểm tra tiến độ trước khi cài đặt…';
       await window.VHAccounts?.beforeDesktopUpdate?.();
       if(stopped)return;
      }
      timer=setTimeout(poll,50);
      await action();
      clearTimeout(timer);
      await poll();
     }catch(e){clearTimeout(timer);generation++;if(!stopped){status.textContent='Không thể cập nhật: '+e.message;button.disabled=false}}
    };
    content.append(button);
   };
   if(state.phase==='available')add('Tải bản cập nhật',nativeUpdate.download);
   if(state.phase==='ready')add('Cài đặt và khởi động lại',nativeUpdate.install);
   if(['idle','current','error'].includes(state.phase))add('Kiểm tra lại',nativeUpdate.check);
   if(['checking','downloading','verifying','installing'].includes(state.phase))timer=setTimeout(poll,500);
  }
  try{await renderUpdate(await nativeUpdate.check())}catch(error){status.textContent='Không kiểm tra được cập nhật.'}
  return;
 }
 const device=await deviceInfo();
 const repo=await configuredRepo();
 if(!validRepo(repo)){status.textContent='Chưa cấu hình kho GitHub cho ứng dụng. Thêm tên kho vào desktop-release.json.';return}
 try{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  let response;try{response=await fetch('https://api.github.com/repos/'+repo+'/releases/latest',{signal:controller.signal,cache:'no-store',credentials:'omit'})}finally{clearTimeout(timer)}
  if(!response.ok)throw Error(response.status===404?'Chưa có bản phát hành công khai.':'Không tải được bản phát hành (HTTP '+response.status+').');
  const release=await response.json();if(!/^v\d+\.\d+\.\d+$/.test(release.tag_name)||!Array.isArray(release.assets))throw Error('Thông tin bản phát hành không hợp lệ.');
  const info=window.VocaNomiDesktop?device:null;
  status.textContent=info?(newer(release.tag_name,info.version)?'Có bản mới '+release.tag_name+' · Bản hiện tại '+info.version+'.':'Bản hiện tại '+info.version+' · Bản mới nhất '+release.tag_name+'.'):'Bản mới nhất '+release.tag_name+'.';
  const targets=[['win','x64','exe','Windows Intel / AMD 64-bit'],['win','arm64','exe','Windows ARM64'],['mac','arm64','dmg','macOS Apple Silicon'],['mac','x64','dmg','macOS Intel'],['linux','x64','tar.gz','Linux Intel / AMD 64-bit'],['linux','arm64','tar.gz','Linux ARM64']];
  const available=[];
  for(const [platform,arch,ext,label] of targets){
   const version=release.tag_name.slice(1),target=platform+'-'+arch;
   for(const name of ['VocaNomi-'+target+'-'+version+'.'+ext,'VocaNomi-Native-'+version+'-'+target+'.'+ext]){
    const url=new URL('https://github.com/'+repo+'/releases/download/'+release.tag_name+'/'+name);
    if(!release.assets.some(item=>item.name===name&&item.state==='uploaded'&&item.browser_download_url===url.href))continue;
    available.push({platform,arch,label,url:url.href});
    break;
   }
  }
  const os={win32:'win',darwin:'mac',linux:'linux'}[device.platform];
  const recommended=available.find(item=>item.platform===os&&item.arch===device.arch);
  const makeLink=(item,primary=false)=>{
   const link=document.createElement('a');link.className='btn'+(primary?' primary':'');link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Tải '+item.label;return link;
  };
  if(recommended){
   content.append(makeLink(recommended,true));
   const others=available.filter(item=>item!==recommended);
   if(others.length){const detail=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Chọn thiết bị khác';detail.append(summary);others.forEach(item=>detail.append(makeLink(item)));content.append(detail)}
  }else{
   const matching=available.filter(item=>item.platform===os);
   status.textContent=matching.length?'Chọn phiên bản phù hợp với máy của bạn.':'Chọn hệ điều hành của bạn.';
   const choices=matching.length?matching:available;choices.forEach(item=>content.append(makeLink(item)));
   if(matching.length<available.length){const detail=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Thiết bị khác';detail.append(summary);available.filter(item=>!choices.includes(item)).forEach(item=>detail.append(makeLink(item)));content.append(detail)}
  
  }

  if(!content.children.length)status.textContent='Bản phát hành chưa có bộ cài phù hợp.';
  else if(info){const note=document.createElement('p');note.className='note';note.textContent='Mở tệp vừa tải để cài bản mới.';content.append(note)}
 }catch(error){status.textContent=error.message||'Chưa kết nối được GitHub.'}
}
document.addEventListener('click',event=>{
 if(mobileWeb()||!event.target.closest('#tSettings'))return;
 setTimeout(()=>{const card=document.querySelector('#settingsSheet .tools');if(!card||card.querySelector('#vh-desktop-downloads'))return;
 const button=document.createElement('button');button.type='button';button.id='vh-desktop-downloads';button.className='tool';button.textContent='Tải và cập nhật';button.onclick=openCenter;const anchor=card.querySelector('#vh-install-app');if(anchor)anchor.after(button);else card.prepend(button)},0);
});
})();
