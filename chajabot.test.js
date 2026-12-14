const vm=require('node:vm'), fs=require('node:fs'), test=require('node:test'), assert=require('node:assert/strict');
function setup(){
  const calls=[], ctx={};
  vm.runInNewContext(fs.readFileSync('chajabot.js','utf8'),ctx);
  ctx.levelRank=name=>{calls.push(name);return ({GRIEF:1,'Tidal Wave':7})[name]};
  function send(msg,room='방',group=true,pkg='com.kakao.talk',multi=false){
    let replies=[];
    ctx.response(room,msg,'닉',group,{reply:s=>replies.push(s)},null,pkg,multi);
    assert.ok(replies.length<=1);
    return replies[0];
  }
  return {send,ctx,calls};
}
test('지정한 카카오톡 단체방에서만 조회',()=>{
  const {send,ctx,calls}=setup();
  assert.equal(send('!GRIEF순위'),undefined);
  ctx.ROOM='방';
  for(const args of [['다른방'],['방',false],['방',true,'other'],['방',true,'com.kakao.talk',true]])
    assert.equal(send('!GRIEF순위',...args),undefined);
  assert.deepEqual(calls,[]);
});
test('일반 대화, 입장 문구, 도배 및 이전 명령 무응답',()=>{
  const {send,ctx,calls}=setup();ctx.ROOM='방';
  for(const t of ['안녕','닉님이 들어왔습니다.','!핑','!공지','!규칙','!도움말','!내정보','!하디 GRIEF','!하디삭제','!리더보드','[openbot] GRIEF · #1',...Array(10).fill('금지어')])
    assert.equal(send(t),undefined);
  assert.deepEqual(calls,[]);
  assert.match(send('!GRIEF순위'),/#1/);
});
test('순위 두 문법, 잘못된 입력, 미등록과 연결 오류',()=>{
  const {send,ctx,calls}=setup();ctx.ROOM='방';
  assert.match(send('!순위'),/예/);
  assert.match(send('!순위 ../'),/확인/);
  assert.match(send('!순위 Tidal Wave'),/#7/);
  assert.match(send('!GRIEF순위'),/#1/);
  assert.match(send('!unknown순위'),/미확인/);
  assert.deepEqual(calls,['Tidal Wave','GRIEF','unknown']);
  ctx.levelRank=()=>{throw Error()};
  assert.match(send('!GRIEF순위'),/연결 실패/);
});
test('연결 점검은 서버 호출 없이 응답하고 필터 진단에는 개인정보를 남기지 않음',()=>{
  const {send,ctx,calls}=setup(),logs=[];
  ctx.Log={i:s=>logs.push(s)};ctx.ROOM='방';
  ctx.onNotificationPosted({getPackageName:()=>'com.kakao.talk'});
  send('!GRIEF순위','비공개방');
  send('!GRIEF순위','방',false);
  assert.match(send('!순위','방',true,'com.kakao.talk',new Boolean(false)),/예/);
  assert.deepEqual(calls,[]);
  assert.match(logs.join(),/카톡 알림 수신.*방 이름 불일치.*단체방 인식 실패.*답장 요청 완료/);
  assert.doesNotMatch(logs.join(),/비공개방|GRIEF|닉/);
});
test('자바 HTTP 응답 숫자 변환과 느린 요청 제한, 종료 처리',()=>{
  let closed=false,done=false,read,connect,url;
  const lines=['{"status":"success",','"data":{"level_name":"Tidal Wave","level_rank":7,"pointercrate_rank":3}}'];
  const con={setConnectTimeout:v=>connect=v,setReadTimeout:v=>read=v,setInstanceFollowRedirects(){},
    getResponseCode:()=>new Number(200),getInputStream(){},disconnect:()=>done=true};
  const ctx={java:{net:{URL:class{constructor(u){url=u}openConnection(){return con}}},io:{InputStreamReader:class{},BufferedReader:class{
    readLine(){return lines.shift()??null} close(){closed=true}
  }}}};
  vm.runInNewContext(fs.readFileSync('chajabot.js','utf8'),ctx);
  assert.equal(ctx.levelRank('Tidal Wave'),7);
  assert.equal(url,'https://gmdkoreaforum.com/api/demonlist/levels/Tidal%20Wave?find_by=name');
  assert.ok(closed&&done&&connect>=15000&&read>=25000);
});
test('채자봇 내부 패키지는 ROOM 없이도 조회하며 다른 앱과 카톡방은 제외',()=>{
 const {ctx,send,calls}=setup();
 assert.match(send('!순위','테스트',false,'com.darktornado.chatbot'),/예/);
 assert.match(send('!GRIEF순위','테스트',false,'com.darktornado.chatbot'),/#1/);
 assert.equal(send('!GRIEF순위','테스트',false,'other'),undefined);
 assert.equal(send('!GRIEF순위','테스트'),undefined);
 ctx.ROOM='방';
 assert.equal(send('!GRIEF순위','테스트'),undefined);
 assert.deepEqual(calls,['GRIEF']);
});
test('빈 ROOM 자가검사 결과는 로거로만 전달',()=>{
 const logs=[];let runnable;
 const ctx={Log:{i:s=>logs.push(s)},java:{lang:{Thread:class{constructor(r){runnable=r}start(){}},Runnable:class{constructor(r){return r}}}}};
 const src=fs.readFileSync('chajabot.js','utf8');
 vm.runInNewContext(src,ctx);
 ctx.levelRank=n=>n==='GRIEF'?1:null;
 runnable.run();assert.match(logs.join(),/자가검사 GRIEF #1/);
 runnable=null;vm.runInNewContext(src.replace('var ROOM = "";','var ROOM = "방";'),ctx);
 assert.equal(runnable,null);
});
test('다섯 인자 디버그 호출은 빈 ROOM에서만 허용',()=>{
 const {ctx,calls}=setup(),out=[];
 const run=()=>ctx.response('디버그','！GRIEF순위','닉',false,{reply:s=>out.push(s)});
 run();ctx.ROOM='방';run();assert.deepEqual(calls,['GRIEF']);assert.match(out[0],/#1/);
});
