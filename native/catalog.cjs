// Only data is compiled into the binary. Never execute scripts from an exported curriculum.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), out = process.argv[2];
const source = fs.readFileSync(path.join(root,'index.html'),'utf8');
function constant(name) {
  const line = source.split('const '+name+'=')[1]?.split('\n')[0].trim();
  assert(line, 'Missing '+name);
  return JSON.parse(line.replace(/;$/, ''));
}
const published = JSON.parse(source.match(/<script id="vh-published"[^>]*>([\s\S]*?)<\/script>/)[1]);
const kv = published.kv;
const patches = JSON.parse(source.match(/const patches=(\{"6":.*?\});/)[1]);
const images = new Map([...source.matchAll(/const (\w+)="(img\/[\w.-]+)";/g)].map(m=>[m[1],m[2]]));
const maps = source.match(/const G6_PPT_IMAGES=Object.assign\((.*)\);/)[1].replace(/:(\w+)(?=,|})/g,(_,id)=>{
  assert(images.has(id), 'Missing image mapping '+id);
  return ':'+JSON.stringify(images.get(id));
});
const g6 = Object.assign({},...JSON.parse('['+maps+']'));
const trim = constant('G6_TRIMMED_IMAGES');
const parts = [], offsets = new Map();
let length = 0;
function pack(src) {
  if(!src) return '';
  if(offsets.has(src)) return offsets.get(src);
  let bytes;
  if(/^img\/[\w-]+\.(?:webp|png|jpe?g)$/i.test(src)) {
    const file = path.join(root,src);
    if(!fs.existsSync(file)) return '';
    bytes = fs.readFileSync(file);
  } else if(/^data:image\/(webp|png|jpe?g);base64,/.test(src)) bytes = Buffer.from(src.split(',')[1],'base64');
  else return /^vhimg:[\w-]+$/.test(src) ? src : '';
  const key = length+'-'+bytes.length;
  offsets.set(src,key); length+=bytes.length; parts.push(bytes); return key;
}
const colors = JSON.parse(kv.st9progcolors||'{}');
const courses = [6,7,8,9].map(n=>({id:'eng'+n,name:'Tiếng Anh '+n,sub:'Global Success',n}))
  .concat(JSON.parse(kv.st9progs||'[]').filter(p=>!/^eng[6-9]$/.test(p.id)));
for(const c of courses) {
  const n=c.n, prefix=n?'st'+n+':':'st9:p'+c.id+':';
  c.prefix=prefix; c.color=colors[c.id]||c.color||'#965f2c';
  const builtin = n ? constant('BUILTIN'+(n===9?'':n)) : [];
  const art = new Map();
  for(const u of builtin) u.words=u.words.map(([en,pos,ipa,vi,img])=>{
    let src=img||(n===6?g6[u.id]?.[en.toLowerCase()]:'');
    if(n===6&&['u1','u2'].includes(u.id)) src=trim[src]||src;
    art.set(u.id+'|'+en.toLowerCase(),src);
    return {en,pos,ipa,vi};
  });
  c.units=kv[prefix+'units']?JSON.parse(kv[prefix+'units']):builtin;
  for(const [id,i,en,field,from,to] of patches[n]||[]) {
    const w=c.units.find(u=>u.id===id)?.words[i];
    if(w?.en===en&&w[field]===from) w[field]=to;
  }
  for(const u of c.units) {
    u.no=String(u.no??'');
    for(const w of u.words) {
      assert(w.en && w.vi, 'Missing vocabulary in '+u.id);
      w.image=pack(w.image)||pack(art.get(u.id+'|'+w.en.toLowerCase()));
    }
  }
}
const backend=source.match(/window\.VH18_CONFIG=\{backendUrl:"(https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec)"/)[1];
const repo=process.env.GITHUB_REPOSITORY||require('../desktop-release.json').repository;
assert(/^[\w.-]+\/[\w.-]+$/.test(repo));
assert(courses.slice(0,4).every(c=>c.units.length));
fs.writeFileSync(path.join(out,'catalog.json'),JSON.stringify({courses,backend,repo,version:published.ver}));
fs.writeFileSync(path.join(out,'art.bin'),Buffer.concat(parts));
console.log(courses.map(c=>[c.name,c.units.length,c.units.flatMap(u=>u.words).length]),offsets.size,'offline illustrations');
// Use the same SVG artwork as the sidebar, settings and flashcard in index.html.
const controls = source.split('<nav class="tabs"')[1].split('</aside>')[0];
const icons = controls.match(/<svg\b.*?<\/svg>/g);
assert.equal(icons.length,10);
icons.push(source.match(/const SPK='(<svg.*?<\/svg>)/)[1]);
icons.push(source.match(/class="account-entry".*?(<svg.*?<\/svg>)/)[1]);
icons.push(require('./mascot.cjs')('u1|Community'));
icons.forEach((svg,i)=>fs.writeFileSync(path.join(out,i+'.svg'),svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ').replaceAll('currentColor','#fff')));
