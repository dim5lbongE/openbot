const vm=require('node:vm'), fs=require('node:fs'), test=require('node:test'), assert=require('node:assert/strict');
function setup(script='chajabot.js'){
  const calls=[], ctx={};
  vm.runInNewContext(fs.readFileSync(script,'utf8'),ctx);
  ctx.levelRank=name=>{calls.push(name);const rank=({GRIEF:1,'Tidal Wave':7})[name];return rank?[{name,rank}]:[]};
  function send(msg,room='방',group=true,pkg='com.darktornado.chatbot',multi=false){
    let replies=[];
    ctx.response(room,msg,'닉',group,{reply:s=>replies.push(s)},null,pkg,multi);
    assert.ok(replies.length<=1);
    return replies[0];
  }
  return {send,ctx,calls};
}
test('일반 답장 세션은 본계정, 복제, 미확인 모두 전송 금지',()=>{
 const {send,ctx,calls}=setup();
 for(const multi of [true,false,null,'true']){
   assert.equal(send('!GRIEF순위','방',true,'com.kakao.talk',multi),undefined);
 }
 for(const pkg of [null,undefined,'other','debug',''])
   ctx.response('방','!GRIEF순위','닉',true,{reply:()=>assert.fail()},null,pkg,true);
 assert.deepEqual(calls,[]);
});
test('일반 대화, 입장 문구, 도배 및 이전 명령 무응답',()=>{
  const {send,ctx,calls}=setup();
  for(const t of ['안녕','닉님이 들어왔습니다.','!핑','!공지','!규칙','!도움말','!내정보','!하디 GRIEF','!하디삭제','GRIEF · #1',...Array(10).fill('금지어')])
    assert.equal(send(t),undefined);
  assert.deepEqual(calls,[]);
  assert.match(send('!GRIEF순위'),/#1/);
});
test('순위 두 문법, 잘못된 입력, 미등록과 연결 오류',()=>{
  const {send,ctx,calls}=setup();
  assert.match(send('!순위'),/예/);
  assert.match(send('!순위 ../'),/확인/);
  assert.match(send('!순위 Tidal Wave'),/#7/);
  assert.match(send('!GRIEF순위'),/#1/);
  assert.match(send('!unknown순위'),/미확인/);
  assert.deepEqual(calls,['Tidal Wave','GRIEF','unknown']);
  ctx.levelRank=()=>{throw Error()};
  assert.match(send('!Acheron순위'),/연결 실패/);
});
test('연결 점검은 서버 호출 없이 응답하고 필터 진단에는 개인정보를 남기지 않음',()=>{
  const {send,ctx,calls}=setup(),logs=[];
  ctx.Log={i:s=>logs.push(s)};

  send('!순위','비공개방',false);
  assert.match(send('!순위','방'),/예/);
  assert.deepEqual(calls,[]);
  assert.match(logs.join(),/디버그 명령 인식.*답장 요청 완료/);
  assert.doesNotMatch(logs.join(),/비공개방|GRIEF|닉/);
});
test('자바 HTTP 응답 숫자 변환과 느린 요청 제한, 종료 처리',()=>{
  let closed=false,done=false,read,connect,url;
  const lines=['{"status":"success",','"data":[{"level_name":"Tidal Wave","level_rank":7,"pointercrate_rank":3}]}'];
  const con={setConnectTimeout:v=>connect=v,setReadTimeout:v=>read=v,setInstanceFollowRedirects(){},
    getResponseCode:()=>new Number(200),getInputStream(){},disconnect:()=>done=true};
  const ctx={java:{net:{URL:class{constructor(u){url=u}openConnection(){return con}}},io:{InputStreamReader:class{},BufferedReader:class{
    readLine(){return lines.shift()??null} close(){closed=true}
  }}}};
  vm.runInNewContext(fs.readFileSync('chajabot.js','utf8'),ctx);
  assert.equal(ctx.levelRank('tIDal wave')[0].rank,7);
  assert.equal(url,'https://gmdkoreaforum.com/api/demonlist/levels?page=1&count=1000');
  assert.ok(closed&&done&&connect>=15000&&read>=25000);
});
test('명확한 디버그 호출만 허용',()=>{
 const {ctx,send}=setup(),out=[];
 assert.match(send('!GRIEF순위','테스트',false,'com.darktornado.chatbot'),/#1/);
 ctx.response('디버그','！GRIEF순위','닉',false,{reply:s=>out.push(s)});
 assert.equal(out.length,0);
});
test('로드할 때 자동으로 포럼에 접속하지 않음',()=>{
 const ctx={java:{lang:{Thread:class{constructor(){assert.fail()}}}}};
 vm.runInNewContext(fs.readFileSync('chajabot.js','utf8'),ctx);
 assert.equal(ctx.selfCheck,undefined);
});
function notification(script){
 const f=setup(script),{ctx}=f, sent=[],logs=[];
 ctx.Log={i:t=>logs.push(t)};
 const handle=id=>({id,equals:u=>u?.id===id});
 const profile={app:0,user:95,creator:95};
 ctx.Packages={android:{os:{UserHandle:{getUserHandleForUid:uid=>handle(Math.floor(uid/100000))},
 Process:{myUserHandle:()=>handle(profile.app)},Build:{MANUFACTURER:'samsung',VERSION:{SDK_INT:35}},
 Bundle:class{putCharSequence(k,v){this[k]=v}}},content:{Intent:class{}},
 app:{RemoteInput:{addResultsToIntent:(fields,i,r)=>i.text=r.key}}}};
 ctx.Api={getContext:()=>({})};
 ctx.java={lang:{Thread:class{constructor(r){this.r=r}start(){this.r.run()}},Runnable:class{constructor(r){return r}}}};
 const button={getSemanticAction:()=>1,isAuthenticationRequired:()=>false,getRemoteInputs:()=>[{getAllowFreeFormInput:()=>true,getResultKey:()=>'key'}],
 actionIntent:{getCreatorUserHandle:()=>handle(profile.creator),getCreatorPackage:()=>'com.kakao.talk',isImmutable:()=>false,send:(c,x,i)=>sent.push(i.text)}};
 const values={'android.conversationTitle':'방','android.text':'!GRIEF순위'};
 const n={flags:0,actions:[button],extras:{getCharSequence:k=>values[k],getBoolean:()=>false,getParcelableArray:()=>null}};
 const post=()=>ctx.onNotificationPosted({getPackageName:()=>'com.kakao.talk',getUser:()=>handle(profile.user),getPostTime:()=>ctx.loadedAt,getNotification:()=>n});
 return {...f,sent,logs,button,values,n,post,profile};
}
test('알림에서 직접 답장하고 일반 경로 중복 제외',()=>{
 const f=notification();f.post();f.post();assert.equal(f.send('!GRIEF순위','방',true,'com.kakao.talk',true),undefined);
 assert.deepEqual(f.sent,['GRIEF · #1']);assert.deepEqual(f.calls,['GRIEF']);
});
test('묶음 알림은 최신 항목만 사용하고 !순위는 통신 없이 응답',()=>{
 const f=notification();
 f.n.extras.getParcelableArray=()=>[{}, {getLong:()=>f.ctx.loadedAt,getCharSequence:()=>'!순위'}];
 f.post();assert.match(f.sent[0],/예/);assert.deepEqual(f.calls,[]);
});
test('단체방 정보가 없거나 제목이 달라도 알림에 답장',()=>{
 const f=notification();
 f.values['android.conversationTitle']='다른방';f.post();
 delete f.values['android.conversationTitle'];f.post();
 assert.deepEqual(f.sent,['GRIEF · #1','GRIEF · #1']);
});
test('요약, 오래된 알림과 인증 필요 동작 차단',()=>{
 for(const change of [f=>f.n.flags=512,
 f=>f.n.extras.getParcelableArray=()=>[{getLong:()=>Date.now()-60000,getCharSequence:()=>'!GRIEF순위'}],
 f=>f.button.isAuthenticationRequired=()=>true,f=>f.button.actionIntent.getCreatorPackage=()=>'other',
 f=>f.n.actions=[]]){
   const f=notification();change(f);f.post();assert.deepEqual(f.sent,[]);assert.deepEqual(f.calls,[]);
 }
});
test('대소문자 무시, 같은 이름과 다른 표기 모두 순위순, 포럼 ID 중복 제거',()=>{
 const ctx={};vm.runInNewContext(fs.readFileSync('chajabot.js','utf8'),ctx);
 const row=(level_id,level_name,level_rank,nickname)=>({level_id,level_name,level_rank,publisher:{nickname}});
 const a=row(1,'NETWORK',127,'Agat3'),b=row(2,'network',356,'VanDerVals'),calls=[];
 ctx.fetchLevels=p=>{calls.push(p);return p===1?Array(1000).fill(b):[b,a,row(3,'NETWORK',400,'Other'),row(4,'Network II',3,'Extra')]};
 const out=[];
 for(const t of ['!NeTwOrK순위','!순위 NETWORK','!network순위'])ctx.response('디버그',t,'닉',false,{reply:s=>out.push(s)},null,'com.darktornado.chatbot');
 assert.equal(out.length,3);
 for(const s of out)assert.equal(s,'NETWORK · #127 · Agat3\nnetwork · #356 · VanDerVals\nNETWORK · #400 · Other');
 assert.deepEqual(calls,[1,2]);ctx.catalogs["한포"].until=0;
 ctx.fetchLevels=p=>[a];assert.equal(ctx.levelRank('network').length,1);
});
test('한포 기본, 순위 역검색, AREDL 이름 별칭과 독립 캐시',()=>{
 const ctx={},calls=[],out=[];
 vm.runInNewContext(fs.readFileSync('chajabot.js','utf8'),ctx);
 ctx.fetchLevels=(page,source)=>{
   calls.push(source);
   return source==='AREDL'?[{id:'y',name:'Sample (B)',position:201},{id:'x',name:'Sample (A)',position:12}]:
     [{level_id:1,level_name:'Sample',level_rank:100}];
 };
 const ask=t=>ctx.response('디버그',t,'닉',false,{reply:s=>out.push(s)},null,'com.darktornado.chatbot');
 ['!순위100','!sample한포','!sAmPle순위','!samplearedl','!Sample (B)AREDL','!순위999','!순위0'].forEach(ask);
 assert.deepEqual(out.slice(0,3),Array(3).fill('Sample · #100'));
 assert.equal(out[3],'Sample (A) · #12\nSample (B) · #201');
 assert.equal(out[4],'Sample (B) · #201');
 assert.match(out[5],/없어요/);assert.match(out[6],/확인/);
 assert.deepEqual(calls,['한포','AREDL']);
 assert.ok(out.every(s=>!s.includes('[openbot]')));
});
test('알림 바로 답장에서도 신규 명령 파싱',()=>{
 for(const [cmd,source,pos] of [['!순위100','한포',100],['!GRIEF한포','한포'],['!GRIEFAREDL','AREDL']]){
   const f=notification(); f.values['android.text']=cmd;
   f.ctx.levelRank=(name,s,p)=>{assert.equal(s,source);assert.equal(p,pos);return [{name:'Sample',rank:pos||1}]};
   f.post();assert.deepEqual(f.sent,['Sample · #'+(pos||1)]);
 }
});
test('기본, 보안 폴더, 미확인 프로필 및 발급자 불일치 차단',()=>{
 for(const [app,user,creator] of [[0,0,0],[0,0,95],[0,95,0],[0,150,150],[0,95,150],[95,95,95],[0,null,null]]){
   const f=notification(); Object.assign(f.profile,{app,user,creator});f.post();
   assert.deepEqual(f.sent,[]);assert.deepEqual(f.calls,[]);
 }
});
test('같은 방에서 본계정이 먼저 받아도 듀얼만 한 번 발송',()=>{
 const f=notification(); f.profile.user=0;f.post();f.profile.user=95;f.post();f.post();
 assert.deepEqual(f.sent,['GRIEF · #1']);
});
test('조회 도중 발급자 변경과 프로필 API 누락 시 발송 없음',()=>{
 const f=notification();f.ctx.levelRank=()=>{f.profile.creator=0;return []};f.post();
 assert.deepEqual(f.sent,[]);
 const g=notification();delete g.button.actionIntent.getCreatorUserHandle;g.post();
 assert.deepEqual(g.sent,[]);
});
function cacheDevice(){
 const store=new Map();let now=100000000;
 function boot(){
   const prefs={getString:(k,d)=>store.get(k)??d,edit:()=>({putString:(k,v)=>({apply:()=>store.set(k,v)})})};
   const ctx={Api:{getContext:()=>({getSharedPreferences:()=>prefs})},Date:{now:()=>now,parse:Date.parse}};
   vm.runInNewContext(fs.readFileSync('chajabot.js','utf8'),ctx);
   return ctx;
 }
 return {boot,advance:n=>{now+=n*60000},store};
}
test('목록당 한 번으로 1만 조회, 재시작 후 복원 및 30분 뒤 갱신',()=>{
 const d=cacheDevice();let ctx=d.boot(),calls=0;
 const load=()=>[{level_id:1,level_name:'X',level_rank:++calls}];
 ctx.fetchLevels=load;
 for(let i=0;i<10000;i++)assert.equal(ctx.levelRank('x')[0].rank,1);
 ctx=d.boot();ctx.fetchLevels=load;d.advance(29);
 assert.equal(ctx.levelRank('x')[0].rank,1);assert.equal(calls,1);
 d.advance(1);assert.equal(ctx.levelRank('x')[0].rank,2);assert.equal(calls,2);
});
test('429 후 Retry-After 동안 재시작해도 요청 없이 저장 결과 표시',()=>{
 const d=cacheDevice();let ctx=d.boot(),calls=0;
 ctx.fetchLevels=()=>[{id:'a',name:'A',position:3}];ctx.levelRank('A','AREDL');
 d.advance(31);ctx=d.boot();
 ctx.java={net:{URL:class{openConnection(){calls++;return {setConnectTimeout(){},setReadTimeout(){},setInstanceFollowRedirects(){},
  getResponseCode:()=>429,getHeaderField:()=>'3600',disconnect(){}}}}}};
 let out;ctx.rankReply(ctx.parseRank('!aAREDL'),{reply:s=>out=s});
 assert.match(out,/#3.*\n.*31분 전/);assert.equal(calls,1);
 d.advance(59);ctx=d.boot();ctx.fetchLevels=()=>{calls++;return [{name:'A',position:2}]};
 assert.equal(ctx.levelRank('a','AREDL')[0].rank,3);assert.equal(calls,1);
 d.advance(1);assert.equal(ctx.levelRank('a','AREDL')[0].rank,2);
});
test('빈 응답과 연결 오류는 정상 저장본을 덮어쓰지 않음',()=>{
 const d=cacheDevice(),ctx=d.boot();ctx.fetchLevels=()=>[{level_name:'X',level_rank:1}];
 ctx.levelRank('X');d.advance(31);ctx.fetchLevels=()=>[];
 assert.equal(ctx.levelRank('X')[0].rank,1);d.advance(2);
 ctx.fetchLevels=()=>{throw Error('offline')};
 assert.equal(ctx.levelRank('X')[0].rank,1);assert.equal(d.boot().levelRank('X')[0].rank,1);
});

function leaderboard(store={}) {
 const f=notification(), {ctx,n}=f;
 ctx.Api={getContext:()=>({getSharedPreferences:()=>({
   getString:(k,d)=>store[k]??d,edit:()=>({putString:(k,v)=>({commit(){store[k]=v;return true}})})
 })})};
 ctx.java.util={UUID:{randomUUID:()=>'abcdef12-abcd'}};
 f.live=(msg,id,nick="같은닉")=>{
   const before=f.sent.length;
   n.extras.getParcelableArray=()=>[{getLong:()=>ctx.loadedAt,getCharSequence:()=>msg,
     getParcelable:()=>id?{getKey:()=>id,getName:()=>nick}:null}];
   f.post();
   return f.sent[before];
 };
 return f;
}
test('디버그 관리와 재시작 후 일반 조회, 닉네임 수정 및 삭제',()=>{
 const store={}, f=leaderboard(store);
 assert.match(f.send('!리더보드'),/없어요/);
 assert.match(f.send('!리더보드추가 "첫 닉" Tidal Wave'),/#7/);
 assert.match(f.send('!리더보드추가 "첫 닉" GRIEF'),/수정/);
 const g=leaderboard(store);
 assert.match(g.live('!리더보드'),/1위 첫 닉 · GRIEF \(#1\)$/);
 assert.deepEqual(g.calls,[]);
 assert.match(g.send('!리더보드삭제 "첫 닉"'),/삭제 완료/);
 assert.match(g.send('!리더보드'),/없어요/);
});
function owned(){
 const f=leaderboard({admins:'["old"]'});
 f.ctx.OWNER_NICK='방장 닉';
 let n=1;
 f.ctx.java.util.UUID.randomUUID=()=>String(++n).padStart(8,'0');
 assert.match(f.live('!리더보드삭제 없는닉','owner','방장 닉'),/등록되지/);
 return f;
}
test('방장만 관리자 승인·해제 가능, 로컬 관리자 직접 등록 금지',()=>{
 const f=owned(), add='!리더보드추가 A GRIEF';
 assert.match(f.live('!관리자신청','a'),/00000002/);
 assert.equal(f.send('!관리자등록 00000002'),undefined);
 assert.match(f.live('!관리자추가 00000002','b'),/방장만/);
 assert.match(f.live(add,'old'),/관리자만/);
 assert.match(f.live(add),/식별/);
 assert.deepEqual(f.calls,[]);
 assert.match(f.live('!관리자추가 00000002','owner'),/완료/);
 assert.match(f.live('!관리자목록','owner'),/00000002/);
 assert.match(f.live(add,'a'),/등록 완료/);
 assert.match(f.live('!관리자삭제 00000002','a'),/방장만/);
 assert.match(f.live('!관리자삭제 00000002','owner'),/완료/);
 assert.match(f.live('!리더보드삭제 A','a'),/관리자만/);
 assert.match(f.live('!리더보드삭제 A','owner'),/삭제 완료/);
});
test('다른 방 권한 거부, 공개 조회, 만료와 방장 초기화',()=>{
 const f=owned();
 f.values['android.conversationTitle']='다른방';
 assert.match(f.live('!관리자신청','a'),/등록된 방/);
 assert.match(f.live('!리더보드','a'),/TOP/);
 f.values['android.conversationTitle']='방';
 f.live('!관리자신청','a');
 f.ctx.pendingAdmins['00000002'].until=0;
 assert.match(f.live('!관리자추가 00000002','owner'),/유효 시간/);
 assert.match(f.send('!방장초기화'),/초기화/);
 assert.match(f.live('!리더보드추가 A GRIEF','owner'),/관리자만/);
});
test('한포 TOP 15 정렬, 컷 교체, 동점과 16위 거절',()=>{
 const f=leaderboard();
 f.ctx.levelRank=(name,s)=>{assert.equal(s,'한포');return [{name,rank:+name}]};
 for(let i=16;i>=2;i--) f.send('!리더보드추가 P'+i+' '+i);
 assert.match(f.send('!리더보드추가 늦음 16'),/등록하지/);
 assert.match(f.send('!리더보드추가 P1 1'),/제외 · P16/);
 const rows=f.send('!리더보드').split('\n');
 assert.equal(rows.length,16);
 for(let i=1;i<=15;i++) assert.equal(rows[i],i+'위 P'+i+' · '+i+' (#'+i+')');
});
test('동명 맵 선택과 실패 시 기존 기록 보존',()=>{
 const f=leaderboard(), add='!리더보드추가 A same';
 f.ctx.levelRank=()=>[1,2].map(rank=>({rank,name:'Same',publisher:'P'+rank}));
 assert.match(f.send(add),/P1[\s\S]*P2/);
 assert.match(f.send(add+' #2'),/#2/);
 for(const fn of [()=>[],()=>{throw Error()},()=>Object.assign([{rank:1,name:'Same'}],{oldMinutes:32})]){
   f.ctx.levelRank=fn;
   f.send(add);
   assert.match(f.send('!리더보드'),/#2/);
 }
});

test('코드 닉네임 최초 연결, 동명이인 거부, 방 조건과 설정 변경',()=>{
 const f=leaderboard();
 f.ctx.OWNER_NICK='';
 assert.match(f.live('!관리자목록','empty'),/OWNER_NICK/);
 f.ctx.OWNER_NICK='Boss'; f.ctx.OWNER_ROOM='방';
 assert.match(f.live('!관리자목록','other','boss'),/방장만/);
 f.values['android.conversationTitle']='다른방';
 assert.match(f.live('!관리자목록','wrong','Boss'),/지정된 방/);
 f.values['android.conversationTitle']='방';
 assert.match(f.live('!관리자신청','a'),/abcdef12/);
 assert.match(f.live('!관리자추가 abcdef12','x','Boss'),/완료/);
 assert.match(f.live('!관리자목록','copy','Boss'),/방장만/);
 f.ctx.OWNER_NICK='Next';
 assert.match(f.live('!관리자삭제 abcdef12','x','Boss'),/방장만/);
 assert.match(f.live('!관리자목록','next','Next'),/없음/);
});
test('dim5l 멘션으로 즉시 부여·취소, 공백 닉네임과 권한 검사',()=>{
 const f=leaderboard();
 assert.equal(f.live('안녕','a','두 글자'),undefined);
 assert.match(f.live('!관리자추가 @두 글자','b','일반'),/방장만/);
 assert.match(f.live('!관리자추가 @두 글자','owner','dim5l'),/추가 완료/);
 assert.match(f.live('!리더보드추가 A GRIEF','a','새닉'),/등록 완료/);
 assert.match(f.live('!관리자삭제 @새닉','owner','dim5l'),/삭제 완료/);
 assert.match(f.live('!리더보드삭제 A','a','새닉'),/관리자만/);
});
test('멘션 대상 미확인, 동명이인, 다른 방과 시간 만료는 승인하지 않음',()=>{
 const f=leaderboard();
 f.values['android.conversationTitle']='옆방';
 f.live('안녕','x','타인');
 f.values['android.conversationTitle']='방';
 assert.match(f.live('!관리자추가 @타인','o','dim5l'),/확인할 수 없/);
 f.live('안녕','a','동명'); f.live('안녕','b','동명');
 assert.match(f.live('!관리자추가 @동명','o','dim5l'),/동명이인/);
 f.live('안녕','c','옛날');
 f.ctx.observed.forEach(x=>x.time=0);
 assert.match(f.live('!관리자추가 @옛날','o','dim5l'),/확인할 수 없/);
 assert.match(f.live('!관리자목록','o','dim5l'),/없음/);
});
test('v13.1 dim5l로 전환 시 이전 권한 해제, 기록 유지',()=>{
 const f=leaderboard({roles11:JSON.stringify({owner:'bot',nick:'순위봇',room:'title:방',title:'',admins:[{id:'old',code:'12345678'}]})});
 f.send('!리더보드추가 A GRIEF');
 assert.match(f.live('!관리자목록','bot','순위봇'),/방장만/);
 assert.match(f.live('!관리자목록','main','dim5l'),/없음/);
 assert.match(f.live('!리더보드삭제 A','old','닉'),/관리자만/);
 assert.match(f.live('!리더보드','old','닉'),/GRIEF/);
});
test('SDK dual-only example: debug, main, wrong creator, duplicate and stale',()=>{
 const f=notification('sdk/openbot.chajabot.js');
 assert.equal(f.send('!핑'),'퐁!');
 assert.equal(f.send('!핑','방',true,'com.kakao.talk'),undefined);
 f.values['android.text']='!핑';
 f.profile.user=0; f.post();
 f.profile.user=95; f.profile.creator=0; f.post();
 assert.deepEqual(f.sent,[]);
 f.profile.creator=95; f.post(); f.post();
 assert.deepEqual(f.sent,['퐁!']);
 f.n.extras.getParcelableArray=()=>[{getLong:()=>f.ctx.loadedAt-1000,getCharSequence:()=>'!핑'}];
 f.post();
 assert.deepEqual(f.sent,['퐁!']);
});
test('공동 방장 연결, 이전 설정 보존, 양방향 관리와 동명이인 차단',()=>{
 const store={roles11:JSON.stringify({owner:'a',nick:'dim5l',room:'title:방',title:'',admins:[{id:'old',code:'12345678'}]})};
 store.roles11=JSON.stringify({...JSON.parse(store.roles11),coOwner:'b',coHash:'legacy'});
 const f=leaderboard(store), nick='공동 방장 (모 120)';
 f.values['android.conversationTitle']='다른방';
 assert.match(f.live('!관리자목록','wrong',nick),/등록된 방/);
 f.values['android.conversationTitle']='방';
 assert.match(f.live('!관리자목록','b',nick),/12345678/);
 assert.match(f.live('!관리자목록','fake',nick),/방장만/);
 assert.match(f.live('!관리자삭제 12345678','b','변경'),/삭제 완료/);
 f.live('안녕','c','멤버');
 assert.match(f.live('!관리자추가 @멤버','b','변경'),/추가 완료/);
 assert.match(f.live('!관리자삭제 @멤버','a','dim5l'),/삭제 완료/);
 assert.match(f.live('!관리자삭제 @변경','a','dim5l'),/방장은/);
 const g=leaderboard(store);

 assert.match(g.live('!리더보드추가 A GRIEF','b'),/등록 완료/);
 assert.match(g.live('!리더보드삭제 A','a'),/삭제 완료/);
 g.send('!방장초기화');
 assert.match(g.live('!관리자목록','b'),/방장만/);
});
test('대표만 여러 공동 방장 지정, 승격과 번호·멘션 해제, 재시작 보존',()=>{
 const store={}, f=leaderboard(store);
 f.live('안녕','a','첫 번째'); f.live('안녕','b','두번째');
 assert.match(f.live('!관리자추가 @첫 번째','main','dim5l'),/완료/);
 assert.match(f.live('!방장추가 @첫 번째','main','dim5l'),/완료/);
 assert.match(f.live('!방장추가 @두번째','a','첫 번째'),/대표 방장만/);
 assert.match(f.live('!방장추가 @두번째','main','dim5l'),/완료/);
 assert.match(f.live('!방장삭제 @두번째','a','첫 번째'),/대표 방장만/);
 assert.match(f.live('!방장삭제 @dim5l','main','dim5l'),/변경할 수 없/);
 const g=leaderboard(store);
 assert.match(g.live('!방장목록','main','dim5l'),/1\. 첫 번째\n2\. 두번째/);
 assert.match(g.live('!방장추가 @두번째','main','dim5l'),/확인할 수 없/);
 assert.match(g.live('!관리자목록','b','두번째'),/없음/);
 assert.match(g.live('!방장삭제 1','main','dim5l'),/첫 번째/);
 assert.match(g.live('!리더보드추가 X GRIEF','a','첫 번째'),/관리자만/);
 assert.match(g.live('!방장삭제 @두번째','main','dim5l'),/완료/);
 assert.match(g.live('!관리자추가 @첫 번째','b','두번째'),/방장만/);
});
test('방장 추가 시 동명이인과 다른 방 차단',()=>{
 const f=owned();
 f.live('안녕','x','동일'); f.live('안녕','y','동일');
 assert.match(f.live('!방장추가 @동일','owner','방장 닉'),/동명이인/);
 f.values['android.conversationTitle']='다른방';
 assert.match(f.live('!방장목록','owner','방장 닉'),/등록된 방/);
});
