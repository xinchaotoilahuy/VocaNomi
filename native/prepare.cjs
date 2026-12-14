const fs=require('fs');
const out='target/www';
fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(out,{recursive:true});
for(const f of ['index.html','manifest.webmanifest','app-icon-192.png','app-icon-512.png','desktop-release.json','desktop-downloads.js','img','pronunciada','sw.js']){
 console.log('cargo:rerun-if-changed=../'+f);
 fs.cpSync('../'+f,out+'/'+f,{recursive:true,filter:p=>!p.endsWith('.DS_Store')});
}
for (const path of ['index.html','desktop-downloads.js','pronunciada/engine.html','pronunciada/models/model.onnx','pronunciada/models/pronunciada-en.bin']) {
 const packaged=fs.readFileSync(out+'/'+path);
 if(!packaged.equals(fs.readFileSync('../'+path)) || (path.includes('/models/') && packaged.length<1000000))throw Error('Incomplete desktop asset: '+path);
}
const png=fs.readFileSync('../app-icon-192.png');
const ico=Buffer.from([0,0,1,0,1,0,192,192,0,0,1,0,32,0,0,0,0,0,22,0,0,0]);
ico.writeUInt32LE(png.length,14);
fs.writeFileSync('target/icon.ico',Buffer.concat([ico,png]));
