'use strict';
const crypto=require('node:crypto');
const repoValid=s=>typeof s==='string'&&/^[\w.-]+\/[\w.-]+$/.test(s)&&!s.split('/').some(x=>x==='.'||x==='..');
function versionParts(v){if(typeof v!=='string'||!/^\d+\.\d+\.\d+$/.test(v))throw Error('Invalid stable version');const p=v.split('.').map(Number);if(p.some(n=>!Number.isSafeInteger(n)))throw Error('Invalid version');return p;}
function newer(a,b){const x=versionParts(a),y=versionParts(b);for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i];}return false;}
const targets=['win','mac','linux'].flatMap(os=>['x64','arm64'].flatMap(arch=>(os==='win'?['exe']:os==='mac'?['dmg','zip']:['AppImage']).map(ext=>({os,arch,ext}))));
function name(v,os,arch,ext){versionParts(v);if(!targets.some(t=>t.os===os&&t.arch===arch&&t.ext===ext))throw Error('Invalid target');return `VocaNomi-${v}-${os}-${arch}.${ext}`;}
function channel(arch,ext){return `stable-${arch}${ext==='deb'?'-deb':''}`;}
function manifestName(os,arch,ext){return channel(arch,ext)+(os==='mac'?'-mac':os==='linux'?'-linux'+(arch==='x64'?'':'-'+arch):'')+'.yml';}
function baseURL(repo,version){if(!repoValid(repo))throw Error('Invalid repository');versionParts(version);return `https://github.com/${repo}/releases/download/v${version}/`;}
function publicKey(privateB64){return privateB64?crypto.createPublicKey(crypto.createPrivateKey(Buffer.from(privateB64,'base64').toString('utf8'))).export({type:'spki',format:'pem'}).toString():'';}
function validateFileNames(files,version){
 if(!Array.isArray(files)||!files.length||files.length>targets.length)throw Error('No verified installers');
 const names=new Set(files), allowed=new Set(targets.map(t=>name(version,t.os,t.arch,t.ext)));
 if(names.size!==files.length||files.some(n=>!allowed.has(n)))throw Error('Unexpected or duplicate release asset');
 for(const os of ['win','mac','linux'])for(const arch of ['x64','arm64']){
  const group=targets.filter(t=>t.os===os&&t.arch===arch).map(t=>name(version,t.os,t.arch,t.ext));
  const count=group.filter(n=>names.has(n)).length;
  if(count&&count!==group.length)throw Error('Incomplete platform group '+os+' '+arch);
 }
 return names;
}
function releaseCandidates(releases){
 if(!Array.isArray(releases))throw Error('Invalid release list');
 return releases.filter(r=>r&&!r.draft&&!r.prerelease&&/^v\d+\.\d+\.\d+$/.test(r.tag_name)&&Array.isArray(r.assets)).sort((a,b)=>newer(a.tag_name.slice(1),b.tag_name.slice(1))?-1:newer(b.tag_name.slice(1),a.tag_name.slice(1))?1:0);
}
function releaseHas(rel,repo,os,arch,ext){const version=rel.tag_name.slice(1),n=name(version,os,arch,ext),base=baseURL(repo,version);return rel.assets.some(a=>a.name===n&&a.state==='uploaded'&&a.browser_download_url===base+n)&&rel.assets.some(a=>a.name==='update-index.json'&&a.state==='uploaded'&&a.browser_download_url===base+'update-index.json');}
function verifyIndex(envelope,repo,version,key=''){
 if(!envelope||typeof envelope.payload!=='string'||envelope.payload.length>100000)throw Error('Invalid update index');
 if(key&&(!envelope.signature||!crypto.verify(null,Buffer.from(envelope.payload),key,Buffer.from(envelope.signature,'base64'))))throw Error('Chữ ký bản cập nhật không hợp lệ');
 const obj=JSON.parse(envelope.payload);if(obj.schema!==1||obj.repo!==repo||obj.version!==version||!Array.isArray(obj.files)||typeof obj.macSigned!=='boolean')throw Error('Invalid update index');
 validateFileNames(obj.files.map(f=>f.name),version);
 for(const f of obj.files){if(!Number.isSafeInteger(f.size)||f.size<=0||f.size>2*1024**3||typeof f.sha512!=='string'||!/^[A-Za-z0-9+/]{86}==$/.test(f.sha512))throw Error('Invalid update asset '+f.name);}
 return obj;
}
function verifyUpdaterInfo(info,version,file){if(info?.version!==version||!Array.isArray(info.files)||info.files.length!==1)throw Error('Unexpected update metadata');const f=info.files[0];if(f.url!==file.name||f.sha512!==file.sha512||f.size!==file.size||info.path!==file.name||info.sha512!==file.sha512)throw Error('Update metadata mismatch');return true;}
module.exports={validateFileNames,releaseCandidates,releaseHas,repoValid,versionParts,newer,targets,name,channel,manifestName,baseURL,publicKey,verifyIndex,verifyUpdaterInfo};
