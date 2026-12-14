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
