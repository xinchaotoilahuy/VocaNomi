/* VocaNomi - backend tai khoan, lop hoc va tien do tren Drive.
 * Cac tai khoan nguoi dung la rieng cua VocaNomi. Hay trien khai bang tai khoan
 * chu so huu, giu rieng quyen sua bang tinh va thu muc du lieu.
 */
const V18={USERS:'VH18_Users',SESSIONS:'VH18_Sessions',CLASSES:'VH18_Classes',MEMBERS:'VH18_Members',ASSIGN:'VH18_Assignments',MAX_DATA:850000,MAX_CURRICULUM:1000000,SESSION_DAYS:30,BCRYPT_ROUNDS:12};
function khoiTao(){
 const ss=SpreadsheetApp.getActiveSpreadsheet();if(!ss)throw Error('Hãy mở Apps Script từ bảng tính bạn sở hữu.');
 const prop=PropertiesService.getScriptProperties();prop.setProperty('VH18_SHEET_ID',ss.getId());resetRequestSheets_();
 if(!prop.getProperty('VH18_FOLDER_ID')){const f=DriveApp.createFolder('VocHub_V18_DuLieuTaiKhoan');prop.setProperty('VH18_FOLDER_ID',f.getId())}
 users_();sessions_();classes_();members_();assignments_();SpreadsheetApp.flush();
}
// Spreadsheet handles are reused only within a single request, never data or authorization.
let vhRequestSpreadsheet_=null,vhRequestSheets_=null;
function resetRequestSheets_(){vhRequestSpreadsheet_=null;vhRequestSheets_=Object.create(null)}
function sheet_(name,head){
 if(!vhRequestSheets_)resetRequestSheets_();
 if(vhRequestSheets_[name])return vhRequestSheets_[name];
 if(!vhRequestSpreadsheet_){const id=PropertiesService.getScriptProperties().getProperty('VH18_SHEET_ID');if(!id)throw Error('Chủ ứng dụng cần chạy hàm khoiTao trước.');vhRequestSpreadsheet_=SpreadsheetApp.openById(id)}
 let s=vhRequestSpreadsheet_.getSheetByName(name);if(!s){s=vhRequestSpreadsheet_.insertSheet(name);s.appendRow(head);s.setFrozenRows(1)}
 vhRequestSheets_[name]=s;return s
}
function users_(){const s=sheet_(V18.USERS,['uid','username','password_bcrypt','role','recovery_sha256','created','drive_file_id','summary_json','updated','failed','locked_until','email','display_name','avatar']);if(s.getLastColumn()<13)s.getRange(1,12,1,2).setValues([['email','display_name']]);if(s.getLastColumn()<14)s.getRange(1,14).setValue('avatar');return s}
function contentReports_(){return sheet_('VH18_ContentReports',['id','uid','username','grade','unit','word','detail','created','status','request_id'])}
function rankingPrefs_(){return sheet_('VH18_RankingPrefs',['uid','enabled','updated'])}
function teacherRequests_(){return sheet_('VH18_TeacherRequests',['uid','status','created','updated'])}
function sessions_(){return sheet_(V18.SESSIONS,['token_sha256','uid','expires','revoked','created'])}
function classes_(){return sheet_(V18.CLASSES,['code','name','teacher_uid','created'])}
function members_(){return sheet_(V18.MEMBERS,['code','uid','joined','submissions_json'])}
function assignments_(){return sheet_(V18.ASSIGN,['id','code','title','grade','unit','due','goal','created'])}
function classFeedback_(){return sheet_('VH18_ClassFeedback',['key','payload_json','updated'])}
function classroomArchive_(){return sheet_('VH18_ClassroomArchive',['kind','code','subject','created','payload'])}
function archiveClassroom_(kind,code,subject,value){classroomArchive_().appendRow([kind,String(code),String(subject),new Date().toISOString(),JSON.stringify(value)])}
function assignmentById_(code,id,withAnswers){
 const sheet=assignments_(),count=sheet.getLastRow()-1;
 if(count<=0)return null;
 const range=sheet.getRange(2,1,count,1);
 if(typeof range.createTextFinder==='function'){
  const match=range.createTextFinder(String(id)).matchEntireCell(true).matchCase(true).findNext();
  if(!match)return null;
  const values=sheet.getRange(match.getRow(),1,1,sheet.getLastColumn()).getValues()[0];
  return String(values[1])===String(code)?assignmentRow_({v:values},withAnswers):null;
 }
 const row=rows_(sheet).find(x=>String(x.v[0])===String(id)&&String(x.v[1])===String(code));
 return row?assignmentRow_(row,withAnswers):null;
}

function rows_(s){const n=s.getLastRow();return n<2?[]:s.getRange(2,1,n-1,s.getLastColumn()).getValues().map((v,i)=>({v:v,row:i+2}))}
function val_(v,max){return String(v==null?'':v).trim().slice(0,max)}
function parse_(s,f){try{return JSON.parse(String(s||''))}catch(_){return f}}
function cell_(s){s=String(s);return /^[=+\-@]/.test(s)?"'"+s:s}
function hash_(s){const b=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(s),Utilities.Charset.UTF_8);return b.map(x=>('0'+((x+256)%256).toString(16)).slice(-2)).join('')}
function username_(s){s=String(s||'').trim().toLowerCase();if(!/^[a-z0-9_][a-z0-9_.-]{2,31}$/.test(s))throw Error('Tên đăng nhập cần 3–32 ký tự không dấu: chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.');return s}
function passwordCheck_(s){s=String(s||'');const bytes=Utilities.newBlob(s).getBytes().length;if(s.length<8||bytes>72)throw Error('Mật khẩu cần ít nhất 8 ký tự và không quá 72 byte.');return s}
function sessionToken_(t){t=String(t||'');if(!/^[a-f0-9]{64}$/.test(t))throw Error('Phiên đăng nhập không hợp lệ.');return t}
function entropy_(s){s=String(s||'');if(!/^[a-f0-9]{64}$/.test(s))throw Error('Trình duyệt chưa tạo được dữ liệu ngẫu nhiên.');return s}
function recovery_(s){s=String(s||'').trim();if(!/^VHRC-[a-f0-9]{48}$/.test(s))throw Error('Mã khôi phục không hợp lệ.');return s}
function bcryptPassword_(password,seed){
 const entropy=entropy_(seed);let ctr=0;
 VH18_BCRYPT.setRandomFallback(function(n){const out=[];while(out.length<n){const bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,entropy+'|'+Utilities.getUuid()+'|'+Utilities.getUuid()+'|'+(++ctr),Utilities.Charset.UTF_8);bytes.forEach(x=>out.push((x+256)%256))}return out.slice(0,n)});
 return VH18_BCRYPT.hashSync(password,VH18_BCRYPT.genSaltSync(V18.BCRYPT_ROUNDS));
}
function findUser_(name){return rows_(users_()).find(x=>String(x.v[1])===name)||null}
function ensureTeacherApproval_(u){if(String(u.v[3])!=='teacher'||String(u.v[1])==='imadmin')return u;const req=rows_(teacherRequests_()).find(x=>String(x.v[0])===String(u.v[0]));if(req&&String(req.v[1])==='approved')return u;if(!req)teacherRequests_().appendRow([u.v[0],'pending',new Date().toISOString(),'']);users_().getRange(u.row,4).setValue('student');u.v[3]='student';return u}
function userById_(uid){const x=rows_(users_()).find(x=>String(x.v[0])===String(uid));if(!x)throw Error('Tài khoản không tồn tại.');return ensureTeacherApproval_(x)}
function createSession_(uid,token){const tokenHash=hash_(sessionToken_(token)),s=sessions_();if(rows_(s).some(x=>String(x.v[0])===tokenHash))throw Error('Phiên đã tồn tại. Hãy thử lại.');s.appendRow([tokenHash,uid,Date.now()+V18.SESSION_DAYS*86400000,false,new Date().toISOString()])}
function auth_(token){const h=hash_(sessionToken_(token)),x=rows_(sessions_()).find(r=>String(r.v[0])===h&&String(r.v[3])!=='true'&&Number(r.v[2])>Date.now());if(!x)throw Error('Phiên đã hết hạn. Hãy đăng nhập lại.');return userById_(x.v[1])}
function revoke_(token){const h=hash_(sessionToken_(token)),s=sessions_(),x=rows_(s).find(r=>String(r.v[0])===h);if(x)s.getRange(x.row,4).setValue(true)}
function revokeAll_(uid){const s=sessions_();rows_(s).filter(x=>String(x.v[1])===String(uid)&&String(x.v[3])!=='true').forEach(x=>s.getRange(x.row,4).setValue(true))}
function folder_(){const id=PropertiesService.getScriptProperties().getProperty('VH18_FOLDER_ID');if(!id)throw Error('Chủ ứng dụng cần chạy hàm khoiTao trước.');return DriveApp.getFolderById(id)}
function emptyProgress_(){return{revision:0,data:{},summary:{},updated:''}}
function readProgress_(u){try{const data=JSON.parse(DriveApp.getFileById(String(u.v[6])).getBlob().getDataAsString('UTF-8'));if(!data||!Number.isInteger(data.revision)||typeof data.data!=='object'||Array.isArray(data.data))throw Error('invalid');return data}catch(_){throw Error('Không đọc được dữ liệu tài khoản. Hãy liên hệ chủ ứng dụng.')}}
function publicUser_(u){u=ensureTeacherApproval_(u);const req=rows_(teacherRequests_()).find(x=>String(x.v[0])===String(u.v[0]));return{uid:String(u.v[0]),username:String(u.v[1]),role:String(u.v[3]),email:String(u.v[11]||''),displayName:String(u.v[12]||''),avatar:String(u.v[13]||''),teacherStatus:req?String(req.v[1]):'',isAdmin:String(u.v[1])==='imadmin'}}
function checkLocked_(u){if(Number(u.v[10])>Date.now())throw Error('Tạm khóa đăng nhập 15 phút vì nhập sai nhiều lần.')}
function failed_(u){const n=(Number(u.v[9])||0)+1;users_().getRange(u.row,10,1,2).setValues([[n>=8?0:n,n>=8?Date.now()+15*60000:0]])}
function unlocked_(u){users_().getRange(u.row,10,1,2).setValues([[0,0]])}
function validPersonalKey_(k){return /^(?:st[6789]:(?:p[a-zA-Z0-9_-]+:)?(?:known|fav|prog|lab|adaptive|pron|settings|dexSeen|dexPet|dexPetPos)|vhDays|vhplus17:xpDays|vh18:test:[A-Z0-9]{4,12}:[a-zA-Z0-9-]{1,80})$/.test(k)}
function cleanData_(d){if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Dữ liệu tiến độ không hợp lệ.');const out={};Object.keys(d).forEach(k=>{if(validPersonalKey_(k)&&typeof d[k]==='string'&&d[k].length<=V18.MAX_DATA)out[k]=d[k]});if(JSON.stringify(out).length>V18.MAX_DATA)throw Error('Tiến độ quá lớn. Hãy xuất bản sao lưu và liên hệ chủ ứng dụng.');return out}
function safeGrade_(s){return /^(eng[6789]|c[a-z0-9_-]{1,30})$/.test(String(s))?String(s):''}
function safeUnit_(s){return /^(?:u\d{1,2}|c\d{1,20})$/.test(String(s))?String(s):''}
function adaptiveSummary_(x){
 if(!x||typeof x!=='object')return null;
 const bound=(v,max)=>Math.min(max,Math.max(0,Number(v)||0));
 const pairs=(src,keys)=>Object.fromEntries(keys.map(k=>{const v=src&&src[k]||[],n=Math.floor(bound(v[1],10000000));return [k,[Math.floor(bound(v[0],n)),n]]}));
 const days=[1,7,14,30];
 return {skills:pairs(x.skills,['en2vi','vi2en','fill','listen2vi','context']),ret:pairs(x.ret,days)}
}
function summary_(x){x=x||{};const units={};if(x.units&&typeof x.units==='object')Object.keys(x.units).filter(k=>!!safeUnit_(k)).slice(0,99).forEach(k=>units[k]=Math.min(1000,Math.max(0,Number(x.units[k])||0)));const weak=Array.isArray(x.weak)?x.weak.slice(0,8).map(v=>({word:val_(v.word,80),count:Math.min(9999,Math.max(0,Number(v.count)||0))})):[];const days={};if(x.xpDays&&typeof x.xpDays==='object'&&!Array.isArray(x.xpDays))Object.keys(x.xpDays).filter(k=>/^\d{4}-\d{2}-\d{2}$/.test(k)).sort().slice(-35).forEach(k=>days[k]=Math.max(-100000,Math.min(100000,Number(x.xpDays[k])||0)));return{adaptive:adaptiveSummary_(x.adaptive),allXp:Math.max(0,Math.min(10000000,Number(x.allXp)||0)),xpDays:days,grade:safeGrade_(x.grade),units:units,learned:Math.min(100000,Math.max(0,Number(x.learned)||0)),xp:Math.min(10000000,Math.max(0,Number(x.xp)||0)),weekXp:Math.min(100000,Math.max(0,Number(x.weekXp)||0)),week:/^\d{4}-\d{2}-\d{2}$/.test(String(x.week||''))?x.week:'',weak:weak,pronRecognition:x.pronRecognition==null?null:Math.max(0,Math.min(100,Number(x.pronRecognition)||0))}}
function saveProgress_(u,d){
 const old=readProgress_(u),want=Number(d.revision);
 const writeId=/^[a-f0-9]{32}$/.test(String(d.writeId||''))?String(d.writeId):'';
 const receipts=Array.isArray(old.receipts)?old.receipts:[];
 const receipt=writeId&&receipts.find(x=>x.id===writeId);
 if(receipt){users_().getRange(u.row,8,1,2).setValues([[JSON.stringify(old.summary||summary_({})),old.updated||'']]);return{conflict:false,revision:receipt.revision,draftSync:1,replayed:true}}
 if(!Number.isInteger(want)||want!==old.revision)return{conflict:true,revision:old.revision,draftSync:1};
 const next={revision:old.revision+1,data:cleanData_(d.data),summary:summary_(d.summary),updated:new Date().toISOString(),receipts:receipts.slice(-15)};
 if(writeId)next.receipts.push({id:writeId,revision:next.revision});
 DriveApp.getFileById(String(u.v[6])).setContent(JSON.stringify(next));
 users_().getRange(u.row,8,1,2).setValues([[JSON.stringify(next.summary),next.updated]]);
 return{conflict:false,revision:next.revision,updated:next.updated,draftSync:1};
}
function getClass_(code){const s=String(code||'').trim().toUpperCase(),c=rows_(classes_()).find(x=>String(x.v[0])===s);if(!c)throw Error('Không tìm thấy lớp. Hãy kiểm tra mã phòng.');return c}
function teacherOf_(u,c){if((u.v[3]!=='teacher'&&u.v[1]!=='imadmin')||String(c.v[2])!==String(u.v[0]))throw Error('Bạn không có quyền quản lý lớp này.')}
function member_(u,c){return rows_(members_()).find(x=>String(x.v[0])===String(c.v[0])&&String(x.v[1])===String(u.v[0]))||null}
function canReadClass_(u,c){const owner=String(c.v[2])===String(u.v[0]);if(owner&&u.v[3]!=='teacher'&&u.v[1]!=='imadmin')throw Error('Bạn không còn quyền quản lý lớp này.');if(!owner&&!member_(u,c))throw Error('Bạn chưa tham gia lớp này.')}
function week_(){const d=new Date(Date.now()+7*3600000);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return [d.getUTCFullYear(),('0'+(d.getUTCMonth()+1)).slice(-2),('0'+d.getUTCDate()).slice(-2)].join('-')}
function assignmentRow_(x,withAnswers){const cfg=parse_(x.v[8],null),a={id:String(x.v[0]),title:String(x.v[2]),grade:String(x.v[3]),unit:String(x.v[4]),due:String(x.v[5]),goal:Number(x.v[6])||0};if(withAnswers&&Array.isArray(cfg?.recipients))a.recipients=cfg.recipients.map(String);if(cfg&&cfg.kind==='test'&&Array.isArray(cfg.questions)){a.kind='test';a.format=cfg.format;a.types=cfg.types;if(cfg.format==='game')a.gameMode=cfg.gameMode||'boss';a.lockedAnswers=cfg.lockedAnswers===true;a.questions=cfg.questions.map(q=>{const out={type:q.type,prompt:q.prompt,choices:q.choices,audio:q.audio||''};if(withAnswers){out.answer=q.answer;out.explanation=q.explanation||''}return out})}return a}
function assignmentAllowed_(a,uid){return !Array.isArray(a?.recipients)||a.recipients.includes(String(uid))}
function assignmentsFor_(code,withAnswers,uid){return rows_(assignments_()).filter(x=>String(x.v[1])===String(code)).map(x=>assignmentRow_(x,true)).filter(a=>withAnswers||assignmentAllowed_(a,uid)).map(a=>{if(!withAnswers){delete a.recipients;(a.questions||[]).forEach(q=>{delete q.answer;delete q.explanation})}return a}).reverse()}
function assignmentConfig_(d){const format=String(d.format||'quiz'),types=Array.isArray(d.types)?d.types:[],allowed=['vocab','reverse','listen','listen2vi','pronunciation','stress','wordform','context'];if(!['quiz','game'].includes(format)||!types.length||types.some(x=>!allowed.includes(x)))throw Error('Chọn hình thức và nội dung bài kiểm tra.');if(!Array.isArray(d.questions)||d.questions.length<1||d.questions.length>30)throw Error('Bài kiểm tra cần từ 1 đến 30 câu.');const questions=d.questions.map(q=>{const type=String(q.type||''),prompt=val_(q.prompt,300),choices=Array.isArray(q.choices)?q.choices.map(x=>val_(x,180)):[],answer=Number(q.answer);if(!types.includes(type)||!prompt||choices.length<2||choices.length>4||choices.some(x=>!x)||new Set(choices).size!==choices.length||!Number.isInteger(answer)||answer<0||answer>=choices.length)throw Error('Câu hỏi chưa hợp lệ.');return{type,prompt,choices,answer,audio:['listen','listen2vi'].includes(type)?val_(q.audio,180):'',explanation:val_(q.explanation,500)}});const cfg={kind:'test',format,types:[...new Set(types)],questions};
 if(d.gameMode){if(format!=='game'||!['boss','survival','treasure','mix'].includes(d.gameMode))throw Error('Trò chơi chưa hỗ trợ bài giao.');cfg.gameMode=d.gameMode}
 if(d.lockedAnswers===true)cfg.lockedAnswers=true;if(JSON.stringify(cfg).length>45000)throw Error('Bộ câu hỏi quá lớn.');return cfg}
function assignmentAttempt_(code,uid,assignment){
 const sheet=sheet_('VH18_AssignmentAttempts',['key','attempt','answers_json']);
 const key=[code,uid,assignment].map(String).join('|');
 const count=sheet.getLastRow()-1;
 let row=null;
 if(count>0){
  const range=sheet.getRange(2,1,count,1);
  if(typeof range.createTextFinder==='function'){
   const match=range.createTextFinder(key).matchEntireCell(true).matchCase(true).findNext();
   if(match)row=match.getRow();
  }else{
   const index=range.getValues().findIndex(values=>String(values[0])===key);
   if(index>=0)row=index+2;
  }
 }
 if(!row)return{sheet,key,row,token:'',answers:null};
 const [token,data]=sheet.getRange(row,2,1,2).getValues()[0];
 const answers=parse_(data,null);
 if(!Array.isArray(answers))throw Error('Không đọc được bài làm đã lưu.');
 return{sheet,key,row,token:String(token),answers};
}
function validAssignmentChoice_(q,choice){return Number.isInteger(choice)&&(choice===-1&&['listen','listen2vi'].includes(q.type)||choice>=0&&choice<q.choices.length)}
function assignmentChoiceResult_(q,choice){return choice===null?null:{choice,correct:choice===q.answer,skipped:choice===-1}}
function assignmentResult_(a,submitted){
 return{score:submitted.score,total:submitted.total,skipped:submitted.answers.filter(v=>v===-1).length,review:a.questions.map((q,i)=>({type:q.type,prompt:q.prompt,choices:q.choices,selected:submitted.answers[i],answer:q.answer,explanation:q.explanation||''}))};
}
function classInfo_(u,c){
 const code=String(c.v[0]),uid=String(u.v[0]),owner=String(c.v[2])===uid;
 const classMembers=rows_(members_()).filter(x=>String(x.v[0])===code),m=classMembers.find(x=>String(x.v[1])===uid)||null;
 if(owner&&u.v[3]!=='teacher'&&u.v[1]!=='imadmin')throw Error('Bạn không còn quyền quản lý lớp này.');if(!owner&&!m)throw Error('Bạn chưa tham gia lớp này.');
 const a=assignmentsFor_(code,owner,uid);let people=[];
 // Students do not receive the class roster, so avoid loading and computing it.
 if(owner){const week=week_(),lookup={};rows_(users_()).forEach(x=>{lookup[String(x.v[0])]=x});
  people=classMembers.map(x=>{const memberUser=lookup[String(x.v[1])];if(!memberUser)return null;const summary=parse_(memberUser.v[7],{});summary.weekXp=summary.week===week?Number(summary.weekXp)||0:0;
   return{uid:String(memberUser.v[0]),name:String(memberUser.v[1]),displayName:String(memberUser.v[12]||''),summary:summary,updated:String(memberUser.v[8]||''),submissions:parse_(x.v[3],{})}}).filter(Boolean);
 }
 return{code:code,name:String(c.v[1]),owner:owner,assignments:a,submissions:m?parse_(m.v[3],{}):{},people:people}
}
// Email verification: server-side, single-use codes, limits and expiry.
function email_(v){const e=String(v||'').trim().toLowerCase();if(e.length>254||!/^[a-z0-9][a-z0-9.!#$%&'*+\/=?^_`{|}~-]*@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/i.test(e)||e.includes('..'))throw Error('Email chưa hợp lệ.');return e}
function emailUser_(e){return rows_(users_()).find(x=>String(x.v[11]||'').toLowerCase()===e)||null}
function otpSheet_(){return sheet_('VH18_EmailOTP',['key','digest','expires','attempts','sent'])}
function otpSecret_(){const p=PropertiesService.getScriptProperties();let x=p.getProperty('VH18_OTP_SECRET');if(!x){x=Utilities.getUuid()+Utilities.getUuid()+Utilities.getUuid();p.setProperty('VH18_OTP_SECRET',x)}return x}
function otpKey_(purpose,email,subject){return hash_(purpose+'|'+email+'|'+subject)}
function otpHash_(key,code){return hash_(otpSecret_()+'|'+key+'|'+code)}
function sendOtp_(purpose,email,subject){
 const s=otpSheet_(),key=otpKey_(purpose,email,subject),all=rows_(s),now=Date.now(),old=all.find(x=>x.v[0]===key);
 if(old&&now-Number(old.v[4])<60000)throw Error('Vui lòng đợi 60 giây trước khi gửi mã mới.');
 const cache=CacheService.getScriptCache(),hourKey='otp-hour-'+hash_(email).slice(0,40),totalKey='otp-global-hour',count=Number(cache.get(hourKey)||0),total=Number(cache.get(totalKey)||0);
 if(count>=5||total>=100)throw Error('Đã gửi quá nhiều mã. Vui lòng thử lại sau.');
 // UUID supplied by Apps Script; combine two independent UUIDs before reduction.
 const h=hash_(Utilities.getUuid()+'|'+Utilities.getUuid()+'|'+otpSecret_()+'|'+now),code=String(parseInt(h.slice(0,12),16)%1000000).padStart(6,'0');
 const detail=purpose==='register'?{title:'Chào mừng bạn đến VocaNomi!',intro:'Dùng mã dưới đây để xác minh email và hoàn tất đăng ký.',subject:'Mã xác minh đăng ký · VocaNomi'}:purpose==='recover'?{title:'Khôi phục mật khẩu',intro:'Dùng mã dưới đây để đặt lại mật khẩu tài khoản của bạn.',subject:'Mã khôi phục mật khẩu · VocaNomi'}:{title:'Xác minh email của bạn',intro:'Dùng mã dưới đây để thêm hoặc thay đổi email tài khoản.',subject:'Mã xác minh email · VocaNomi'};
 const plain=detail.title+'\n\n'+detail.intro+'\n\nMã xác minh: '+code+'\n\nMã có hiệu lực trong 10 phút và chỉ sử dụng một lần. Không chia sẻ mã này.\n\nNếu bạn không thực hiện yêu cầu này, hãy bỏ qua email.\n\nVocaNomi';
 const html='<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f3f7f2;font-family:Arial,Helvetica,sans-serif;color:#243328">'+
 '<div style="display:none;max-height:0;overflow:hidden;opacity:0">Mã xác minh VocaNomi của bạn có hiệu lực trong 10 phút.</div>'+
 '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f3f7f2"><tr><td align="center" style="padding:32px 16px">'+
 '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:520px;background:#ffffff;border:1px solid #e2eae0;border-radius:24px;overflow:hidden">'+
 '<tr><td style="padding:27px 32px 18px;background:#eaf8df"><span style="display:inline-block;padding:8px 12px;border-radius:12px;background:#58a900;color:#ffffff;font-size:14px;line-height:1;font-weight:bold;letter-spacing:.5px">VOC HUB</span><p style="margin:13px 0 0;color:#47703f;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">Mỗi ngày một chút, tiến bộ thật nhiều</p></td></tr>'+
 '<tr><td style="padding:28px 32px 8px"><h1 style="margin:0 0 12px;color:#203523;font-size:25px;line-height:1.25">'+detail.title+'</h1><p style="margin:0;color:#5c6f60;font-size:15px;line-height:1.6">'+detail.intro+'</p></td></tr>'+
 '<tr><td style="padding:20px 32px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f5faef;border:1px solid #d9edc5;border-radius:16px"><tr><td align="center" style="padding:20px 12px"><p style="margin:0 0 10px;color:#62804f;font-size:11px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase">Mã xác minh của bạn</p><p style="margin:0;color:#387900;font-size:36px;font-weight:bold;letter-spacing:8px;line-height:1.3">'+code+'</p><p style="margin:10px 0 0;color:#64775f;font-size:12px">Hiệu lực 10 phút · Chỉ dùng một lần</p></td></tr></table></td></tr>'+
 '<tr><td style="padding:0 32px 28px"><p style="margin:0 0 12px;color:#526656;font-size:14px;line-height:1.6">Nhập mã này trên màn hình VocaNomi để tiếp tục. Đừng chia sẻ mã với bất kỳ ai.</p><p style="margin:0;color:#849187;font-size:12px;line-height:1.5">Nếu bạn không yêu cầu mã này, bạn có thể bỏ qua email.</p></td></tr></table>'+
 '<p style="margin:18px 0 0;color:#91a093;font-size:12px">VocaNomi · Cùng bạn học mỗi ngày</p></td></tr></table></body></html>';
 MailApp.sendEmail({to:email,subject:detail.subject,body:plain,htmlBody:html,name:'VocaNomi'});
 cache.put(hourKey,String(count+1),3600);cache.put(totalKey,String(total+1),3600);
 const row=[key,otpHash_(key,code),now+600000,0,now];if(old)s.getRange(old.row,1,1,5).setValues([row]);else s.appendRow(row);
}
function verifyOtp_(purpose,email,subject,code){const s=otpSheet_(),key=otpKey_(purpose,email,subject),x=rows_(s).find(r=>r.v[0]===key),now=Date.now();if(!x||Number(x.v[2])<now||Number(x.v[3])>=5)throw Error('Mã không hợp lệ hoặc đã hết hạn. Hãy yêu cầu mã mới.');if(!/^\d{6}$/.test(String(code||''))||otpHash_(key,String(code))!==String(x.v[1])){s.getRange(x.row,4).setValue(Number(x.v[3])+1);throw Error('Mã xác minh chưa đúng.')}s.getRange(x.row,2,1,3).setValues([['',0,5]])}
function requirePassword_(u,p){checkLocked_(u);if(!VH18_BCRYPT.compareSync(String(p||''),String(u.v[2]))){failed_(u);throw Error('Mật khẩu chưa đúng.')}unlocked_(u)}
/* Học liệu chung: một bản có phiên bản riêng cho từng chương trình. */
function curriculumKey_(grade){const g=safeGrade_(grade);if(!g)throw Error('Chương trình không hợp lệ.');return 'VH18_CURRICULUM_'+g}
function curriculumRead_(grade){const id=PropertiesService.getScriptProperties().getProperty(curriculumKey_(grade));if(!id)return{revision:0,units:null};try{const v=JSON.parse(DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8'));if(!v||!Number.isInteger(v.revision)||!Array.isArray(v.units))throw Error('invalid');return v}catch(_){throw Error('Không đọc được học liệu chung. Hãy liên hệ admin.')}}
function curriculumClean_(items){if(!Array.isArray(items)||items.length>100)throw Error('Danh sách Unit không hợp lệ.');const ids=new Set(),out=items.map(u=>{if(!u||!safeUnit_(u.id)||ids.has(String(u.id))||!Array.isArray(u.words)||u.words.length>500)throw Error('Unit không hợp lệ hoặc bị trùng.');ids.add(String(u.id));return{id:String(u.id),no:val_(u.no,12),name:val_(u.name,120),words:u.words.map(w=>{if(!w||typeof w!=='object')throw Error('Từ vựng không hợp lệ.');const en=val_(w.en,160),vi=val_(w.vi,300),image=String(w.image||'');if(!en||!vi||image.length>500000||image&&!/^(?:vhimg:[A-Za-z0-9_-]{10,120}|img\/[a-z0-9_-]+\.(?:webp|png|jpe?g|gif|avif)|data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=]+)$/i.test(image))throw Error('Từ hoặc ảnh chưa hợp lệ.');return{en,vi,pos:val_(w.pos,20),ipa:val_(w.ipa,150),image}})}});if(JSON.stringify(out).length>V18.MAX_CURRICULUM)throw Error('Học liệu quá lớn để đồng bộ.');return out}
function catalogRead_(){const id=PropertiesService.getScriptProperties().getProperty('VH18_CATALOG_ID');if(!id)return{revision:0,programs:[],colors:{}};try{const v=JSON.parse(DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8'));if(!v||!Number.isInteger(v.revision)||!Array.isArray(v.programs)||!v.colors||typeof v.colors!=='object')throw Error('invalid');return v}catch(_){throw Error('Không đọc được danh sách chương trình chung.')}}
function catalogClean_(d){if(!Array.isArray(d.programs)||d.programs.length>100||!d.colors||typeof d.colors!=='object'||Array.isArray(d.colors))throw Error('Danh sách chương trình không hợp lệ.');const seen=new Set(),programs=d.programs.map(q=>{const id=String(q.id||''),name=val_(q.name,120),color=String(q.color||'');if(!/^c[a-z0-9_-]{1,30}$/.test(id)||!name||seen.has(id)||color&&!/^#[0-9a-f]{6}$/i.test(color))throw Error('Chương trình không hợp lệ.');seen.add(id);return{id,name,sub:val_(q.sub,120),color}}),colors={};Object.keys(d.colors).forEach(k=>{const v=String(d.colors[k]);if(safeGrade_(k)&&/^#[0-9a-f]{6}$/i.test(v))colors[k]=v});return{programs,colors}}
// Bộ nhớ đệm ngắn chỉ dành cho học liệu công khai; thao tác ghi vẫn dùng dữ liệu gốc và khóa.
function sharedCacheKey_(kind,grade){return 'vh18:shared:'+kind+(kind==='units'?':'+safeGrade_(grade):'')}
function sharedFastRead_(kind,grade){
 const key=sharedCacheKey_(kind,grade);let cache=null;try{cache=CacheService.getScriptCache();const value=cache.get(key);if(value)return JSON.parse(value)}catch(_){}
 const value=kind==='units'?curriculumRead_(grade):catalogRead_();try{const raw=JSON.stringify(value);if(cache&&raw.length<60000)cache.put(key,raw,20)}catch(_){}return value;
}
function sharedHistory_(){return sheet_('VH18_SharedHistory',['id','kind','grade','revision','editor','saved','file_id'])}
function saveSharedHistory_(kind,grade,current){if(!current||!current.revision)return;const id=Utilities.getUuid(),when=new Date().toISOString(),file=folder_().createFile('hoc-lieu-'+kind+'-'+(grade||'catalog')+'-'+id+'.json',JSON.stringify(current),MimeType.PLAIN_TEXT);sharedHistory_().appendRow([id,kind,grade||'',current.revision,cell_(String(current.editor||'')),when,file.getId()])}
function sharedCacheClear_(kind,grade){try{CacheService.getScriptCache().remove(sharedCacheKey_(kind,grade))}catch(_){}}
function sharedUnitFingerprint_(unit){
 const str=value=>String(value==null?'':value);
 const canonical={id:str(unit.id),no:str(unit.no),name:str(unit.name),words:(unit.words||[]).map(w=>({en:str(w.en),vi:str(w.vi),pos:str(w.pos),ipa:str(w.ipa),image:str(w.image)}))};
 return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(canonical),Utilities.Charset.UTF_8).map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');
}
function action_(act,d,authenticatedUser){d=d||{};
 if(act==='ping')return{service:'VocaNomi',version:18,draftSync:1};
 if(act==='shared_initial'){
  const catalog=sharedFastRead_('catalog'),ids=['eng6','eng7','eng8','eng9'];for(const p of (catalog.programs||[])){const id=safeGrade_(p&&p.id);if(id&&!ids.includes(id))ids.push(id)}if(ids.length>104)throw Error('Danh sách chương trình quá lớn.');const curricula={};let bytes=JSON.stringify(catalog).length;for(const grade of ids){const value=sharedFastRead_('units',grade),size=JSON.stringify(value).length;if(bytes+size>1200000)continue;curricula[grade]=value;bytes+=size}return{catalog,curricula};
 }
 if(act==='shared_snapshot'){
  const catalog=sharedFastRead_('catalog'),curriculum=sharedFastRead_('units',d.grade);
  return{catalog:Number.isInteger(d.catalogRevision)&&d.catalogRevision===catalog.revision?{revision:catalog.revision,unchanged:true}:catalog,curriculum:Number.isInteger(d.curriculumRevision)&&d.curriculumRevision===curriculum.revision?{revision:curriculum.revision,unchanged:true}:curriculum};
 }
 if(act==='curriculum_read'){
  const current=sharedFastRead_('units',d.grade);
  if(Number.isInteger(d.knownRevision)&&d.knownRevision===current.revision)return{revision:current.revision,unchanged:true};
  if(Array.isArray(current.units)&&Array.isArray(d.unitHashes)&&d.unitHashes.length<=100){
   const known=new Map();for(const item of d.unitHashes){if(!item||!safeUnit_(item.id)||!/^[0-9a-f]{64}$/.test(String(item.hash||''))||known.has(String(item.id)))return current;known.set(String(item.id),item.hash)}
   return{revision:current.revision,delta:true,order:current.units.map(u=>u.id),units:current.units.filter(u=>known.get(String(u.id))!==sharedUnitFingerprint_(u))};
  }
  return current;
 }
 if(act==='catalog_read'){const current=sharedFastRead_('catalog');return Number.isInteger(d.knownRevision)&&d.knownRevision===current.revision?{revision:current.revision,unchanged:true}:current}
 if(act==='otp_send_register'){
  const name=username_(d.username),email=email_(d.email);if(findUser_(name))throw Error('Tên đăng nhập đã được sử dụng.');if(emailUser_(email))throw Error('Email đã được sử dụng.');sendOtp_('register',email,name);return{ok:true};
 }
 if(act==='otp_send_recover'){
  const email=email_(d.email),u=emailUser_(email);if(u)sendOtp_('recover',email,String(u.v[0]));return{ok:true};
 }
 if(act==='register'){
  const name=username_(d.username),password=passwordCheck_(d.password),requestedRole=String(d.role||'');if(!['student','teacher'].includes(requestedRole))throw Error('Hãy chọn giáo viên hoặc học sinh.');if(findUser_(name))throw Error('Tên đăng nhập đã được sử dụng.');
  const token=sessionToken_(d.session);entropy_(d.entropy);const email=d.email?email_(d.email):'';if(email){if(emailUser_(email))throw Error('Email đã được sử dụng.');verifyOtp_('register',email,name,d.otp)}
  const pw=bcryptPassword_(password,d.entropy),uid=Utilities.getUuid().replace(/-/g,''),progress=emptyProgress_();
  const f=folder_().createFile(uid+'.json',JSON.stringify(progress),MimeType.PLAIN_TEXT);
  users_().appendRow([uid,name,pw,'student','',new Date().toISOString(),f.getId(),'{}','',0,0,email,'']);if(requestedRole==='teacher')teacherRequests_().appendRow([uid,'pending',new Date().toISOString(),'']);createSession_(uid,token);
  return{user:publicUser_(userById_(uid)),progress:progress,draftSync:1};
 }
 if(act==='login'){
  const ident=String(d.username||'').trim().toLowerCase(),u=ident.includes('@')?emailUser_(email_(ident)):findUser_(username_(ident)),p=passwordCheck_(d.password);if(!u)throw Error('Tên đăng nhập, email hoặc mật khẩu chưa đúng.');checkLocked_(u);
  if(!VH18_BCRYPT.compareSync(p,String(u.v[2]))){failed_(u);throw Error('Tên đăng nhập, email hoặc mật khẩu chưa đúng.')}unlocked_(u);createSession_(u.v[0],d.session);return{user:publicUser_(u),progress:readProgress_(u),draftSync:1};
 }
 if(act==='recover_email'){
  const email=email_(d.email),u=emailUser_(email);if(!u)throw Error('Mã không hợp lệ hoặc đã hết hạn.');const pw=passwordCheck_(d.password),token=sessionToken_(d.session);entropy_(d.entropy);verifyOtp_('recover',email,String(u.v[0]),d.otp);const newHash=bcryptPassword_(pw,d.entropy);
  users_().getRange(u.row,3).setValue(newHash);users_().getRange(u.row,5).setValue('');unlocked_(u);revokeAll_(u.v[0]);createSession_(u.v[0],token);return{user:publicUser_(u),progress:readProgress_(u),draftSync:1};
 }
 const u=authenticatedUser||auth_(d.token);
 if(act==='content_report'){
  const grade=safeGrade_(d.grade),unit=safeUnit_(d.unit),word=val_(d.word,120),detail=val_(d.detail,600),requestId=val_(d.requestId,100),all=rows_(contentReports_());
  if(!grade||!unit||!word||!detail||!requestId)throw Error('Thông tin báo lỗi chưa hợp lệ.');
  const previous=all.find(x=>String(x.v[1])===String(u.v[0])&&String(x.v[9])===requestId);if(previous)return{ok:true,id:String(previous.v[0])};
  if(all.filter(x=>String(x.v[1])===String(u.v[0])&&Date.now()-Date.parse(String(x.v[7]))<86400000).length>=20)throw Error('Bạn đã gửi nhiều báo cáo hôm nay. Hãy thử lại vào ngày mai.');
  const id=Utilities.getUuid();contentReports_().appendRow([id,u.v[0],cell_(u.v[1]),grade,unit,cell_(word),cell_(detail),new Date().toISOString(),'pending',cell_(requestId)]);return{ok:true,id};
 }
 if(act==='content_reports'){
  if(String(u.v[3])!=='teacher'&&String(u.v[1])!=='imadmin')throw Error('Chỉ giáo viên và admin mới xem được báo lỗi.');return{reports:rows_(contentReports_()).filter(x=>String(x.v[8])==='pending').reverse().map(x=>({id:String(x.v[0]),username:String(x.v[2]),grade:String(x.v[3]),unit:String(x.v[4]),word:String(x.v[5]),detail:String(x.v[6]),created:String(x.v[7])}))};
 }
 if(act==='content_report_done'){
  if(String(u.v[3])!=='teacher'&&String(u.v[1])!=='imadmin')throw Error('Chỉ giáo viên và admin mới cập nhật báo lỗi.');const x=rows_(contentReports_()).find(x=>String(x.v[0])===String(d.id));if(!x)throw Error('Không tìm thấy báo lỗi.');contentReports_().getRange(x.row,9).setValue('done');return{ok:true};
 }

 if(act==='teacher_request'){
  if(String(u.v[3])==='teacher')return{status:'approved'};const req=rows_(teacherRequests_()).find(x=>String(x.v[0])===String(u.v[0]));if(req){if(String(req.v[1])!=='pending'){teacherRequests_().getRange(req.row,2).setValue('pending');teacherRequests_().getRange(req.row,3).setValue(new Date().toISOString())}}else teacherRequests_().appendRow([u.v[0],'pending',new Date().toISOString(),'']);return{status:'pending'};
 }
 if(act==='teacher_requests'){
  if(String(u.v[1])!=='imadmin')throw Error('Chỉ admin mới xem được yêu cầu.');const all=rows_(users_()).map(ensureTeacherApproval_),lookup={};all.forEach(x=>lookup[String(x.v[0])]=x);return{requests:rows_(teacherRequests_()).filter(x=>String(x.v[1])==='pending').map(x=>{const person=lookup[String(x.v[0])];return person?{uid:String(x.v[0]),username:String(person.v[1]),displayName:String(person.v[12]||''),created:String(x.v[2]||'')}:null}).filter(Boolean)};
 }
 if(act==='teacher_decide'){
  if(String(u.v[1])!=='imadmin')throw Error('Chỉ admin mới duyệt được yêu cầu.');const id=String(d.uid||''),decision=String(d.decision||'');if(!['approve','reject'].includes(decision))throw Error('Lựa chọn chưa hợp lệ.');const req=rows_(teacherRequests_()).find(x=>String(x.v[0])===id&&String(x.v[1])==='pending');if(!req)throw Error('Yêu cầu không còn chờ duyệt.');const person=userById_(id);if(decision==='approve')users_().getRange(person.row,4).setValue('teacher');teacherRequests_().getRange(req.row,2).setValue(decision==='approve'?'approved':'rejected');teacherRequests_().getRange(req.row,4).setValue(new Date().toISOString());return{ok:true};
 }
 if(act==='shared_history_list'||act==='shared_history_preview'||act==='shared_history_restore'){
  if(String(u.v[3])!=='teacher'&&String(u.v[1])!=='imadmin')throw Error('Chỉ giáo viên đã được duyệt mới xem lịch sử học liệu.');const kind=String(d.kind||''),grade=kind==='units'?safeGrade_(d.grade):'';if(!['units','catalog'].includes(kind)||(kind==='units'&&!grade))throw Error('Loại học liệu không hợp lệ.');
  const entries=rows_(sharedHistory_()).filter(x=>String(x.v[1])===kind&&String(x.v[2])===grade);
  if(act==='shared_history_list')return{entries:entries.slice(-30).reverse().map(x=>({id:String(x.v[0]),revision:Number(x.v[3])||0,editor:String(x.v[4]||''),saved:String(x.v[5]||'')}))};
  const entry=entries.find(x=>String(x.v[0])===String(d.history||''));if(!entry)throw Error('Không tìm thấy phiên bản học liệu.');let saved;try{saved=JSON.parse(DriveApp.getFileById(String(entry.v[6])).getBlob().getDataAsString('UTF-8'))}catch(_){throw Error('Không đọc được bản lưu trên Drive.')}
  if(act==='shared_history_preview')return kind==='units'?{revision:Number(saved.revision)||0,units:saved.units}:{revision:Number(saved.revision)||0,programs:saved.programs,colors:saved.colors};
  const current=kind==='units'?curriculumRead_(grade):catalogRead_(),revision=Number(d.revision);if(!Number.isInteger(revision)||revision!==current.revision)return{conflict:true,revision:current.revision};
  return action_(kind==='units'?'curriculum_write':'catalog_write',kind==='units'?{token:d.token,grade,revision,units:saved.units}:{token:d.token,revision,programs:saved.programs,colors:saved.colors});
 }
 if(act==='catalog_write'){
  if(String(u.v[3])!=='teacher'&&String(u.v[1])!=='imadmin')throw Error('Chỉ giáo viên đã được duyệt mới thay đổi chương trình chung.');const base=Number(d.revision),current=catalogRead_();if(!Number.isInteger(base)||base<0)throw Error('Phiên bản không hợp lệ.');if(base!==current.revision)return{conflict:true,revision:current.revision};const clean=catalogClean_(d),next={revision:current.revision+1,programs:clean.programs,colors:clean.colors,updated:new Date().toISOString(),editor:String(u.v[1])},prop=PropertiesService.getScriptProperties();saveSharedHistory_('catalog','',current);sharedCacheClear_('catalog');let id=prop.getProperty('VH18_CATALOG_ID');if(id)DriveApp.getFileById(id).setContent(JSON.stringify(next));else{id=folder_().createFile('curriculum-catalog.json',JSON.stringify(next),MimeType.PLAIN_TEXT).getId();prop.setProperty('VH18_CATALOG_ID',id)}return{conflict:false,revision:next.revision};
 }
 if(act==='curriculum_write'){
  if(String(u.v[3])!=='teacher'&&String(u.v[1])!=='imadmin')throw Error('Chỉ giáo viên đã được duyệt mới thay đổi học liệu chung.');const grade=safeGrade_(d.grade),base=Number(d.revision);if(!grade||!Number.isInteger(base)||base<0)throw Error('Phiên bản học liệu không hợp lệ.');const current=curriculumRead_(grade);if(current.revision!==base)return{conflict:true,revision:current.revision};const units=curriculumClean_(d.units),next={revision:current.revision+1,units,updated:new Date().toISOString(),editor:String(u.v[1])},prop=PropertiesService.getScriptProperties(),k=curriculumKey_(grade);saveSharedHistory_('units',grade,current);sharedCacheClear_('units',grade);let id=prop.getProperty(k);if(id)DriveApp.getFileById(id).setContent(JSON.stringify(next));else{const f=folder_().createFile('curriculum-'+grade+'.json',JSON.stringify(next),MimeType.PLAIN_TEXT);id=f.getId();prop.setProperty(k,id)}return{conflict:false,revision:next.revision};
 }
 if(act==='account_get')return{user:publicUser_(u)};
 if(act==='account_avatar'){
  const avatar=String(d.avatar||'');
  if(avatar.length>24000||avatar&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(avatar))throw Error('Ảnh đại diện không hợp lệ hoặc quá lớn.');
  users_().getRange(u.row,14).setValue(avatar);
  return{user:publicUser_(userById_(u.v[0]))};
 }
 if(act==='account_update'){const display=val_(d.displayName,80);users_().getRange(u.row,13).setValue(cell_(display));return{user:publicUser_(userById_(u.v[0]))}}
 if(act==='otp_send_email'){requirePassword_(u,d.password);const email=email_(d.email),existing=emailUser_(email);if(existing&&String(existing.v[0])!==String(u.v[0]))throw Error('Email đã được sử dụng.');sendOtp_('change',email,String(u.v[0]));return{ok:true}}
 if(act==='account_email'){requirePassword_(u,d.password);const email=email_(d.email),existing=emailUser_(email);if(existing&&String(existing.v[0])!==String(u.v[0]))throw Error('Email đã được sử dụng.');verifyOtp_('change',email,String(u.v[0]),d.otp);users_().getRange(u.row,12).setValue(email);return{user:publicUser_(userById_(u.v[0]))}}
 if(act==='logout'){revoke_(d.token);return{ok:true}}
 if(act==='profile_load')return{user:publicUser_(u),progress:readProgress_(u),draftSync:1};
 if(act==='profile_save')return saveProgress_(u,d);
 // Older clients may still call this action; global ranking includes all accounts.
 if(act==='ranking_preference')return{enabled:true};
 if(act==='ranking_weekly'||act==='ranking_bundle'){
  const scope=String(d.scope||'global'),week=week_(),today=new Date(Date.now()+7*3600000);today.setUTCHours(0,0,0,0);if(!['global','class'].includes(scope))throw Error('Bảng xếp hạng không hợp lệ.');let members=null;if(scope==='class'){const c=getClass_(d.code);canReadClass_(u,c);members=new Set(rows_(members_()).filter(x=>String(x.v[0])===String(c.v[0])).map(x=>String(x.v[1])))}
  const users=rows_(users_()).filter(x=>String(x.v[0])!==''&&(members?String(x.v[3])==='student'&&members.has(String(x.v[0])):true)).map(x=>({row:x,summary:parse_(x.v[7],{})}));
  function ranking(period){const entries=users.map(({row:x,summary:p})=>({name:String(x.v[12]||x.v[1]),avatar:String(x.v[13]||''),isAdmin:String(x.v[1])==='imadmin',isTeacher:String(x.v[3])==='teacher'&&String(x.v[1])!=='imadmin',xp:period==='all'?Math.max(0,Number(p.allXp??p.xp)||0):period==='week'?(p.week===week?Math.max(0,Number(p.weekXp)||0):0):Math.max(0,Object.entries(p.xpDays||{}).reduce((sum,[date,value])=>{const day=new Date(date+'T00:00:00Z'),age=(today-day)/86400000;return age>=0&&age<Number(period)?sum+(Number(value)||0):sum},0)),self:String(x.v[0])===String(u.v[0])})).sort((a,b)=>Number(a.isAdmin||a.isTeacher)-Number(b.isAdmin||b.isTeacher)||b.xp-a.xp||a.name.localeCompare(b.name,'vi'));let prior=-1,priorGroup=-1,rank=0;entries.forEach((x,i)=>{const group=Number(x.isAdmin||x.isTeacher);if(x.xp!==prior||group!==priorGroup){rank=i+1;prior=x.xp;priorGroup=group}x.rank=rank});return{week,enabled:true,entries,own:entries.find(x=>x.self)||null}}
  if(act==='ranking_weekly')return ranking(['7','30','all'].includes(String(d.period))?String(d.period):'week');
  const periods={},hashes=d.hashes&&typeof d.hashes==='object'?d.hashes:{};for(const period of ['7','30','all']){const value=ranking(period);periods[period]=typeof hashes[period]==='string'&&hashes[period]===vhFastFingerprint_(value)?{unchanged:true}:value}return{periods};
 }
 if(act==='classes_list'){
  const all=rows_(classes_()),lookup={};all.forEach(x=>{lookup[String(x.v[0])]=x});
  const own=all.filter(x=>String(x.v[2])===String(u.v[0])).map(x=>({code:String(x.v[0]),name:String(x.v[1]),owner:true}));
  const joined=rows_(members_()).filter(x=>String(x.v[1])===String(u.v[0])).map(x=>lookup[String(x.v[0])]).filter(Boolean).map(c=>({code:String(c.v[0]),name:String(c.v[1]),owner:false}));return{classes:own.concat(joined)};
 }
 if(act==='class_create'){
  if(u.v[3]!=='teacher'&&u.v[1]!=='imadmin')throw Error('Chỉ tài khoản giáo viên mới tạo được lớp.');const name=val_(d.name,60);if(!name)throw Error('Nhập tên lớp.');let code=Utilities.getUuid().replace(/-/g,'').slice(0,12).toUpperCase();while(rows_(classes_()).some(x=>x.v[0]===code))code=Utilities.getUuid().replace(/-/g,'').slice(0,12).toUpperCase();classes_().appendRow([code,cell_(name),u.v[0],new Date().toISOString()]);return{code:code,name:name};
 }
 if(act==='class_preview'){
  if(u.v[3]!=='student')throw Error('Chỉ tài khoản học sinh tham gia lớp bằng mã phòng.');const c=getClass_(d.code);return{code:String(c.v[0]),name:String(c.v[1]),joined:!!member_(u,c)};
 }
 if(act==='class_join'){
  if(u.v[3]!=='student')throw Error('Chỉ tài khoản học sinh tham gia lớp bằng mã phòng.');const c=getClass_(d.code);if(!member_(u,c)){if(rows_(members_()).filter(x=>String(x.v[0])===String(c.v[0])).length>=200)throw Error('Lớp đã đạt giới hạn 200 học sinh.');const old=rows_(classroomArchive_()).filter(x=>String(x.v[0])==='member'&&String(x.v[1])===String(c.v[0])&&String(x.v[2])===String(u.v[0])).pop(),saved=old?parse_(old.v[4],[]):[];members_().appendRow([c.v[0],u.v[0],new Date().toISOString(),saved[3]||'{}'])}return{code:String(c.v[0]),name:String(c.v[1])};
 }
 if(act==='class_leave'){
  const c=getClass_(d.code),m=member_(u,c);if(!m)throw Error('Bạn chưa tham gia lớp này.');archiveClassroom_('member',c.v[0],u.v[0],m.v);members_().deleteRow(m.row);return{ok:true};
 }
 if(act==='tasks_list'){
  if(u.v[3]!=='student')return{tasks:[]};const tasks=[],allClasses=rows_(classes_()),allAssignments=rows_(assignments_()),lookup={},byClass=new Map();allClasses.forEach(c=>{lookup[String(c.v[0])]=c});allAssignments.forEach(a=>{const id=String(a.v[1]);if(!byClass.has(id))byClass.set(id,[]);byClass.get(id).push(a)});
  rows_(members_()).filter(m=>String(m.v[1])===String(u.v[0])).forEach(m=>{const c=lookup[String(m.v[0])];if(!c)return;const subs=parse_(m.v[3],{});(byClass.get(String(c.v[0]))||[]).forEach(x=>{const full=assignmentRow_(x,true);if(!assignmentAllowed_(full,u.v[0]))return;const a=assignmentRow_(x,false);tasks.push(Object.assign({classCode:String(c.v[0]),className:String(c.v[1]),submitted:!!subs[a.id]},a))})});
  return{tasks:tasks.filter(x=>!x.submitted).reverse()};
 }
 if(act==='class_info')return classInfo_(u,getClass_(d.code));
 if(act==='assign'){
  const c=getClass_(d.code);teacherOf_(u,c);const title=val_(d.title,120),grade=safeGrade_(d.grade),unit=safeUnit_(d.unit),due=val_(d.due,10);if(!title||!grade||!unit||!/^\d{4}-\d{2}-\d{2}$/.test(due))throw Error('Thông tin bài giao chưa hợp lệ.');const cfg=assignmentConfig_(d),requestId=String(d.requestId||'');if(d.recipients!==undefined){if(!Array.isArray(d.recipients)||!d.recipients.length||d.recipients.length>500)throw Error('Chọn ít nhất một học sinh hợp lệ.');const members=new Set(rows_(members_()).filter(x=>String(x.v[0])===String(c.v[0])).map(x=>String(x.v[1]))),recipients=[...new Set(d.recipients.map(String))].sort();if(recipients.some(id=>!members.has(id)))throw Error('Danh sách nhận bài có học sinh không còn trong lớp.');cfg.recipients=recipients;}
  if(requestId&&!/^[a-f0-9]{32}$/.test(requestId))throw Error('Mã gửi bài không hợp lệ.');
  if(requestId){
   const prior=rows_(assignments_()).find(x=>String(x.v[1])===String(c.v[0])&&parse_(x.v[8],{}).requestId===requestId);
   if(prior){const saved=parse_(prior.v[8],{});delete saved.requestId;if(JSON.stringify(saved)!==JSON.stringify(cfg)||String(prior.v[2])!==cell_(title)||String(prior.v[3])!==grade||String(prior.v[4])!==unit||String(prior.v[5])!==due)throw Error('Thông tin lần giao đã thay đổi. Hãy tạo lượt giao mới.');return{id:String(prior.v[0]),replayed:true}}
   cfg.requestId=requestId;
  }
  const id=Utilities.getUuid();assignments_().appendRow([id,c.v[0],cell_(title),grade,unit,due,cfg.questions.length,new Date().toISOString(),JSON.stringify(cfg)]);return{id:id};
 }
 if(act==='assignment_attempt'||act==='assignment_answer'){
  const c=getClass_(d.code),m=member_(u,c);
  if(!m)throw Error('Bạn chưa tham gia lớp này.');
  const a=assignmentById_(c.v[0],d.assignment,true);
  if(!a||a.kind!=='test'||!assignmentAllowed_(a,u.v[0]))throw Error('Không tìm thấy bài giao.');
  const submitted=parse_(m.v[3],{})[a.id];
  if(submitted){
   if(act==='assignment_attempt'&&Array.isArray(submitted.answers))return{submitted:assignmentResult_(a,submitted)};
   throw Error('Bài này đã nộp.');
  }
  const attempt=assignmentAttempt_(c.v[0],u.v[0],a.id);
  if(act==='assignment_attempt'){
   if(!attempt.row){
    // A draft from the previous interface contains selections that have never been graded.
    const draft=!a.lockedAnswers&&Array.isArray(d.legacyAnswers)?d.legacyAnswers:[];
    let synced=[];
    if(!a.lockedAnswers&&!a.questions.every((q,i)=>validAssignmentChoice_(q,draft[i]))){
     try{
      const key='vh18:test:'+String(c.v[0])+':'+a.id;
      const prior=parse_(readProgress_(u).data[key],null);
      if(Array.isArray(prior?.answers)&&prior.answers.length===a.questions.length)synced=prior.answers;
     }catch(_){}
    }
    attempt.answers=a.questions.map((q,i)=>validAssignmentChoice_(q,draft[i])?draft[i]:validAssignmentChoice_(q,synced[i])?synced[i]:null);
    attempt.token=Utilities.getUuid();
    attempt.sheet.appendRow([attempt.key,attempt.token,JSON.stringify(attempt.answers)]);
   }
   return{attempt:attempt.token,results:a.questions.map((q,i)=>assignmentChoiceResult_(q,attempt.answers[i]??null)),answerKeys:a.questions.map(q=>q.answer)};
  }
  if(!attempt.row||attempt.token!==d.attempt)throw Error('Lượt làm đã thay đổi. Hãy mở lại bài.');
  const index=d.index,q=Number.isInteger(index)&&a.questions[index];
  if(!q||!validAssignmentChoice_(q,d.choice))throw Error('Lựa chọn chưa hợp lệ.');
  if(attempt.answers[index]===null){
   attempt.answers[index]=d.choice;
   attempt.sheet.getRange(attempt.row,3).setValue(JSON.stringify(attempt.answers));
  }
  return assignmentChoiceResult_(q,attempt.answers[index]);
 }
 if(act==='submission_review'){
  const c=getClass_(d.code),m=member_(u,c);if(!m)throw Error('Bạn chưa tham gia lớp này.');const a=assignmentById_(c.v[0],d.assignment,true),sub=parse_(m.v[3],{})[String(d.assignment)];if(!a||!assignmentAllowed_(a,u.v[0])||a.kind!=='test'||!sub||!Array.isArray(sub.answers)||sub.answers.length!==a.questions.length)throw Error('Bài này chưa có chi tiết kết quả.');return assignmentResult_(a,sub);
 }
 if(act==='class_feedback_get'||act==='class_feedback_save'){
  const c=getClass_(d.code),owner=String(c.v[2])===String(u.v[0]);let target;
  if(owner){teacherOf_(u,c);target=String(d.member||'');if(!target||!member_({v:[target]},c))throw Error('Không tìm thấy học sinh trong lớp.')}else{if(act==='class_feedback_save'||!member_(u,c))throw Error('Bạn không có quyền xem hoặc sửa nhận xét này.');target=String(u.v[0]);if(d.member&&String(d.member)!==target)throw Error('Bạn không có quyền xem nhận xét này.')}
  const id=String(d.assignment||''),assignment=assignmentById_(c.v[0],id,true);if(!assignment||!assignmentAllowed_(assignment,target))throw Error('Không tìm thấy bài tập trong lớp.');
  const key=String(c.v[0])+'|'+target+'|'+id,sheet=classFeedback_(),entry=rows_(sheet).find(x=>String(x.v[0])===key);
  if(act==='class_feedback_get'){const value=entry?parse_(entry.v[1],{}):{};return{text:String(value.text||''),updated:entry?String(entry.v[2]||''):''}}
  const raw=String(d.text==null?'':d.text).trim();if(raw.length>600)throw Error('Nhận xét tối đa 600 ký tự.');const updated=new Date().toISOString(),payload=JSON.stringify({text:raw});if(entry)sheet.getRange(entry.row,2,1,2).setValues([[payload,updated]]);else sheet.appendRow([key,payload,updated]);return{text:raw,updated};
 }
 if(act==='submission_history'){
  const c=getClass_(d.code),owner=String(c.v[2])===String(u.v[0]);let member;if(owner){teacherOf_(u,c);member=String(d.member||'')}else{if(!member_(u,c)||d.member&&String(d.member)!==String(u.v[0]))throw Error('Bạn không có quyền xem lịch sử này.');member=String(u.v[0])}const assignment=String(d.assignment||'');if(!member||!assignment||!member_({v:[member]},c)||!assignmentAllowed_(assignmentById_(c.v[0],assignment,true),member)||!assignmentById_(c.v[0],assignment,true))throw Error('Không tìm thấy học sinh hoặc bài tập trong lớp.');
  const subject=member+'|'+assignment,entries=rows_(classroomArchive_()).filter(x=>String(x.v[0])==='submission'&&String(x.v[1])===String(c.v[0])&&String(x.v[2])===subject).map(x=>{const value=parse_(x.v[4],{});return{at:String(value.at||''),score:Number(value.score)||0,total:Number(value.total)||0}});return{entries:entries.slice(-30)};
 }
 if(act==='assignment_update'){
  const c=getClass_(d.code);teacherOf_(u,c);const x=rows_(assignments_()).find(r=>String(r.v[0])===String(d.assignment)&&String(r.v[1])===String(c.v[0]));if(!x)throw Error('Không tìm thấy bài giao.');const title=val_(d.title,120),due=val_(d.due,10);if(!title||!/^\d{4}-\d{2}-\d{2}$/.test(due))throw Error('Nhập tên và hạn nộp hợp lệ.');if(d.questions){const id=String(x.v[0]),started=rows_(members_()).some(m=>String(m.v[0])===String(c.v[0])&&!!parse_(m.v[3],{})[id])||rows_(sheet_('VH18_AssignmentAttempts',['key','attempt','answers_json'])).some(r=>String(r.v[0]).startsWith(String(c.v[0])+'|')&&String(r.v[0]).endsWith('|'+id)&&parse_(r.v[2],[]).some(v=>v!==null));if(started)throw Error('Đã có học sinh trả lời. Bạn vẫn có thể sửa tên và hạn, hãy giao bài mới nếu muốn đổi câu hỏi.');const cfg=assignmentConfig_(d),oldCfg=parse_(x.v[8],{});if(Array.isArray(oldCfg.recipients))cfg.recipients=oldCfg.recipients;const attemptSheet=sheet_('VH18_AssignmentAttempts',['key','attempt','answers_json']);for(const attempt of rows_(attemptSheet)){if(String(attempt.v[0]).startsWith(String(c.v[0])+'|')&&String(attempt.v[0]).endsWith('|'+id))attemptSheet.getRange(attempt.row,2,1,2).setValues([[Utilities.getUuid(),JSON.stringify(cfg.questions.map(()=>null))]])}archiveClassroom_('assignment-edit',c.v[0],id,x.v);assignments_().getRange(x.row,3,1,7).setValues([[cell_(title),x.v[3],x.v[4],due,cfg.questions.length,x.v[7],JSON.stringify(cfg)]]);return{ok:true}}assignments_().getRange(x.row,3).setValue(cell_(title));assignments_().getRange(x.row,6).setValue(due);return{ok:true};
 }
 if(act==='assignment_remove'){
  const c=getClass_(d.code);teacherOf_(u,c);const x=rows_(assignments_()).find(r=>String(r.v[0])===String(d.assignment)&&String(r.v[1])===String(c.v[0]));if(!x)throw Error('Không tìm thấy bài giao.');archiveClassroom_('assignment',c.v[0],x.v[0],x.v);assignments_().deleteRow(x.row);return{ok:true};
 }
 if(act==='member_remove'){
  const c=getClass_(d.code);teacherOf_(u,c);const uid=String(d.member||''),m=rows_(members_()).find(r=>String(r.v[0])===String(c.v[0])&&String(r.v[1])===uid);if(!m)throw Error('Không tìm thấy học sinh trong lớp.');archiveClassroom_('member',c.v[0],uid,m.v);members_().deleteRow(m.row);return{ok:true};
 }
 if(act==='submission_reset'){
  const c=getClass_(d.code);teacherOf_(u,c);const m=rows_(members_()).find(r=>String(r.v[0])===String(c.v[0])&&String(r.v[1])===String(d.member));if(!m)throw Error('Không tìm thấy học sinh trong lớp.');const subs=parse_(m.v[3],{});if(!subs[d.assignment])throw Error('Chưa có bài nộp.');const attempt=assignmentAttempt_(c.v[0],d.member,d.assignment);archiveClassroom_('submission',c.v[0],String(d.member)+'|'+String(d.assignment),subs[d.assignment]);if(attempt.row)attempt.sheet.getRange(attempt.row,2,1,2).setValues([[Utilities.getUuid(),JSON.stringify(attempt.answers.map(()=>null))]]);delete subs[d.assignment];members_().getRange(m.row,4).setValue(JSON.stringify(subs));return{ok:true};
 }
 if(act==='submit'){
  const c=getClass_(d.code),m=member_(u,c);if(!m)throw Error('Bạn chưa tham gia lớp này.');const a=assignmentById_(c.v[0],d.assignment,true);if(!a||!assignmentAllowed_(a,u.v[0]))throw Error('Không tìm thấy bài giao.');const subs=parse_(m.v[3],{});
  if(a.kind==='test'){
   const prior=subs[a.id];
   const attempt=assignmentAttempt_(c.v[0],u.v[0],a.id);
   if(attempt.row&&attempt.token!==d.attempt)throw Error('Lượt làm đã thay đổi. Hãy mở lại bài.');
   const answers=attempt.row?attempt.answers:a.lockedAnswers?null:d.answers;
   if(!Array.isArray(answers)||answers.length!==a.questions.length||answers.some((v,i)=>!validAssignmentChoice_(a.questions[i],v)))throw Error('Hãy hoàn thành tất cả câu hỏi trước khi nộp.');
   let submitted=prior;
   if(submitted&&JSON.stringify(submitted.answers)!==JSON.stringify(answers))throw Error('Bài này đã nộp. Giáo viên cần mở lại nếu bạn muốn làm lại.');
   if(!submitted){
    const score=answers.reduce((n,v,i)=>n+(v===a.questions[i].answer?1:0),0);
    submitted={at:new Date().toISOString(),score,total:a.questions.length,skipped:answers.filter(v=>v===-1).length,answers};
    subs[a.id]=submitted;
    members_().getRange(m.row,4).setValue(JSON.stringify(subs));
   }
   return assignmentResult_(a,submitted);
  }
  const p=readProgress_(u).summary||{};if(p.grade!==a.grade||Number((p.units||{})[a.unit]||0)<a.goal)throw Error('Hãy học đủ số từ cô giao trong Unit rồi đồng bộ trước khi nộp.');subs[a.id]={at:new Date().toISOString(),learned:Number(p.units[a.unit])};members_().getRange(m.row,4).setValue(JSON.stringify(subs));return{submissions:subs};
 }
 throw Error('Yêu cầu không được hỗ trợ.');
}
function nvidiaRetryDelay_(response,attempt){
 const headers=response.getAllHeaders();
 const name=Object.keys(headers).find(key=>key.toLowerCase()==='retry-after');
 const value=name?String(headers[name]).trim():'';
 const seconds=value&&Number(value);
 if(value&&Number.isFinite(seconds)&&seconds>=0)return Math.max(1000,seconds*1000);
 const date=value?Date.parse(value):NaN;
 if(Number.isFinite(date))return Math.max(1000,date-Date.now());
 return Math.min(30000,3000*2**attempt);
}
function nvidiaAiComplete_(data){
 const key=PropertiesService.getScriptProperties().getProperty('NVIDIA_API_KEY')||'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';
 if(!key)return {status:403,error:'Máy chủ chưa cấu hình AI.'};
 const messages=data.messages;
 if(!Array.isArray(messages)||!messages.length||messages.length>16||JSON.stringify(messages).length>200000||
    messages.some(m=>!m||!['system','user','assistant'].includes(m.role)||typeof m.content!=='string')){
  return {status:400,error:'Nội dung gửi đến AI không hợp lệ hoặc quá dài.'};
 }
 const images=data.images===undefined?[]:data.images;
 if(!Array.isArray(images)||images.length>1||images.some(x=>typeof x!=='string'||x.length>100000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(x)))return {status:400,error:'Ảnh gửi đến AI không hợp lệ hoặc quá lớn.'};
 if(images.length&&(!messages.some(m=>m.role==='user')||JSON.stringify(messages).length>30000))return {status:400,error:'Nội dung kiểm tra ảnh không hợp lệ.'};
 const visionMessages=messages.map((m,i)=>({role:m.role,content:images.length&&i===messages.map(x=>x.role).lastIndexOf('user')?[{type:'text',text:m.content},...images.map(url=>({type:'image_url',image_url:{url}}))]:m.content}));
 const maxTokens=Math.max(512,Math.min(100000,Number(data.maxTokens)||100000));
 const options={
  method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+key},muteHttpExceptions:true,
  payload:JSON.stringify({model:'nvidia/nemotron-3.5-super-vl-120b-a12b',messages:visionMessages,stream:false,reasoning_effort:data.fast===true?'none':'low',max_tokens:maxTokens,temperature:Math.max(0,Math.min(1,Number(data.temperature)||0.55))})
 };
 // Leave execution time for Apps Script to deliver the response after queueing.
 const started=Date.now(),deadline=started+240000;
 let response,status=429,calls=0,providerMs=0;
 for(let attempt=0;Date.now()<deadline;attempt++){
  const requestStarted=Date.now();
  calls++;
  try{response=UrlFetchApp.fetch('https://integrate.api.nvidia.com/v1/chat/completions',options)}
  catch(_){return {status:502,error:'Kết nối đến AI bị gián đoạn.'}}
  finally{providerMs+=Date.now()-requestStarted}
  status=response.getResponseCode();
  if(status!==429&&status!==503)break;
  const delay=nvidiaRetryDelay_(response,attempt);
  if(Date.now()+delay>=deadline)break;
  Utilities.sleep(delay);
 }
 if(status===429||status===503)return {status,error:'Đã hết thời gian xếp hàng trên máy chủ VocaNomi. AI chưa nhận lượt này.'};
 if(status===401||status===403)return {status,error:'Cấu hình AI chưa được cấp quyền hoặc đã hết hiệu lực.'};
 if(status===404)return {status,error:'Dịch vụ AI chưa truy cập được model.'};
 if(status!==200)return {status,error:'AI trả lỗi HTTP '+status+'.'};
 try{
  const choice=JSON.parse(response.getContentText()).choices[0];
  const content=choice.message.content;
  const answer=(Array.isArray(content)?content.map(part=>part.text||'').join(''):typeof content==='string'?content:'').replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?\s*>/gi,'').replace(/<think(?:ing)?\b[^>]*>[\s\S]*$/gi,'').trim();
  if(typeof answer==='string'&&answer.trim())return {answer,vision:images.length>0,finishReason:choice.finish_reason||'',timing:{totalMs:Date.now()-started,providerMs,calls}};
 }catch(_){}
 return {status:502,error:'AI chưa trả về nội dung.'};
}
function cloudflareImage_(data){
 const properties=PropertiesService.getScriptProperties();
 const account=properties.getProperty('CLOUDFLARE_ACCOUNT_ID')||'8b13661c6f49d58b318c1610d3e7e41a';
 const token=properties.getProperty('CLOUDFLARE_AI_TOKEN')||'cfut_OWzQ3BJHCxvezliuMPHKeMoTcZrGDA1AMVFqi6Fl002335fb';
 const defaults=[{account,token},
  {account:'b112164799bd8cce26b5153cd866b8af',token:'cfut_0IGfrS0JccpzgHv4oUV3FvnMYKJ9Ka15Dom6TcOv684fc29e'},
  {account:'f6771ae51ff11977cb802844d9c18ce0',token:'cfut_2S0ngFC90bAqZNLWGXvkI3yWndAdn1nHp3IyFc6Q2fb26256'},
  {account:'cb850ab5dd42e45e4056bb6cf5641b59',token:'cfut_csYkM6d64LsuMMlebvDk3Wwc75T0UIcsZKGYVcWgfe92f2ab'}];
 let configured=[];try{configured=JSON.parse(properties.getProperty('CLOUDFLARE_AI_ACCOUNTS')||'[]')}catch(_){}if(!Array.isArray(configured))configured=[];
 const accounts=[...defaults,...configured].filter(x=>x&&/^[a-f0-9]{32}$/i.test(String(x.account||''))&&/^[A-Za-z0-9_-]{20,256}$/.test(String(x.token||''))).filter((x,i,a)=>a.findIndex(y=>y.account===x.account&&y.token===x.token)===i);
 const prompt=String(data.prompt||'').trim(),negative=String(data.negative_prompt||'').trim();
 if(!accounts.length)throw Error('Máy chủ chưa cấu hình Cloudflare AI.');
 if(!prompt||prompt.length>1600||negative.length>350)throw Error('Mô tả ảnh chưa hợp lệ.');
 const combined=(prompt+(negative?'. Avoid: '+negative:'')).slice(0,2048);
 const boundary='vh'+Utilities.getUuid().replace(/-/g,'');
 const fields={prompt:combined,width:'512',height:'512'};
 const body=Object.keys(fields).map(name=>'--'+boundary+'\r\nContent-Disposition: form-data; name="'+name+'"\r\n\r\n'+fields[name]+'\r\n').join('')+'--'+boundary+'--\r\n';
 let response=null,status=0,start=0,cache=null;try{cache=CacheService.getScriptCache();start=Number(cache.get('vh_cf_active_account'))||0}catch(_){}start=((start%accounts.length)+accounts.length)%accounts.length;
 for(let offset=0;offset<accounts.length;offset++){
  const i=(start+offset)%accounts.length,current=accounts[i];
  try{response=UrlFetchApp.fetch('https://api.cloudflare.com/client/v4/accounts/'+current.account+'/ai/run/@cf/black-forest-labs/flux-2-klein-4b',{method:'post',contentType:'multipart/form-data; boundary='+boundary,headers:{Authorization:'Bearer '+current.token,Accept:'application/json'},muteHttpExceptions:true,payload:body});status=response.getResponseCode()}catch(_){response=null;status=0;continue}
  if(status===200){try{if(cache)cache.put('vh_cf_active_account',String(i),21600)}catch(_){}break}
  if(status!==429&&status!==401&&status!==403&&status<500)break;
 }
 if(!response||status!==200)throw Error(status===429?'Các tài khoản tạo ảnh đang hết lượt hoặc dịch vụ đang bận. Vui lòng thử lại sau.':status?'Dịch vụ tạo ảnh trả lỗi HTTP '+status+'.':'Không kết nối được dịch vụ tạo ảnh.');
 let image;try{const body=JSON.parse(response.getContentText());image=body.success&&body.result&&body.result.image}catch(_){}
 if(typeof image!=='string'||!/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(image)||image.length>5000000)throw Error('Dịch vụ chưa trả về ảnh hợp lệ.');
 return {image:'data:image/jpeg;base64,'+image};
}

// Shared vocabulary illustrations. AI assistant chat deliberately bypasses this pool.
function wordImageIdentity_(data){
 const clean=(v,max)=>{const x=String(v||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase();if(!x||x.length>max)throw Error('Cần từ tiếng Anh và nghĩa hợp lệ để tìm ảnh.');return x};
 const en=clean(data.en,160),vi=clean(data.vi,300),bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify([en,vi]),Utilities.Charset.UTF_8);
 return bytes.map(x=>('0'+(x&255).toString(16)).slice(-2)).join('');
}
function wordImageFolder_(create){
 const props=PropertiesService.getScriptProperties(),id=props.getProperty('VH18_WORD_IMAGE_FOLDER');if(id)return DriveApp.getFolderById(id);if(!create)return null;
 const folder=folder_().createFolder('VocHub_AnhTuVung');props.setProperty('VH18_WORD_IMAGE_FOLDER',folder.getId());return folder;
}
function wordImageIndex_(folder,key){
 const files=folder.getFilesByName('index_'+key+'.json');if(!files.hasNext())return {file:null,entries:[]};const file=files.next();let data;try{data=JSON.parse(file.getBlob().getDataAsString('UTF-8'))}catch(_){throw Error('Không đọc được kho ảnh. Hãy thử lại sau.')}
 if(!data||data.version!==1||!Array.isArray(data.entries)||data.entries.length>10000)throw Error('Kho ảnh chưa sẵn sàng.');return {file,entries:data.entries};
}
function wordImageDescription_(data){if(!Object.prototype.hasOwnProperty.call(data,'description'))return null;if(typeof data.description!=='string'||data.description.length>700)throw Error('Mô tả ảnh không hợp lệ.');return data.description.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase();}
function wordImageNext_(data){
 const key=wordImageIdentity_(data),description=wordImageDescription_(data),seen=Array.isArray(data.seen)?data.seen:[];if(seen.length>10000||seen.some(x=>typeof x!=='string'||!/^[A-Za-z0-9_-]{5,120}$/.test(x)))throw Error('Danh sách ảnh đã xem không hợp lệ.');
 const folder=wordImageFolder_(false);if(!folder)return {poolVersion:1,descriptionMatchVersion:1,image:null};const index=wordImageIndex_(folder,key),seenSet=new Set(seen);
 for(const entry of index.entries){if(!entry||typeof entry.id!=='string'||seenSet.has(entry.id)||description===null||typeof entry.description!=='string'||entry.description!==description)continue;try{const blob=DriveApp.getFileById(entry.id).getBlob();if(blob.getBytes().length>600000)continue;return {poolVersion:1,descriptionMatchVersion:1,id:entry.id,image:'data:image/jpeg;base64,'+Utilities.base64Encode(blob.getBytes())}}catch(_){throw Error('Chưa đọc được ảnh trong kho. Hãy thử lại sau.') }}
 return {poolVersion:1,descriptionMatchVersion:1,image:null};
}
function wordImageGenerate_(data){
 const key=wordImageIdentity_(data),existing=wordImageNext_(data);if(existing.image)return existing;
 const created=cloudflareImage_(data),match=String(created.image||'').match(/^data:image\/jpeg;base64,(\/9j\/[A-Za-z0-9+/]*={0,2})$/);if(!match||match[1].length>800000)throw Error('Ảnh tạo ra quá lớn để lưu vào kho. Hãy thử lại.');
 const lock=LockService.getScriptLock();if(!lock.tryLock(25000))throw Error('Chưa lưu được ảnh vào kho. Hãy thử lại.');try{
  const folder=wordImageFolder_(true),index=wordImageIndex_(folder,key);if(index.entries.length>=10000)throw Error('Kho ảnh của từ này đã đầy.');
  const blob=Utilities.newBlob(Utilities.base64Decode(match[1]),'image/jpeg','vocabulary_'+key+'.jpg'),file=folder.createFile(blob);const description=wordImageDescription_(data);index.entries.push(description===null?{id:file.getId()}:{id:file.getId(),description});const json=JSON.stringify({version:1,entries:index.entries});
  try{if(index.file)index.file.setContent(json);else folder.createFile('index_'+key+'.json',json,MimeType.PLAIN_TEXT)}catch(e){try{file.setTrashed(true)}catch(_){}throw Error('Chưa lưu được ảnh vào kho. Hãy thử lại.')}
  return {poolVersion:1,descriptionMatchVersion:1,id:file.getId(),image:created.image};
 }finally{lock.releaseLock()}
}
// Ảnh học liệu được lưu riêng trong thư mục Drive riêng; học liệu chỉ chứa mã ảnh.
function curriculumImageFolder_(){const props=PropertiesService.getScriptProperties();let id=props.getProperty('VH18_CURRICULUM_IMAGE_FOLDER');if(id)return DriveApp.getFolderById(id);const folder=folder_().createFolder('VocHub_AnhHocLieu');props.setProperty('VH18_CURRICULUM_IMAGE_FOLDER',folder.getId());return folder;}
function curriculumImageStore_(data){const u=auth_(data.token);if(String(u.v[3])!=='teacher'&&String(u.v[1])!=='imadmin')throw Error('Chỉ giáo viên mới được lưu ảnh học liệu.');const image=String(data.image||'');const match=image.match(/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,([A-Za-z0-9+/]+={0,2})$/i);if(!match||image.length>500000)throw Error('Ảnh không hợp lệ hoặc quá lớn.');const bytes=Utilities.base64Decode(match[2]);const hash=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes).map(x=>('0'+(x&255).toString(16)).slice(-2)).join('');const lock=LockService.getScriptLock();if(!lock.tryLock(25000))throw Error('Hệ thống đang bận, hãy thử lại.');try{const folder=curriculumImageFolder_(),name='image_'+hash,files=folder.getFilesByName(name);if(files.hasNext())return {ref:'vhimg:'+files.next().getId()};const mime='image/'+(match[1].toLowerCase()==='jpg'?'jpeg':match[1].toLowerCase());const file=folder.createFile(Utilities.newBlob(bytes,mime,name));return {ref:'vhimg:'+file.getId()};}finally{lock.releaseLock()}}
function curriculumImageGet_(data){const id=String(data.id||'');if(!/^[A-Za-z0-9_-]{10,120}$/.test(id))throw Error('Mã ảnh không hợp lệ.');const props=PropertiesService.getScriptProperties(),folderIds=[props.getProperty('VH18_CURRICULUM_IMAGE_FOLDER'),props.getProperty('VH18_WORD_IMAGE_FOLDER')].filter(Boolean);if(!folderIds.length)throw Error('Không tìm thấy kho ảnh học liệu.');const file=DriveApp.getFileById(id),parents=file.getParents();let valid=false;while(parents.hasNext())if(folderIds.includes(parents.next().getId())){valid=true;break}if(!valid)throw Error('Không tìm thấy ảnh học liệu.');const blob=file.getBlob(),mime=blob.getContentType();if(!/^image\/(?:png|jpeg|webp|gif|avif)$/.test(mime)||blob.getBytes().length>600000)throw Error('Ảnh học liệu không hợp lệ.');return {image:'data:'+mime+';base64,'+Utilities.base64Encode(blob.getBytes())};}
function vhFastFingerprint_(value){const str=JSON.stringify(value);let hash=2166136261;for(let i=0;i<str.length;i++){hash^=str.charCodeAt(i);hash=Math.imul(hash,16777619)}return (hash>>>0).toString(16).padStart(8,'0')+':'+str.length}
function goiUngDung(req){
 if(!req||typeof req!=='object'||JSON.stringify(req).length>V18.MAX_CURRICULUM+100000)throw Error('Yêu cầu không hợp lệ hoặc quá lớn.');
 if(req.action==='pronunciation_target'){
  const text=String((req.data||{}).text||'').trim();if(!text||text.length>200)throw Error('Nội dung luyện phát âm không hợp lệ.');
  const response=UrlFetchApp.fetch('https://pronunciada-demo.cada-develop.workers.dev/api/targets',{method:'post',contentType:'application/json',payload:JSON.stringify({text,lang:'en'}),muteHttpExceptions:true});
  if(response.getResponseCode()!==200)throw Error('Chưa lấy được âm chuẩn. Hãy thử lại.');
  const target=JSON.parse(response.getContentText());if(target.format!=='pronunciada-target'||!Array.isArray(target.words)||!target.words.length)throw Error('Chưa có âm chuẩn cho nội dung này.');return target;
 }
 if(req.action==='curriculum_image_store')return curriculumImageStore_(req.data||{});
 if(req.action==='curriculum_image_get')return curriculumImageGet_(req.data||{});
 if(req.action==='ai_complete')return nvidiaAiComplete_(req.data||{});
 if(req.action==='ai_image')return cloudflareImage_(req.data||{});
 if(req.action==='image_pool_next')return wordImageNext_(req.data||{});
 if(req.action==='image_pool_generate')return wordImageGenerate_(req.data||{});
 resetRequestSheets_();
 const lock=LockService.getScriptLock();if(!lock.tryLock(25000))throw Error('Hệ thống đang bận. Hãy thử lại.');
 try{
  const action=String(req.action||''),data=req.data||{},cacheable=['classes_list','class_info','ranking_weekly','ranking_bundle'].includes(action),readOnly=['ping','shared_initial','shared_snapshot','catalog_read','curriculum_read','account_get','profile_load','class_preview','classes_list','class_info','tasks_list','ranking_weekly','ranking_bundle','class_feedback_get','submission_history','submission_review','teacher_requests','content_reports','shared_history_list','shared_history_preview'].includes(action);let cache=null,key='',value,authenticatedUser=null;
  if(cacheable){authenticatedUser=auth_(data.token);try{cache=CacheService.getScriptCache();let epoch=cache.get('vh18:read-epoch');if(!epoch){epoch=Utilities.getUuid();cache.put('vh18:read-epoch',epoch,21600)}key='vh18:read:'+hash_(JSON.stringify([epoch,hash_(String(data.token||'')),action,String(data.scope||''),String(data.code||''),String(data.period||'')])).slice(0,60);const stored=cache.get(key);if(stored)value=JSON.parse(stored)}catch(_){cache=null}}
  if(value===undefined){const request=action==='ranking_bundle'?{...data,hashes:{}}:data;value=action_(action,request,authenticatedUser);if(cache&&key){try{const encoded=JSON.stringify(value);if(encoded.length<90000)cache.put(key,encoded,15)}catch(_){}}}
  if(!readOnly){try{CacheService.getScriptCache().remove('vh18:read-epoch')}catch(_){}}
  if(['classes_list','class_info','ranking_weekly'].includes(action)&&typeof data.knownHash==='string'&&/^[a-f0-9]{8}:\d+$/.test(data.knownHash)&&vhFastFingerprint_(value)===data.knownHash)return {unchanged:true};
  if(action==='ranking_bundle'&&value?.periods){const hashes=data.hashes&&typeof data.hashes==='object'?data.hashes:{},periods={};for(const period of ['7','30','all']){const v=value.periods[period];periods[period]=v&&typeof hashes[period]==='string'&&hashes[period]===vhFastFingerprint_(v)?{unchanged:true}:v}return{periods}}
  return value;
 }finally{try{if(!['shared_initial','shared_snapshot','catalog_read','curriculum_read','classes_list','class_info','ranking_weekly','ranking_bundle','tasks_list'].includes(String(req.action||'')))SpreadsheetApp.flush()}finally{lock.releaseLock()}}
}
function doGet(){
 try{return HtmlService.createHtmlOutputFromFile('VocHub').setTitle('VocaNomi').addMetaTag('viewport','width=device-width, initial-scale=1, viewport-fit=cover').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)}
 catch(e){return HtmlService.createHtmlOutput('Máy chủ VocaNomi đã sẵn sàng. Để mở app tại đây, tạo tệp HTML tên VocHub trong dự án Apps Script và dán nội dung VocHub.html từ gói.').setTitle('VocaNomi')}
}
function doPost(e){let req={},result;try{const raw=String(e&&e.parameter&&e.parameter.payload||'');if(raw.length>V18.MAX_CURRICULUM+100000)throw Error('Yêu cầu quá lớn.');req=JSON.parse(raw);if(!/^[\d-]{10,60}$/.test(String(req.id||'')))throw Error('Yêu cầu không hợp lệ.');result={vhRequest:req.id,ok:true,data:goiUngDung(req)}}catch(err){result={vhRequest:String(req.id||''),ok:false,error:String(err&&err.message||'Không xử lý được yêu cầu.')}}
 const origin=req.origin==='null'?'*':/^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(String(req.origin||''))?req.origin:'*';const packed=Utilities.base64EncodeWebSafe(JSON.stringify(result),Utilities.Charset.UTF_8);return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><script>var s="'+packed+'".replace(/-/g,"+").replace(/_/g,"/");s+="=".repeat((4-s.length%4)%4);var b=atob(s),a=Uint8Array.from(b,function(c){return c.charCodeAt(0)});window.top.postMessage(JSON.parse(new TextDecoder().decode(a)),'+JSON.stringify(origin).replace(/</g,'\\u003c')+');<\/script>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)}
