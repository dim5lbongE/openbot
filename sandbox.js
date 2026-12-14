'use strict';

const {randomUUID} = require('node:crypto');
const {createEngine} = require('./engine');
const {createLookup} = require('./forum');

function createSandbox() {
  const sessions = new Map();
  const lookup = createLookup(fetch,'https://gmdkoreaforum.com/api/demonlist/levels/{name}?find_by=name');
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
      const engine = createEngine({ALLOWED_ROOM:'demo',ADMIN_USER:'host',BANNED_WORDS:'금지어'},
        ':memory:',name=>name==='GRIEF' ? lookup(name) : Promise.resolve(null));
      sessions.set(key,{engine,time:Date.now(),id:0});
      return send(200,'새 테스트방입니다. 먼저 입장 버튼을 누르세요.',key);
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
    if (!state.id && action!=='join') return send(400,'먼저 입장 버튼을 누르세요.');
    state.time=Date.now();
    const id=++state.id;
    const d={botGroupKey:'demo',timestamp:new Date(state.time+id).toISOString()};
    const event=action==='join'
      ? {op:0,t:'CHAT_JOIN',d:{...d,user:{botUserKey:'guest'}}}
      : {op:0,t:'MESSAGE_CREATE',d:{...d,id,content,botUserKey:role}};
    const reply=await state.engine.handle(event);
    send(200,reply || '응답 없음',session);
  }
  return {handle,close(){
    clearInterval(timer);
    for (const key of sessions.keys()) remove(key);
  }};
}
module.exports={createSandbox};
