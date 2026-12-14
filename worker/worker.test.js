'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {bind,start}=require('./index');
function fixture(mode='enforce'){
  const client=new EventEmitter(),kicks=[],sent=[],events=[];
  const self={userId:'1',linkId:'52',perm:4};
  const user={userId:'123456789012345678',userType:1000,linkId:undefined,openToken:123,perm:2};
  const log={logId:'22',sendAt:Date.now()};
  const room={channelId:'12',linkId:'43',info:{directChannel:false},
    getUserInfo:()=>user,getLatestUserInfo:async()=>({success:true,result:[self,user]}),
    kickUser:async u=>{kicks.push(u.userId);return {success:true}},
    sendChat:async s=>{sent.push(s);return {success:true}}};
  Object.assign(client,{logon:true,clientUser:self,channelList:{open:{get:()=>room}}});
  const close=bind(client,room,mode,e=>events.push(e),async n=>n==='GRIEF'?1:null);
  const join=()=>client.listeners('user_join')[0](log,room,user);
  const say=text=>client.listeners('chat')[0]({chat:{...log,text,type:1,sender:user}},room);
  return {client,room,user,self,log,kicks,sent,events,join,say,close};
}
test('일반 참여자만 재확인 후 1회 실행',async()=>{
  const f=fixture(); await Promise.all([f.join(),f.join()]);
  assert.deepEqual(f.kicks,[f.user.userId]);assert.deepEqual(f.events,['removal-accepted']);
});
test('프로필, 권한, 지연, 기준 계정, 방, 누락 검사',async()=>{
  for(const change of [f=>f.user.linkId='123',f=>delete f.user.linkId,f=>f.user.linkId=null,
    f=>f.user.perm=1,f=>f.user.perm=4,f=>f.user.userId='1',f=>delete f.self.linkId,
    f=>f.self.perm=2,f=>f.log.sendAt-=30000,f=>f.room.info.directChannel=true,
    f=>f.client.channelList.open.get=()=>null,f=>f.room.getLatestUserInfo=async()=>({success:false}),
    f=>f.room.getLatestUserInfo=async()=>({success:true,result:[f.self,{...f.user,linkId:'12'}]})]){
    const f=fixture();change(f);await f.join();assert.equal(f.kicks.length,0);
  }
});
test('중지 및 관찰 모드는 실제 조작 없음',async()=>{
  const f=fixture('observe');await f.join();f.log.logId='23';await f.say('!GRIEF순위');
  assert.deepEqual(f.events,['would-remove','would-reply']);assert.deepEqual([...f.sent,...f.kicks],[]);
  const g=fixture();const p=g.join();g.close();await p;assert.deepEqual(g.kicks,[]);
});
test('지정 방 순위만 전송, 중복 무시',async()=>{
  const f=fixture();await f.say('!규칙');await f.say('!순위 GRIEF');await f.say('!순위 GRIEF');
  f.log.logId='24';await f.say('!GRIEF순위');assert.deepEqual(f.sent,['GRIEF · #1','GRIEF · #1']);
});
test('설정 누락 시 로그인 시도 없음',()=>{
 const state={};start({OPENCHAT_MODE:'enforce'},state)();assert.equal(state.status,'check-config');
});
