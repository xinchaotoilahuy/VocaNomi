'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const target=process.argv[2],arch=process.argv[3]||process.arch;
if(!['win','mac','linux'].includes(target)||!['x64','arm64'].includes(arch))throw Error('Invalid target');
for(const name of ['pronunciada/models/model.onnx','pronunciada/models/pronunciada-en.bin','app-icon-512.png','desktop-release.json']){
 if(!fs.existsSync(name)||!fs.statSync(name).size)throw Error('Missing required file: '+name);
}
for(const key of ['CSC_LINK','CSC_KEY_PASSWORD','APPLE_ID','APPLE_APP_SPECIFIC_PASSWORD','APPLE_TEAM_ID'])if(!process.env[key])delete process.env[key];
const pkg=require('../package.json'),config=JSON.parse(JSON.stringify(pkg.build));
const release=JSON.parse(fs.readFileSync('desktop-release.json','utf8'));
fs.writeFileSync('desktop/app-update.yml',JSON.stringify({provider:'generic',url:'https://github.com/'+release.repository+'/releases/latest/download/',updaterCacheDirName:'vocanomi-desktop-updater'}));
if(target==='mac'&&!process.env.CSC_LINK){config.mac.identity='-';config.mac.hardenedRuntime=false;config.mac.notarize=false}
fs.writeFileSync('desktop/build-config.json',JSON.stringify(config));
const bin=require('electron-builder/package.json');
const cli=path.resolve(path.dirname(require.resolve('electron-builder/package.json')),typeof bin.bin==='string'?bin.bin:bin.bin['electron-builder']);
function run(command,args){
 const result=spawnSync(command,args,{stdio:'inherit',env:process.env});
 if(result.error)throw result.error;
 if(result.status!==0)throw Error(path.basename(command)+' failed: '+(result.status??result.signal));
}
const macLocal=target==='mac'&&!process.env.CSC_LINK;
const args=[cli,'--config','desktop/build-config.json','--'+target];
if(target==='linux')args.push('AppImage');
args.push('--'+arch,'--publish','never');
if(macLocal)args.push('--dir');
run(process.execPath,args);
// AppImage uses Linux architecture aliases in artifact names. Normalize them
// to the name used by the release manifest and download screen.
if(target==='linux'){
 const alias=arch==='x64'?'x86_64':'aarch64';
 const generated=path.join('dist',`VocaNomi-${pkg.version}-linux-${alias}.AppImage`);
 const expected=path.join('dist',`VocaNomi-${pkg.version}-linux-${arch}.AppImage`);
 if(fs.existsSync(generated))fs.renameSync(generated,expected);
 if(!fs.existsSync(expected))throw Error('Missing Linux installer: '+expected);
}
if(macLocal){
 const dist=path.resolve('dist'),apps=fs.readdirSync(dist,{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>path.join(dist,x.name,'VocaNomi.app')).filter(fs.existsSync);
 if(apps.length!==1)throw Error('Expected one VocaNomi app bundle');
 const app=apps[0],stem=path.join(dist,`VocaNomi-${pkg.version}-mac-${arch}`);
 run('/usr/bin/codesign',['--verify','--deep','--strict',app]);
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'vocanomi-dmg-'));
 try{
  run('/usr/bin/ditto',[app,path.join(temp,'VocaNomi.app')]);
  fs.symlinkSync('/Applications',path.join(temp,'Applications'));
  run('/usr/bin/hdiutil',['create','-ov','-volname','VocaNomi','-srcfolder',temp,'-format','UDZO',stem+'.dmg']);
  run('/usr/bin/hdiutil',['verify',stem+'.dmg']);
  run('/usr/bin/ditto',['-c','-k','--sequesterRsrc','--keepParent',app,stem+'.zip']);
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
}
