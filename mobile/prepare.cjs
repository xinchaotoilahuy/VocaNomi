'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),web=path.join(__dirname,'www');
fs.mkdirSync(web,{recursive:true});
for(const name of ['index.html','desktop-downloads.js','desktop-release.json','manifest.webmanifest','sw.js','app-icon-192.png','app-icon-512.png','img','pronunciada']){
 const source=path.join(root,name);
 if(!fs.existsSync(source))throw Error('Missing '+name);
 fs.cpSync(source,path.join(web,name),{recursive:true});
}
