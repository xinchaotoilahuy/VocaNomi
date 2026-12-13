'use strict';
const fs=require('node:fs/promises'),{createWriteStream,rmSync}=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{Readable,Transform}=require('node:stream'),{pipeline}=require('node:stream/promises');
const macLocal=require('./mac-update.cjs');
const {repoValid,newer,name,channel,baseURL,verifyIndex,verifyUpdaterInfo,releaseCandidates,releaseHas}=require('./update-common.cjs');
function createUpdates({app,net,shell,dialog,ipcMain,getWindow,flushForInstall,allowQuit,resetQuit,config,platform=process.platform,arch=process.arch,env=process.env,loadUpdater=()=>require('electron-updater'),mac=macLocal,exe=process.execPath}){
 const current=app.getVersion(),repo=config.repository,os={win32:'win',darwin:'mac',linux:'linux'}[platform];
 const ext=os==='win'?'exe':os==='mac'?'zip':env.APPIMAGE?'AppImage':'deb';
 let handoff=false;
 let state={phase:'idle',current,version:'',percent:0,message:'',manual:false},busy=false,updater=null,selected=null,macPlan=null,lastCheck=0;
 const set=(phase,extra={})=>{state={...state,phase,...extra};return {...state};};
 const status=()=>({...state});
 const discardPlan=()=>{if(macPlan&&!handoff){try{rmSync(macPlan.stage,{recursive:true,force:true});}catch{}macPlan=null;}};
 app.on?.('will-quit',discardPlan);
 const error=e=>{console.error('VocaNomi update:',e?.message||e);return set('error',{message:'Không thể cập nhật. '+String(e?.message||e).slice(0,180)});};
 async function json(url,limit=500000){const r=await net.fetch(url,{signal:AbortSignal.timeout(25000),cache:'no-store',credentials:'omit',headers:{Accept:'application/json'}});if(!r.ok)throw Error('GitHub HTTP '+r.status);const s=await r.text();if(s.length>limit)throw Error('Update response too large');return JSON.parse(s);}
 async function check(){
  if(busy||['available','ready','installing'].includes(state.phase))return status();
  if(!app.isPackaged||!repoValid(repo)||!os||!['x64','arm64'].includes(arch))return set('unsupported',{message:'Bản chạy thử hoặc chưa cấu hình kho phát hành.'});
  if(state.phase==='current'&&Date.now()-lastCheck<60000)return status();
  busy=true;set('checking',{message:'',percent:0,manual:false});selected=null;discardPlan();
  try{
   const releases=releaseCandidates(await json(`https://api.github.com/repos/${repo}/releases?per_page=100`,12000000));
   const rel=releases.find(r=>releaseHas(r,repo,os,arch,os==='mac'?'dmg':ext));
   if(!rel){lastCheck=Date.now();return set('current',{version:current,message:'Chưa có bản mới cho thiết bị này.'});}
   const version=rel.tag_name.slice(1);lastCheck=Date.now();if(!newer(version,current))return set('current',{version,message:''});
   const base=baseURL(repo,version),idx=verifyIndex(await json(base+'update-index.json'),repo,version,config.updatePublicKey||'');
   if(os==='mac'&&!!config.macSigned!==idx.macSigned)throw Error('Bản cập nhật có loại chữ ký macOS khác bản đã cài.');
   const localMac=os==='mac'&&!config.macSigned;const file=idx.files.find(f=>f.name===name(version,os,arch,ext));
   if(!file||!releaseHas(rel,repo,os,arch,ext))throw Error('Thiếu gói cập nhật phù hợp');selected={version,base,file,localMac};
   if(localMac)await mac.installedBundle(exe,current);
   if(!localMac){
    updater?.removeAllListeners?.();
    const api=loadUpdater(),Ctor={exe:api.NsisUpdater,zip:api.MacUpdater,AppImage:api.AppImageUpdater,deb:api.DebUpdater}[ext];if(typeof Ctor!=='function')throw Error('Trình cập nhật không hỗ trợ định dạng này');
    // Lock feed to this release tag, not /latest, to avoid races during a new publication.
    updater=new Ctor({provider:'generic',url:base,channel:channel(arch,ext),useMultipleRangeRequest:false});updater.autoDownload=false;updater.autoInstallOnAppQuit=false;updater.allowDowngrade=false;updater.allowPrerelease=false;updater.disableDifferentialDownload=true;updater.allowUnverifiedLinuxPackages=false;
    updater.on('error',e=>{if(state.phase==='installing'){resetQuit();error(e);}else console.error('Native updater:',e?.message||e);});
    updater.on('download-progress',p=>{if(state.phase==='downloading')set('downloading',{percent:Math.max(0,Math.min(100,Math.round(p.percent||0)))});});
    const res=await updater.checkForUpdates();if(!res)throw Error('Không đọc được phiên bản');verifyUpdaterInfo(res.updateInfo,version,file);
   }
   return set('available',{version,manual:false,message:''});
  }catch(e){selected=null;return error(e);}finally{busy=false;}
 }
 async function download(){if(busy||state.phase!=='available'||!selected)return status();busy=true;set('downloading',{percent:0,message:''});
  try{if(selected.localMac){
    const {base,file}=selected,dir=await fs.mkdtemp(path.join(app.getPath('temp'),'vocanomi-update-'));const out=path.join(dir,file.name);const hash=crypto.createHash('sha512');let bytes=0;
    try{const r=await net.fetch(base+file.name,{signal:AbortSignal.timeout(20*60*1000),credentials:'omit'});if(!r.ok||!r.body)throw Error('Không tải được gói cập nhật');await pipeline(Readable.fromWeb(r.body),new Transform({transform(chunk,enc,cb){bytes+=chunk.length;if(bytes>file.size)return cb(Error('Unexpected file size'));hash.update(chunk);set('downloading',{percent:Math.floor(bytes/file.size*100)});cb(null,chunk);}}),createWriteStream(out,{flags:'wx',mode:0o600}));if(bytes!==file.size||hash.digest('base64')!==file.sha512)throw Error('Checksum mismatch');set('verifying',{percent:100});macPlan=await mac.prepareMac({exe,current,version:selected.version,archive:out});}finally{await fs.rm(dir,{recursive:true,force:true});}
   }else await updater.downloadUpdate();return set('ready',{percent:100,message:''});
  }catch(e){return error(e);}finally{busy=false;}}
 async function install(){if(busy||state.phase!=='ready')return status();const w=getWindow();if(!w)return status();busy=true;
  try{
   if(!await flushForInstall(w)){resetQuit();return set('ready',{message:'Chưa lưu được dự án. Hãy lưu lại rồi khởi động lại.'});}
   set('installing',{message:''});
   if(selected.localMac){if(!macPlan)throw Error('Thiếu bản cập nhật đã xác minh');await mac.launchMac(macPlan);handoff=true;allowQuit();app.quit();}
   else {allowQuit();updater.quitAndInstall(os==='win',true);}
   return status();
  }catch(e){resetQuit();return error(e);}finally{busy=false;}}
 const allowed=e=>{const w=getWindow();return !!w&&e.sender===w.webContents&&e.senderFrame===w.webContents.mainFrame&&e.senderFrame.url==='vocanomi://app/index.html';};
 for(const [verb,fn] of Object.entries({status,check,download,install}))ipcMain.handle('vocanomi:update:'+verb,(e,...args)=>{if(args.length||!allowed(e))throw Error('Denied');return fn();});
 return {status,check,download,install};
}
module.exports={createUpdates};
