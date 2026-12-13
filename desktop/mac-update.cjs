'use strict';
// An ad-hoc signed app cannot use Squirrel.Mac's publisher-identity check.
// Use a user-writable, same-volume staged bundle, never sudo or quarantine removal.
const fs=require('node:fs/promises'),disk=require('node:fs'),path=require('node:path');
const {execFile,spawn}=require('node:child_process'),{promisify}=require('node:util');
const run=promisify(execFile),ID='com.vocanomi.desktop';
const plist=async(bundle,key)=>(await run('/usr/libexec/PlistBuddy',['-c','Print :'+key,path.join(bundle,'Contents','Info.plist')])).stdout.trim();
async function validate(bundle,version){
 const st=await fs.lstat(bundle);if(!st.isDirectory()||st.isSymbolicLink())throw Error('Bundle không hợp lệ.');
 if(await plist(bundle,'CFBundleIdentifier')!==ID||await plist(bundle,'CFBundleShortVersionString')!==version)throw Error('Sai định danh hoặc phiên bản ứng dụng.');
 await run('/usr/bin/codesign',['--verify','--deep','--strict',bundle],{timeout:120000});
}
async function installedBundle(exe,version){
 const target=path.resolve(exe,'../../..');
 if(!target.endsWith('.app')||target.includes('/AppTranslocation/')||target.startsWith('/Volumes/')||await fs.realpath(target)!==target)throw Error('Hãy mở VocaNomi đã cài trong Applications, không mở từ DMG.');
 await validate(target,version);
 await fs.access(path.dirname(target),disk.constants.W_OK);await fs.access(target,disk.constants.W_OK);
 return target;
}
async function prepareMac({exe,current,version,archive}){
 const target=await installedBundle(exe,current),stage=await fs.mkdtemp(path.join(path.dirname(target),'.vocanomi-update-'));
 try{await fs.chmod(stage,0o700);const extract=path.join(stage,'extract');await fs.mkdir(extract);await run('/usr/bin/ditto',['-x','-k',archive,extract],{timeout:240000});const next=path.join(extract,'VocaNomi.app');await validate(next,version);return {target,stage,next,current,version};}
 catch(e){await fs.rm(stage,{recursive:true,force:true});throw e;}
}
// The helper runs only after a verified staged bundle and successful workspace flush.
// Keep the previous bundle until the new app acknowledges that its portal loaded.
const HELPER=`#!/bin/sh
set -eu
umask 077
oldpid="$1"; target="$2"; stage="$3"; next="$4"
backup="$stage/previous.app"; ack="$stage/healthy"
count=0
while kill -0 "$oldpid" 2>/dev/null; do
  count=$((count+1)); [ "$count" -lt 60 ] || exit 1; sleep 1
done
[ -d "$target" ] && [ -d "$next" ] && [ ! -e "$backup" ] || { /usr/bin/open -a "$target" || true; exit 1; }
/usr/bin/codesign --verify --deep --strict "$next" || { /usr/bin/open -a "$target" || true; exit 1; }
/bin/mv "$target" "$backup" || { /usr/bin/open -a "$target" || true; exit 1; }
if ! /bin/mv "$next" "$target"; then /bin/mv "$backup" "$target"; /usr/bin/open -a "$target" || true; exit 1; fi
rollback() {
  /bin/mv "$target" "$stage/failed.app" && /bin/mv "$backup" "$target" && /usr/bin/open -a "$target" || true
}
/usr/bin/open -W -n -a "$target" --args --vocanomi-update-ack "$stage" &
launcher=$!
count=0
while [ ! -f "$ack" ]; do
  if ! kill -0 "$launcher" 2>/dev/null; then
    [ -f "$ack" ] && break
    rollback; exit 1
  fi
  count=$((count+1)); if [ "$count" -ge 120 ]; then
    echo 'New app has not acknowledged readiness; previous app retained at:' "$backup"; exit 1
  fi
  sleep 1
done
# Only the private, generated transaction directory is removed after readiness.
/bin/rm -rf "$stage"
`;
async function launchMac(plan,pid=process.pid){
 await validate(plan.next,plan.version);await validate(plan.target,plan.current);
 const helper=path.join(plan.stage,'install.sh');await fs.writeFile(helper,HELPER,{mode:0o700,flag:'wx'});
 const log=await fs.open(path.join(plan.stage,'install.log'),'wx',0o600);
 try{const child=spawn('/bin/sh',[helper,String(pid),plan.target,plan.stage,plan.next],{detached:true,stdio:['ignore',log.fd,log.fd]});await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});child.unref();}finally{await log.close();}
}
async function acknowledgeMac(exe,argv){
 const i=argv.indexOf('--vocanomi-update-ack');if(i<0||!argv[i+1])return false;
 const target=path.resolve(exe,'../../..'),stage=path.resolve(argv[i+1]);
 if(path.dirname(stage)!==path.dirname(target)||!/^\.vocanomi-update-[A-Za-z0-9]+$/.test(path.basename(stage)))return false;
 const st=await fs.lstat(stage);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0||!await fs.stat(path.join(stage,'previous.app')).then(s=>s.isDirectory(),()=>false))return false;
 await fs.writeFile(path.join(stage,'healthy'),'ok\n',{flag:'wx',mode:0o600});return true;
}
module.exports={prepareMac,launchMac,acknowledgeMac,installedBundle,HELPER};
