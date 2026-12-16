'use strict';
// Run with Node. No live accounts, audio permissions or network required.
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
function extract(begin,end){
 const at=html.indexOf(begin),limit=html.indexOf(end,at);
 assert.ok(at>=0&&limit>at,begin);
 return html.slice(at,limit);
}
async function phoneme(){
 let frame;
 const timers=new Set(), handlers={};
 const ctx={
  isSecureContext:true,location:{origin:'https://localhost'},CustomEvent:class{},
  document:{dispatchEvent(){},getElementById(){},body:{appendChild(f){frame=f}},
    createElement(){return {remove(){},contentWindow:{postMessage(m){this.sent=m}}}}},
  addEventListener(k,f){handlers[k]=f},setTimeout(fn){timers.add(fn);return fn},clearTimeout(fn){timers.delete(fn)},
  Worker:class{
   constructor(url,options){assert.equal(url,'pronunciada/text-worker.js');assert.equal(options.type,'module')}
   postMessage({id,text,lang}){
    assert.equal(lang,'en');
    queueMicrotask(()=>this.onmessage({data:{id,status:200,body:{words:[text]}}}));
   }
   terminate(){}
  }
 };
 ctx.window=ctx;
 vm.runInNewContext(extract('<script id="vh-phoneme-loader">','</script>').split('>').slice(1).join('>'),ctx);
 const engine=ctx.VHPhoneme;
 const send=(type,extra={},source=frame.contentWindow)=>handlers.message({source,origin:ctx.location.origin,data:{source:'vh-phoneme-engine',type,...extra}});
 const a=engine.target('hello');
 assert.equal(a,engine.target('hello'));
 const b=engine.target('world');
 assert.equal((await b).words[0],'world');
 assert.equal((await a).words[0],'hello');
 await assert.rejects(engine.target('  '),/200/);
 const old=frame;
 send('ready');
 const audio={arrayBuffer:async()=>new ArrayBuffer(4)};
 const pending=engine.score(audio,'test');
 await new Promise(setImmediate);
 assert.equal(frame.contentWindow.sent.type,'score');
 send('error',{message:'worker stopped'});
 await assert.rejects(pending,/worker stopped/);
 assert.equal(timers.size,0);
 const retry=engine.start();
 send('ready',{},old.contentWindow);
 assert.equal(engine.status().state,'loading');
 send('ready');await retry;
 const ok=engine.score(audio,'test');
 await new Promise(setImmediate);
 send('result',{id:frame.contentWindow.sent.id,result:93});
 assert.equal(await ok,93);
 assert.equal(timers.size,0);
 send('error');
 const stalled=engine.start();
 [...timers][0]();
 await assert.rejects(stalled,/không phản hồi/);
}
async function sync(){
 for(const phase of ['hash','profile_save','profile_load']){
  let writes=0;
  const ctx={uid:'one',token:'first',user:{},syncing:false,seq:0,metadata:()=>({dirty:true,revision:1}),
   syncIndicator(){},collect:()=>({}),VHPlus:{snapshot:()=>({})},setDraftSyncCapability(){},
   rememberSyncBase(){writes++},saveConflictBackup(){writes++},
   progressWriteId:async()=>{if(phase==='hash')ctx.token='next';return 'id'},
   api:async action=>{if(action===phase)ctx.uid='two';return {revision:2,conflict:phase==='profile_load',progress:{revision:3}}}
  };
  ctx.window=ctx;
  vm.runInNewContext(extract('async function syncNow(force,allowConflict)','function requestSync()'),ctx);
  await assert.rejects(ctx.syncNow(false,false),/đăng nhập đã thay đổi/);
  assert.equal(writes,0);assert.equal(ctx.syncing,false);
 }
}
async function updates(){
 const ctx={uid:'one',user:{},token:'a',timer:null,clearTimeout,syncing:false,metadata:()=>({dirty:true}),syncNow:async()=>{},scheduleSyncRetry(){}};
 vm.runInNewContext(extract('async function beforeDesktopUpdate()', 'window.VHAccounts='),ctx);
 await assert.rejects(ctx.beforeDesktopUpdate(),/đồng bộ xong/);
 ctx.syncNow=async()=>{ctx.metadata=()=>({dirty:false})};
 await ctx.beforeDesktopUpdate();
}
function localExercises(){
 const ctx={window:{},shuffle:a=>a.slice().reverse()};
 vm.runInNewContext(extract('const extraTitles=','window.vhCelebrate='),ctx);
 const questions=ctx.window.vhExtraQuestions;
 const words=[{en:'attic',vi:'gác mái',ipa:'/ætɪk/'},{en:'art gallery',vi:'phòng tranh',ipa:'/ɑːt ɡæləri/'}];
 for(const mode of ['relations','letterpair','readipa']){
  const rows=questions(mode,words);
  assert.equal(rows.length,2);
  for(const q of rows){
   assert.equal(new Set(q.choices).size,q.choices.length);
   const answer=q.choices[q.answer];
   if(mode==='letterpair')assert.ok(q.prompt.replace('__',answer).includes(q.w.en));
   else if(mode==='readipa')assert.equal(answer,q.w.en);
   else assert.equal(answer,q.w.en==='attic'?'room under the roof':'place to see paintings');
  }
 }
 assert.equal(questions('tiles',words)[0].parts.join(' '),'art gallery');
}
function checkEntrances(){
 const code=extract('const EASE={spring:', '/* ===== Dây chuyền');
 const capture=linear=>{
  const calls=[];
  class Element{animate(frames,opts){calls.push({frames,opts})}}
  const context={window:{},HTMLElement:Element,RM:false,CSS:{supports:()=>linear},KeyframeEffect:class{},document:{documentElement:{style:{setProperty(){}}}},cascade(){}};
  vm.runInNewContext(code+`
   for(const [count,start,step] of [[18,60,70],[9,40,60]]){
    enter(new HTMLElement(),1);
    stagger(Array.from({length:count},()=>new HTMLElement()),start,step);
   }
   for(const pair of [
    [{scale:"1 2.1"},{scale:"1 1"}],
    [{opacity:0,scale:.6},{opacity:1,scale:1}],
    [{translate:"-48px 2px",rotate:"-10deg"},{translate:"0 0",rotate:"0deg"}],
    [{transform:"perspective(1200px) rotateX(-14deg)"},{transform:"perspective(1200px) rotateX(0deg)"}]
   ])sp(new HTMLElement(),pair,SP.soft,{delay:7});
   sp(new HTMLElement(),[{translate:"-83px 4px"},{translate:"0 0"}],spring(240,20,-83,300),{fill:'none'});
  `,context);
  return calls;
 };
 // Rapid re-entry should replace only the old scene and share a frame clock.
 const effects=[],frames=[];
 class Target{
  animate(){
   const a={playState:'running',pause(){this.playState='paused'},play(){this.playState='running'},cancel(){this.playState='idle'}};
   effects.push(a);return a;
  }
 }
 const panel=new Target(),row=new Target();
 vm.runInNewContext(code+`
  enter(panel,1);stagger([row],0,35);
  enter(panel,-1);stagger([row],0,35);
 `,{window:{},RM:false,HTMLElement:Target,panel,row,document:{timeline:{currentTime:253}},requestAnimationFrame:f=>frames.push(f),cascade(){}});
 assert.equal(frames.length,1);
 frames[0]();
 assert.equal(effects.length,14);
 assert.ok(effects.slice(0,7).every(a=>a.playState==='idle'));
 assert.ok(effects.slice(7).every(a=>a.playState==='running'&&a.startTime===253));
 const web=capture(true),fallback=capture(false);
 assert.equal(web.length,119);
 assert.equal(web.length,fallback.length);
 const nums=v=>String(v).match(/-?\d*\.?\d+/g).map(Number);
 web.forEach(({frames,opts},i)=>{
  const other=fallback[i];
  for(const k of ['duration','delay','fill'])assert.equal(other.opts[k],opts[k]);
  if(!opts.easing.startsWith('linear(')){
   assert.equal(JSON.stringify(other),JSON.stringify(web[i]));return;
  }
  const samples=opts.easing.slice(7,-1).split(',').map(Number);
  assert.equal(other.opts.easing,'linear');
  assert.equal(other.frames.length,samples.length);
  samples.forEach((t,j)=>{
   for(const key of Object.keys(frames[0])){
    const actual=nums(other.frames[j][key]),end=nums(frames[1][key]);
    nums(frames[0][key]).forEach((start,k)=>assert.ok(Math.abs(actual[k]-(start+(end[k]-start)*t))<1e-6,key));
   }
  });
 });
}
(async()=>{
 checkEntrances();
 localExercises();
 for(const [,attr,js] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(js.trim()&&!/json|module|text\/plain/i.test(attr))new vm.Script(js);
 }
 await phoneme();await sync();await updates();
 console.log('PASS web scripts, speech recovery, account switching and pre-update sync');
})().catch(e=>{console.error(e);process.exitCode=1});
