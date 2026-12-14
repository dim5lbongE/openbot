'use strict';

const {randomUUID} = require('node:crypto');
const {createEngine,rankName} = require('./engine');
const {createLookup} = require('./forum');

function createSandbox(customLookup) {
  const sessions = new Map();
  const lookup = customLookup || createLookup(fetch,'https://gmdkoreaforum.com/api/demonlist/levels/{name}?find_by=name',200);
  const ttl = 10*60*1000;
  let windowStart = 0, requests = 0;
  function remove(key) {
    sessions.get(key)?.engine.close();
    sessions.delete(key);
  }
  const timer = setInterval(()=>{
    for (const [key,s] of sessions) if (Date.now()-s.time >= ttl) remove(key);
  },30000);
  timer.unref();

  async function handle(req,res) {
    const send = (status,reply,session) => {
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify({reply,session}));
    };
    if (req.method !== 'POST') return send(405,'POST만 허용합니다.');
    if (req.headers['content-type'] !== 'application/json') return send(415,'JSON 형식이 필요합니다.');
    if (Date.now()-windowStart >= 60000) {windowStart=Date.now(); requests=0}
    if (++requests>360) return send(429,'잠시 후 다시 시도하세요.');
    const parts = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 2048) return send(413,'입력이 너무 깁니다.');
      parts.push(chunk);
    }
    let data;
    try {data = JSON.parse(Buffer.concat(parts).toString())} catch {return send(400,'잘못된 요청입니다.')}
    const {session,action,content,role} = data || {};
    if (action === 'reset') {
      if (session) remove(session);
      if (sessions.size >= 64) return send(429,'테스트방이 가득 찼습니다. 잠시 후 다시 시도하세요.');
      const key = randomUUID();
      const profile = {active:'guest',names:new Map()};
      const engine = createEngine({ALLOWED_ROOM:'demo',ADMIN_USER:'host',BANNED_WORDS:'금지어'},
        ':memory:',lookup,uid=>profile.names.get(uid)||'');
      sessions.set(key,{engine,profile,time:Date.now(),id:0});
      return send(200,'새 테스트방입니다. dim5l입장 또는 !순위 GRIEF 를 입력하세요.',key);
    }
    const state = sessions.get(session);
    if (!state || Date.now()-state.time>=ttl || state.id>=150) {
      if (state) remove(session);
      return send(410,'테스트가 끝났습니다. 초기화를 눌러주세요.');
    }
    if (!['join','chat'].includes(action) || (action==='chat' &&
        (!['host','guest'].includes(role) || typeof content!=='string' || content.length>120))) {
      return send(400,'입력값을 확인하세요.');
    }
    const text=action==='chat'?content.trim():'';
    const entry=text.match(/^([^!#\r\n][^\r\n]{0,29}?)\s*입장$/u);
    const join=action==='join' || Boolean(entry);
    if (join) {
      const p=state.profile;
      const name=entry ? entry[1].trim() : p.names.get(p.active)||'회원';
      p.active = p.names.size ? 'guest:'+name : 'guest';
      for (const [uid,known] of p.names) if (known===name) p.active=uid;
      p.names.set(p.active,name);
    }
    const rank=!join && rankName(text)!==null;
    if (!state.id && !join && !rank) return send(400,'먼저 dim5l입장처럼 닉네임 뒤에 입장을 붙여 주세요.');
    state.time=Date.now();
    const id=++state.id;
    const d={botGroupKey:'demo',timestamp:new Date(state.time).toISOString()};
    if (join) {
      state.lastJoin=Math.max(state.time,(state.lastJoin || 0)+1);
      d.timestamp=new Date(state.lastJoin).toISOString();
    }
    // A lookup before the first join must leave member #1 for the guest.
    if (id===1 && !join) state.engine.handle({op:0,t:'MESSAGE_CREATE',
      d:{...d,id:0,content:'',botUserKey:'guest'}});
    const event=join
      ? {op:0,t:'CHAT_JOIN',d:{...d,user:{botUserKey:state.profile.active}}}
      : {op:0,t:'MESSAGE_CREATE',d:{...d,id,content:rank&&!text.startsWith('!')?'!'+text:text,botUserKey:role==="guest"?state.profile.active:role}};
    const reply=await state.engine.handle(event);
    send(200,reply || (role==='guest'
      ? '회원 응답이 제한됐거나 명령이 인식되지 않았습니다. 관리자에서 !차단목록을 확인하세요.'
      : '명령어를 확인하세요. 예) !순위 GRIEF 또는 !도움말'),session);
  }
  return {handle,close(){
    clearInterval(timer);
    for (const key of sessions.keys()) remove(key);
  }};
}
module.exports={createSandbox};
