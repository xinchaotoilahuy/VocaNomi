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
 return inferredRepo();
}
function newer(candidate,current){
 const a=candidate.replace(/^v/,'').split('.').map(Number),b=current.split('.').map(Number);
 if(a.length!==3||b.length!==3||[...a,...b].some(v=>!Number.isInteger(v)))return false;
 for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i];
 return false;
}
async function openCenter(){
 const overlay=document.createElement('div');overlay.className='gate';overlay.style.zIndex='30000';
 const card=document.createElement('div');card.className='gbox';card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-label','Tải và cập nhật');
 const title=document.createElement('div');title.className='lbl';title.textContent='Tải và cập nhật VocaNomi';
 const status=document.createElement('p');status.className='note';status.textContent='Đang kiểm tra bản mới…';
 const content=document.createElement('div');content.className='row';content.style.flexDirection='column';content.style.alignItems='stretch';
 const close=document.createElement('button');close.type='button';close.className='btn';close.textContent='Đóng';close.onclick=()=>overlay.remove();
 overlay.onclick=e=>{if(e.target===overlay)overlay.remove()};overlay.onkeydown=e=>{if(e.key==='Escape')overlay.remove()};
 card.append(title,status,content,close);overlay.append(card);document.body.append(overlay);close.focus();
 const repo=await configuredRepo();
 if(!validRepo(repo)){status.textContent='Chưa cấu hình kho GitHub cho ứng dụng. Thêm tên kho vào desktop-release.json.';return}
 try{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  let response;try{response=await fetch('https://api.github.com/repos/'+repo+'/releases/latest',{signal:controller.signal,cache:'no-store',credentials:'omit'})}finally{clearTimeout(timer)}
  if(!response.ok)throw Error(response.status===404?'Chưa có bản phát hành công khai.':'Không tải được bản phát hành (HTTP '+response.status+').');
  const release=await response.json();if(!/^v\d+\.\d+\.\d+$/.test(release.tag_name)||!Array.isArray(release.assets))throw Error('Thông tin bản phát hành không hợp lệ.');
  const info=await window.VocaNomiDesktop?.info();
  status.textContent=info?(newer(release.tag_name,info.version)?'Có bản mới '+release.tag_name+' · Bản hiện tại '+info.version+'.':'Bản hiện tại '+info.version+' · Bản mới nhất '+release.tag_name+'.'):'Bản mới nhất '+release.tag_name+'. Chọn bộ cài phù hợp:';
  const targets=[['win','x64','exe','Windows 64-bit'],['mac','arm64','dmg','macOS Apple Silicon'],['mac','x64','dmg','macOS Intel'],['linux','x64','AppImage','Linux 64-bit']];
  for(const [platform,arch,ext,label] of targets){
   const name='VocaNomi-'+release.tag_name.slice(1)+'-'+platform+'-'+arch+'.'+ext;
   const asset=release.assets.find(item=>item.name===name&&item.state==='uploaded');
   if(!asset)continue;
   let url;try{url=new URL(asset.browser_download_url)}catch(_){continue}
   if(url.origin!=='https://github.com'||decodeURIComponent(url.pathname)!=='/'+repo+'/releases/download/'+release.tag_name+'/'+name)continue;
   const link=document.createElement('a');link.className='btn';link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=(info&&info.platform==={win:'win32',mac:'darwin',linux:'linux'}[platform]&&info.arch===arch?'Tải bản phù hợp · ':'Tải ')+label;content.append(link);
  }
  if(!content.children.length)status.textContent='Bản phát hành chưa có bộ cài phù hợp.';
  else if(info){const note=document.createElement('p');note.className='note';note.textContent='Mở tệp vừa tải để cài bản mới.';content.append(note)}
 }catch(error){status.textContent=error.message||'Chưa kết nối được GitHub.'}
}
document.addEventListener('click',event=>{
 if(!event.target.closest('#tSettings'))return;
 setTimeout(()=>{const card=document.querySelector('#settingsSheet .cfg-card');if(!card||card.querySelector('#vh-desktop-downloads'))return;
 const button=document.createElement('button');button.type='button';button.id='vh-desktop-downloads';button.className='tool';button.textContent='Tải và cập nhật';button.onclick=openCenter;card.append(button)},0);
});
})();
