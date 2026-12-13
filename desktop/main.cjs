'use strict';
const {app,BrowserWindow,protocol,net,session,shell,ipcMain}=require('electron');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const {createUpdates}=require('./updates.cjs');
const macUpdate=require('./mac-update.cjs');
let mainWindow=null;
protocol.registerSchemesAsPrivileged([{scheme:'vocanomi',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
app.whenReady().then(()=>{
 const config=require('../desktop-release.json');
 const updates=createUpdates({app,net,shell,dialog:require('electron').dialog,ipcMain,getWindow:()=>mainWindow,flushForInstall:async()=>true,allowQuit:()=>{},resetQuit:()=>{},config});
 setTimeout(()=>updates.check(),15000);
 ipcMain.handle('vocanomi:info',event=>{if(!event.senderFrame.url.startsWith('vocanomi://app/'))throw Error('Denied');return {version:app.getVersion(),platform:process.platform,arch:process.arch}});
 protocol.handle('vocanomi',request=>{
  const url=new URL(request.url);
  if(url.hostname!=='app')return new Response('Not found',{status:404});
  let name;
  try{name=decodeURIComponent(url.pathname)}catch{return new Response('Bad request',{status:400})}
  const file=path.resolve(root,'.'+name);
  if(file!==root&&!file.startsWith(root+path.sep))return new Response('Forbidden',{status:403});
  return net.fetch(pathToFileURL(file).href);
 });
 session.defaultSession.setPermissionRequestHandler((contents,permission,callback)=>{
  const origin=contents?.getURL()||'';
  callback(origin.startsWith('vocanomi://app/')&&['media','clipboard-sanitized-write'].includes(permission));
 });
 const create=()=>{
  const win=new BrowserWindow({title:'VocaNomi',width:1200,height:850,minWidth:360,minHeight:550,webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true}});
  mainWindow=win;win.on('closed',()=>{if(mainWindow===win)mainWindow=null});
  win.webContents.once('did-finish-load',()=>{if(process.platform==='darwin')macUpdate.acknowledgeMac(process.execPath,process.argv).catch(console.error)});
  win.webContents.setWindowOpenHandler(({url})=>{if(/^https?:/.test(url))shell.openExternal(url);return {action:'deny'}});
  win.webContents.on('will-navigate',(event,url)=>{if(!url.startsWith('vocanomi://app/')){event.preventDefault();if(/^https?:/.test(url))shell.openExternal(url)}});
  if(process.argv.includes('--smoke-test')){
   const timer=setTimeout(()=>{console.error('Smoke test timed out');app.exit(1)},90000);
   win.webContents.once('did-fail-load',()=>{clearTimeout(timer);app.exit(1)});
   win.webContents.once('did-finish-load',async()=>{
    try{
     const result=await win.webContents.executeJavaScript(`(async()=>{await new Promise((resolve,reject)=>{const limit=setTimeout(()=>reject(Error('Pronunciation timeout')),60000);const poll=setInterval(()=>{const state=window.VHPhoneme?.status()?.state;if(state==='ready'||state==='error'){clearInterval(poll);clearTimeout(limit);state==='ready'?resolve():reject(Error('Pronunciation failed'))}},250)});return isSecureContext&&typeof require==='undefined'&&!!navigator.mediaDevices})()`);
     clearTimeout(timer);app.exit(result?0:1);
    }catch(error){console.error(error);clearTimeout(timer);app.exit(1)}
   });
  }
  win.loadURL('vocanomi://app/index.html');
 };
 create();
 app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)create()});
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
