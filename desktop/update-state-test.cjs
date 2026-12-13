'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const c=require('./update-common.cjs'),repo='xinchaotoilahuy/VocaNomi',sha512=crypto.createHash('sha512').update('test').digest('base64');
const names=(ts,version)=>ts.map(t=>c.name(version,t.os,t.arch,t.ext));
const payload=(ns,version)=>JSON.stringify({schema:1,repo,version,macSigned:false,files:ns.map(name=>({name,size:4,sha512}))});
const release=(version,ts)=>({tag_name:'v'+version,draft:false,prerelease:false,assets:[...names(ts,version),'update-index.json'].map(name=>({name,state:'uploaded',browser_download_url:c.baseURL(repo,version)+name}))});
// In-app update state machine: no DMG launch, no installer wizard on Windows,
// no install until the workspace is durably saved, no unverified archive handoff.
(async()=>{
 const {createUpdates}=require('./updates.cjs'),{EventEmitter}=require('node:events'),{acknowledgeMac,HELPER}=require('./mac-update.cjs');
 const next='5.5.9',old='5.4.7',data=Buffer.from('test'),testRoot=fs.mkdtempSync(path.join(os.tmpdir(),'vocanomi-update-check-'));
 try{
  for(const [platform,arch,ext,signed] of [['win32','x64','exe',false],['win32','arm64','exe',false],['darwin','x64','zip',false],['darwin','arm64','zip',false],['darwin','x64','zip',true],['darwin','arm64','zip',true],['linux','x64','AppImage',false],['linux','arm64','AppImage',false]]){
   const o={win32:'win',darwin:'mac',linux:'linux'}[platform],ts=c.targets.filter(t=>t.os===o&&t.arch===arch),file=c.name(next,o,arch,ext),rel=release(next,ts),index=JSON.parse(payload(names(ts,next),next));index.macSigned=signed;
   let allow=false,quit=0,flushed=0,reset=0,launched=0,prepared=0,installed=null,corrupt=false,canSave=false,version=next;const handlers={};
   class Updater extends EventEmitter{constructor(opts){super();assert.equal(opts.url,c.baseURL(repo,next));}async checkForUpdates(){return {updateInfo:{version:next,files:[{url:file,sha512,size:4}],path:file,sha512}};}async downloadUpdate(){this.emit('download-progress',{percent:75});}quitAndInstall(...args){assert.ok(allow);installed=args;}}
   const wc={mainFrame:{url:'vocanomi://app/index.html'}},app=new EventEmitter();Object.assign(app,{isPackaged:true,getVersion:()=>old,getPath:()=>testRoot,quit:()=>quit++});
   const api=createUpdates({app,platform,arch,env:ext==='AppImage'?{APPIMAGE:'/test'}:{},config:{repository:repo,macSigned:signed},net:{fetch:async url=>new Response(url.endsWith('/releases?per_page=100')?JSON.stringify([rel]):url.endsWith('update-index.json')?JSON.stringify({payload:JSON.stringify(index)}):corrupt?'fail':data)},ipcMain:{handle:(k,fn)=>handlers[k]=fn},getWindow:()=>({webContents:wc}),flushForInstall:async()=>{flushed++;return canSave;},allowQuit:()=>allow=true,resetQuit:()=>reset++,loadUpdater:()=>({NsisUpdater:Updater,MacUpdater:Updater,AppImageUpdater:Updater,DebUpdater:Updater}),mac:{installedBundle:async()=>{},prepareMac:async plan=>{prepared++;assert.equal(plan.version,version);assert.equal(fs.readFileSync(plan.archive).toString(),'test');return {stage:fs.mkdtempSync(path.join(testRoot,'stage-'))};},launchMac:async()=>{assert.ok(canSave);launched++;}}});
   assert.equal((await api.check()).phase,'available');assert.equal((await api.install()).phase,'available');assert.equal(flushed,0);
   if(o==='mac'&&!signed){corrupt=true;assert.equal((await api.download()).phase,'error');assert.equal(prepared,0);corrupt=false;assert.equal((await api.check()).phase,'available');}
   assert.equal((await api.download()).phase,'ready');assert.equal((await api.install()).phase,'ready');assert.equal(allow,false);assert.equal(launched,0);assert.equal(installed,null);assert.equal(reset,1);
   canSave=true;assert.equal((await api.install()).phase,'installing');assert.equal(flushed,2);assert.ok(allow);
   if(o==='mac'&&!signed){assert.equal(prepared,1);assert.equal(launched,1);assert.equal(quit,1);assert.equal(installed,null);}else{assert.deepEqual(installed,[o==='win',true]);assert.equal(launched,0);}
   assert.throws(()=>handlers['vocanomi:update:status']({sender:{}}));assert.throws(()=>handlers['vocanomi:update:status']({sender:wc,senderFrame:wc.mainFrame},'path'));assert.equal(handlers['vocanomi:update:status']({sender:wc,senderFrame:wc.mainFrame}).phase,'installing');
  }
  if(process.platform!=='win32'){
   const target=path.join(testRoot,'VocaNomi.app','Contents','MacOS','VocaNomi'),stage=fs.mkdtempSync(path.join(testRoot,'.vocanomi-update-'));fs.chmodSync(stage,0o700);fs.mkdirSync(path.join(stage,'previous.app'));
   assert.equal(await acknowledgeMac(target,['--vocanomi-update-ack',testRoot]),false);assert.equal(await acknowledgeMac(target,['--vocanomi-update-ack',stage]),true);assert.ok(fs.existsSync(path.join(stage,'healthy')));
   assert.equal(spawnSync('/bin/sh',['-n'],{input:HELPER}).status,0);
  }
  console.log('PASS: 8 in-app update paths, checksum rejection, save-before-restart, IPC restrictions and macOS acknowledgment.');
 }finally{fs.rmSync(testRoot,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
