const vm=require('node:vm'), fs=require('node:fs'), test=require('node:test'), assert=require('node:assert/strict');
function setup(){
  const data=new Map();
  const db={getString:(k,d)=>data.get(k)||d,edit:()=>({putString:(k,v)=>({apply:()=>data.set(k,v)})}),
    getAll:()=>({entrySet:()=>({iterator:()=>{
      const items=[...data].map(([k,v])=>({getKey:()=>k,getValue:()=>v}));
      return {hasNext:()=>items.length,next:()=>items.shift()};
    }})})};
  const ctx={java:{util:{concurrent:{locks:{ReentrantLock:class{lock(){} unlock(){}}}}}},
    Api:{getContext:()=>({getSharedPreferences:()=>db})}};
  vm.runInNewContext(fs.readFileSync('chajabot.js','utf8'),ctx);
  function send(msg,user='닉',room='방',group=true,pkg='com.kakao.talk',multi=false){
    let result='';
    ctx.response(room,msg,user,group,{reply:s=>result=s},null,pkg,multi);
    return result;
  }
  return {ctx,send,data};
}
test('채자봇 범위와 자기 응답 제외',()=>{
  const {ctx,send,data}=setup();
  assert.equal(send('!핑'),'');
  ctx.ROOM='방';
  for(const args of [['!핑','닉','다른방'],['!핑','닉','방',false],['!핑','닉','방',true,'other'],['!핑','닉','방',true,'com.kakao.talk',true],['[openbot] 퐁']])assert.equal(send(...args),'');
  assert.equal(data.size,0);
  assert.equal(send('!핑'),'[openbot] 퐁');
});
test('환영, 경고, 차단과 닉네임 분리',()=>{
  const {ctx,send}=setup();ctx.ROOM='방';
  assert.match(send('안녕'),/환영/);
  assert.equal(send('안녕'),'');
  for(let i=1;i<=5;i++)assert.ok(send('금지어').includes(i+'/5'));
  assert.equal(send('!핑'),'');
  assert.match(send('!규칙','다른닉'),/도배/);
  for(let i=0;i<3;i++) send('일반','다른닉');
  assert.match(send('일반','다른닉'),/도배 경고 1/);
});
test('두 순위 문법, 하디 등록과 삭제, 장애 응답',()=>{
  const {ctx,send}=setup();ctx.ROOM='방';
  ctx.levelRank=n=>({GRIEF:1,'Tidal Wave':7})[n];
  assert.match(send('!GRIEF순위'),/#1/);
  assert.match(send('!순위 Tidal Wave'),/#7/);
  assert.match(send('!하디 GRIEF'),/등록/);
  assert.match(send('!리더보드'),/닉 · GRIEF #1/);
  ctx.historyByUser={};
  send('!하디삭제');
  assert.match(send('!리더보드'),/등록 없음/);
  ctx.levelRank=()=>{throw Error()};
  assert.match(send('!GRIEF순위'),/연결 실패/);
});
