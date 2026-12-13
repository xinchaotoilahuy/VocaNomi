'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const c=require('./update-common.cjs'); const repo='xinchaotoilahuy/VocaNomi',v='1.0.10';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'voca-update-'));
try{
 for(const target of c.targets)fs.writeFileSync(path.join(root,c.name(v,target.os,target.arch,target.ext)),'test');
 const r=spawnSync(process.execPath,[path.join(__dirname,'release-index.cjs'),root,v],{env:{...process.env,GITHUB_REPOSITORY:repo,VOCANOMI_UPDATE_SIGN_KEY:''},encoding:'utf8'});assert.equal(r.status,0,r.stderr);
 const idx=c.verifyIndex(JSON.parse(fs.readFileSync(path.join(root,'update-index.json'))),repo,v);assert.equal(idx.files.length,c.targets.length);
 for(const f of idx.files)assert.equal(f.sha512,crypto.createHash('sha512').update('test').digest('base64'));
 assert.throws(()=>c.verifyIndex({payload:JSON.stringify({...idx,repo:'x/y'})},repo,v));
 for(const t of c.targets.filter(t=>t.ext!=='dmg'))assert.ok(fs.existsSync(path.join(root,c.manifestName(t.os,t.arch,t.ext))));
 assert.ok(c.newer('1.0.10','1.0.9'));assert.equal(c.newer('1.0.9','1.0.10'),false);
 console.log('PASS release index, all platform feeds, integrity and version checks');
}finally{fs.rmSync(root,{recursive:true,force:true})}
