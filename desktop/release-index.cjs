'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {targets,name,manifestName,verifyIndex,publicKey,validateFileNames}=require('./update-common.cjs');
const version=process.argv[3]||require('../package.json').version, dir=process.argv[2],repo=process.env.GITHUB_REPOSITORY;
async function digest(file,alg,encoding){const h=crypto.createHash(alg);for await(const b of fs.createReadStream(file))h.update(b);return h.digest(encoding);}
(async()=>{
 const expected=fs.readdirSync(dir).sort();validateFileNames(expected,version);
 const files=[];let sums='';for(const n of expected){const p=path.join(dir,n),s=fs.statSync(p);if(!s.isFile()||!s.size)throw Error('Missing '+n);files.push({name:n,size:s.size,sha512:await digest(p,'sha512','base64')});sums+=await digest(p,'sha256','hex')+'  '+n+'\n';}
 const payload=JSON.stringify({schema:1,repo,version,macSigned:false,files});const secret=process.env.VOCANOMI_UPDATE_SIGN_KEY||'';
 const envelope={payload,signature:secret?crypto.sign(null,Buffer.from(payload),crypto.createPrivateKey(Buffer.from(secret,'base64').toString('utf8'))).toString('base64'):''};verifyIndex(envelope,repo,version,publicKey(secret));
 fs.writeFileSync(path.join(dir,'update-index.json'),JSON.stringify(envelope));fs.writeFileSync(path.join(dir,'SHA256SUMS.txt'),sums);
 // JSON is valid YAML. Separate channels avoid collisions across CPU and package type.
 for(const t of targets){if(t.ext==='dmg')continue;const f=files.find(f=>f.name===name(version,t.os,t.arch,t.ext));if(!f)continue;const info={version,files:[{url:f.name,sha512:f.sha512,size:f.size}],path:f.name,sha512:f.sha512,releaseDate:new Date().toISOString()};fs.writeFileSync(path.join(dir,manifestName(t.os,t.arch,t.ext)),JSON.stringify(info,null,2));}
 console.log('Verified '+files.length+' assets; generated update feeds for available platforms, catalog and SHA256SUMS.');
})().catch(e=>{console.error(e);process.exitCode=1;});
