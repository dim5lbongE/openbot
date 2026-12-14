'use strict';
const {rankName}=require('../engine');
const {createLookup}=require('../forum');
const id=x=>typeof x!=='number' && /^[1-9]\d{0,18}$/.test(String(x)) ? String(x) : '';
const linked=u=>Boolean(id(u?.linkId));
// node-kakao 4.5.0 OpenMemberStruct.pli is optional. Never infer type from a nickname.
function candidate(u){
  return u?.userType===1000 && u.perm===2 && Object.hasOwn(u,'linkId') &&
    u.linkId===undefined && Number.isSafeInteger(u.openToken) && u.openToken>0;
}
function bind(client,room,mode,report,lookup=createLookup()){
  const handled=new Map();
  let active=true;
  const current=()=>active && client.logon && client.channelList.open.get(room.channelId)===room &&
    room.info.directChannel===false && id(room.linkId);
  const fresh=log=>Number.isSafeInteger(log?.sendAt) && Math.abs(Date.now()-log.sendAt)<15000;
  function claim(log,user){
    if(!current()||!fresh(log)||!id(log.logId)||!id(user?.userId)||id(user.userId)===id(client.clientUser.userId))return false;
    const key=log.logId+'_'+user.userId;
    for(const [k,t] of handled){if(Date.now()-t<30000)break;handled.delete(k)}
    if(handled.has(key)||handled.size>=4096)return false;
    handled.set(key,Date.now());return true;
  }
  let lastRemoval=0;
  async function join(log,ch,user){
    if(ch!==room||!claim(log,user)||!candidate(user))return;
    const me=client.clientUser;
    const data=await room.getLatestUserInfo(me,user);
    if(!data.success || data.result?.length!==2 || !current() || !fresh(log))return report('skipped');
    const self=data.result.find(u=>id(u.userId)===id(me.userId));
    const target=data.result.find(u=>id(u.userId)===id(user.userId));
    // A known open profile in the same response guards against globally missing link IDs.
    const cached=room.getUserInfo(user);
    if(!linked(self)||![1,4].includes(self.perm)||!candidate(target)||
      user.openToken!==target.openToken || !candidate(cached)||cached.openToken!==user.openToken||id(cached.userId)!==id(user.userId) ||
      Date.now()-lastRemoval<5000)return report('skipped');
    if(mode!=='enforce')return report('would-remove');
    lastRemoval=Date.now();
    const res=await room.kickUser(target);
    report(res.success?'removal-accepted':'removal-rejected');
  }
  async function chat(data,ch){
    const log=data.chat;
    if(ch!==room||log?.type!==1||typeof log.text!=='string'||!log.text.startsWith('!'))return;
    const name=rankName(log.text);
    if(!name||name.length>100||!/^[-\p{L}\p{N} ._!?&()'+]+$/u.test(name)||/^\.+$/.test(name)||!claim(log,log.sender))return;
    const rank=await lookup(name);
    if(mode!=='enforce')return report('would-reply');
    if(current()&&fresh(log))report((await room.sendChat(name+' · '+(rank?'#'+rank:'순위 미확인'))).success?'replied':'reply-failed');
  }
  const safe=fn=>(...args)=>fn(...args).catch(()=>report('event-error'));
  const a=safe(join), b=safe(chat);
  client.on('user_join',a);client.on('chat',b);
  return ()=>{active=false;client.off('user_join',a);client.off('chat',b)};
}
function start(env,state){
  const mode=env.OPENCHAT_MODE;
  if(!mode)return ()=>{};
  if(!['observe','enforce'].includes(mode)||!id(env.OPENCHAT_ROOM)||!id(env.OPENCHAT_USER)||
    !env.OPENCHAT_DEVICE||!env.OPENCHAT_ACCESS||!env.OPENCHAT_REFRESH||env.BOT_TOKEN){
    state.status='check-config';return ()=>{};
  }
  let sdk;
  try{sdk=require('node-kakao')}catch{state.status='missing-sdk';return ()=>{}}
  const client=new sdk.TalkClient();
  let detach,stopped=false;
  const close=()=>{stopped=true;detach?.();if(client.logon)client.close()};
  function stop(reason){if(stopped)return;state.status=reason;close()}
  client.on('error',()=>stop('client-error'));
  client.on('disconnected',()=>stop('disconnected'));
  client.on('switch_server',()=>stop('disconnected'));
  state.status='connecting';
  const timeout=setTimeout(()=>stop('timeout'),30000);
  timeout.unref();
  async function connect(){
    const userId=sdk.Long.fromString(env.OPENCHAT_USER),roomId=sdk.Long.fromString(env.OPENCHAT_ROOM);
    if(id(userId)!==env.OPENCHAT_USER||id(roomId)!==env.OPENCHAT_ROOM)return stop('check-config');
    const login=await client.login({userId,deviceUUID:env.OPENCHAT_DEVICE,accessToken:env.OPENCHAT_ACCESS,refreshToken:env.OPENCHAT_REFRESH});
    if(stopped){if(client.logon)client.close();return}
    if(!login.success||id(client.clientUser.userId)!==env.OPENCHAT_USER)return stop('login-failed');
    const room=client.channelList.open.get(roomId);
    if(!room||room.info.directChannel!==false||!id(room.linkId))return stop('room-unavailable');
    detach=bind(client,room,mode,event=>console.info('openchat',event));
    state.status=mode;
  }
  connect().catch(()=>stop('connection-error')).finally(()=>clearTimeout(timeout));
  return ()=>{clearTimeout(timeout);stop('stopped')};
}
module.exports={bind,start};
