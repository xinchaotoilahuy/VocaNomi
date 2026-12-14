'use strict';
let scorer;
var Module={
 locateFile:path=>new URL(path,self.location.href).href,
 onRuntimeInitialized:()=>postMessage({type:'runtime'}),
 onAbort:()=>postMessage({type:'failed'})
};
importScripts('pronunciada.js','pronunciada-wasm-main.js');
self.onmessage=({data})=>{
 const {type,id}=data;
 try{
  if(type==='init'){
   scorer=createPronunciationScorer(Module,data.model,data.bundle);
   postMessage({type:'ready'});
  }else if(type==='score'){
   const result=scorer.score(data.samples,16000,data.target,0.5);
   if(result.error)throw Error(result.error);
   postMessage({type:'result',id,result});
  }
 }catch(e){
  const message=String(e.message||e);
  postMessage(type==='init'?{type:'error',message}:{type:'result',id,error:message});
 }
};
