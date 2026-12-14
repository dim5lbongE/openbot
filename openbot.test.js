'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {once} = require('node:events');
const {setTimeout:delay} = require('node:timers/promises');
const {createEngine} = require('./engine');
const {createLookup} = require('./forum');
const {createServer} = require('./index');
const env = {ADMIN_USER:'admin',ALLOWED_ROOM:'room',WEBHOOK_SECRET:'test',
  BOT_TOKEN:'local',DB_PATH:':memory:',DASHBOARD_TOKEN:'pass',BANNED_WORDS:'bad'};
const base = {botGroupKey:'room',timestamp:'2026-06-09T12:34:56.789Z',callbackToken:'cb'};
const enter = {op:0,t:'CHAT_JOIN',d:{...base,user:{botUserKey:'user'}}};
let id = 0;
const msg = (content,botUserKey='admin') => ({op:0,t:'MESSAGE_CREATE',
  d:{...base,id:++id,botUserKey,content,isChannelChatroom:false}});
function fixture(t) {
  const engine = createEngine(env,':memory:',async name=>({A:2,B:1}[name]));
  t.after(engine.close);
  engine.handle(enter);
  return engine.handle;
}

test('CHAT_JOIN nested identity, duplicate, reentry and bot lifecycle',t=>{
  const h = fixture(t);
  assert.equal(h(enter),'');
  for (const type of ['LEAVE','ENTRANCE']) assert.equal(h({op:0,t:type,d:{...base,botUserKey:'user'}}),'');
  assert.match(h({...enter,d:{...enter.d,timestamp:'2026-06-09T12:35:00Z'}}),/2번째.*\n환영/);
  assert.equal(h(msg('!내정보','user')),'#1 · 입장 2회 · 경고 0회');
});
test('wrong room and invalid identity ignored',t=>{
  const h = fixture(t);
  const m = msg('!차단 1');
  m.d.botGroupKey='other';
  assert.equal(h(m),'');
  assert.equal(h({...enter,d:base}),'');
  assert.equal(h({...enter,op:1}),'');
  assert.match(h(msg('!차단목록')),/없음/);
});
test('admin guard, warning threshold, duplicate and explicit unblock',t=>{
  const h = fixture(t);
  assert.match(h(msg('!차단목록','user')),/관리자/);
  assert.match(h(msg('!차단 1','user')),/관리자/);
  const four = msg('!경고4 #1');
  assert.match(h(four),/4회 · 차단 없음/);
  assert.equal(h(four),'');
  assert.match(h(msg('!경고1 1')),/5회 · 차단 등록/);
  assert.equal(h(msg('!도움말','user')),'');
  assert.match(h(msg('!경고취소 1')),/4회 · 차단 등록/);
  assert.match(h(msg('!경고초기화 1')),/0회 · 차단 등록/);
  assert.match(h(msg('!차단해제 1')),/차단 없음/);
  assert.match(h(msg('!경고취소 1')),/0회/);
});
test('database survives reopen and blocks known user on reentry',t=>{
  const dir = fs.mkdtempSync(join(tmpdir(),'openbot-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file = join(dir,'db');
  const a = createEngine(env,file);
  a.handle(enter);
  a.handle(msg('!차단 1'));
  a.close();
  const b = createEngine(env,file);
  t.after(b.close);
  assert.equal(b.handle(enter),'');
  assert.match(b.handle({...enter,d:{...enter.d,timestamp:'2026-06-10T12:35:00Z'}}),/차단 대상/);
});
test('hardest CRUD and ranking',async t=>{
  const h = fixture(t);
  h(msg('!추가 1 A'));
  h(msg('!추가 2 B'));
  assert.match(await h(msg('!리더보드')),/#2 — B.*\n#1 — A/);
  assert.match(h(msg('!수정 1 이름 순위')),/이름 순위/);
  h(msg('!삭제 1'));
  assert.doesNotMatch(await h(msg('!리더보드')),/이름/);
  assert.match(await h(msg('!A순위')),/#2/);
});
test('optional moderation only sees delivered messages',t=>{
  const h = fixture(t);
  h(msg('!감지 OFF'));
  assert.equal(h(msg('bad','user')),'');
  h(msg('!감지 ON'));
  assert.match(h(msg('BAD','user')),/금지어/);
  for (let i=0;i<3;i++) h(msg('ok','user'));
  assert.match(h(msg('ok','user')),/도배/);
  h(msg('!감지 OFF'));
  assert.equal(h(msg('bad','user')),'');
});
test('forum format, case-sensitive cache, pending reuse and timeout',async ()=>{
  let calls=0;
  const lookup = createLookup(async url=>{
    calls++;
    if (!url.pathname.endsWith('A%20B')) throw Error('offline');
    return Response.json({status:'success',data:{level_name:'A B',level_rank:4,pointercrate_rank:99}});
  },'https://example.org/{name}?find_by=name');
  assert.deepEqual(await Promise.all([lookup('A B'),lookup('A B')]),[4,4]);
  assert.equal(await lookup('A B'),4);
  assert.equal(calls,1);
  assert.equal(await lookup('a b'),null);
});
async function start(t,request) {
  const server = createServer(env,request,async()=>1);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const url = 'http://127.0.0.1:'+server.address().port;
  const post = (body,secret='test',type='application/json')=>fetch(url+'/kakao/webhook',{
    method:'POST',headers:{'X-Openbot-Secret':secret,'Content-Type':type},body});
  return {url,post};
}
test('health, dashboard and invalid input',async t=>{
  const {url,post} = await start(t);
  assert.equal((await (await fetch(url+'/health')).json()).kakaoConnected,false);
  assert.equal((await fetch(url+'/dashboard')).status,401);
  const html = await (await fetch(url+'/dashboard',{headers:{Authorization:'Basic '+Buffer.from('admin:pass').toString('base64')}})).text();
  new Function(html.split('<script>')[1].split('</script>')[0]);
  assert.equal((await post('{}','wrong')).status,403);
  assert.equal((await post('{}','test','text/plain')).status,415);
  for (const body of ['{','null','[]','{}']) assert.equal((await post(body)).status,400);
  assert.equal((await post('x'.repeat(65537))).status,413);
});
test('HTTP 204 precedes callback completion, Long IDs and token omission',async t=>{
  const calls = [];
  let release;
  const wait = new Promise(resolve=>{release=resolve});
  const {url,post} = await start(t,async (dest,options)=>{
    calls.push({dest,...options});
    await wait;
    return new Response(null,{status:204});
  });
  const event = msg('!GRIEF순위');
  for (const suffix of ['0','1','1']) {
    event.d.id='55818582263021577'+suffix;
    const res = await post(JSON.stringify(event).replace(/"(\d{18})"/,'$1'));
    assert.equal(res.status,204);
    assert.equal(await res.text(),'');
  }
  await post(JSON.stringify(enter));
  await post(JSON.stringify(msg("!도움말")));
  await post(JSON.stringify({...msg("!GRIEF순위"),d:{...msg("!GRIEF순위").d,callbackToken:undefined}}));
  await delay(30);
  assert.equal(calls.length,2);
  assert.equal(calls[0].dest,'https://kapi.kakao.com/v1/bot/callback');
  assert.equal(calls[0].headers.Authorization,'KakaoAK local');
  assert.equal(calls[0].headers['X-Bot-Callback-Token'],'cb');
  assert.match(JSON.parse(calls[0].body).skillResponse.template.outputs[0].simpleText.text,/GRIEF · #1/);
  release();
  await delay(10);
  assert.equal((await (await fetch(url+'/health')).json()).kakaoConnected,true);
});

test('dashboard simulated joins, line breaks, reload and reset',()=>{
  const html = require('node:fs').readFileSync(join(__dirname,'dashboard.html'),'utf8');
  const script = html.split('<script>')[1].split('</script>')[0];
  const storage = new Map();
  const localStorage = {getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  function load() {
    const fields = {name:{value:'테스트'},type:{value:'basic'},join:{},clear:{},log:{},out:{}};
    require('node:vm').runInNewContext(script,{localStorage,document:{getElementById:id=>fields[id]}});
    return fields;
  }
  const a = load();
  a.join.onclick();
  assert.equal(a.out.textContent.split('\n').length,3);
  const b = load();
  b.join.onclick();
  assert.match(b.out.textContent,/2번째/);
  b.clear.onclick();
  assert.equal(load().log.textContent,'');
});

test('manual departure boundary and profile notice require admin',t=>{
  const h=fixture(t);
  assert.match(h(msg('!퇴장확인 1 30','user')),/관리자/);
  assert.match(h(msg('!기본프로필 1','user')),/관리자/);
  assert.match(h(msg('!기본프로필 1')),/변경해/);
  assert.match(h(msg('!퇴장확인 1 -1')),/경과초/);
  assert.match(h(msg('!퇴장확인 1 31')),/초과/);
  assert.match(h(msg('!차단목록')),/없음/);
  assert.match(h(msg('!퇴장확인 1 30')),/차단 등록/);
});
test('public sandbox is isolated and never sends Kakao callbacks',async t=>{
  let calls=0;
  const {url}=await start(t,async ()=>{calls++});
  const html=await (await fetch(url+'/test')).text();
  new Function(html.split('<script>')[1].split('</script>')[0]);
  const post=async(action,session,content,role='host')=>(await fetch(url+'/test/event',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,session,content,role})
  })).json();
  const a=(await post('reset')).session,b=(await post('reset')).session;
  assert.notEqual(a,b);
  for(const key of [a,b]) assert.match((await post('join',key)).reply,/1번째/);
  assert.match((await post('chat',a,'!경고5 1')).reply,/차단 등록/);
  assert.match((await post('join',a)).reply,/차단 대상/);
  assert.match((await post('chat',b,'!차단목록')).reply,/없음/);
  assert.match((await post('chat',b,'!차단 1','guest')).reply,/관리자/);
  await post('reset',a);
  assert.match((await post('chat',a,'!내정보')).reply,/초기화/);
  assert.equal(calls,0);
});

test('rank command forms, multiword names and missing argument',async t=>{
  const h=fixture(t);
  for(const text of ['!순위 A','!A순위','! A 순위','!순위: A']) {
    assert.equal(await h(msg(text)),'A · #2');
  }
  assert.match(await h(msg('!순위')),/예\)/);
  assert.match(await h(msg('!순위 Tidal Wave')),/^Tidal Wave ·/);
});
test('test room accepts nickname entry and ranks before joining',async t=>{
  const {createSandbox}=require('./sandbox');
  const box=createSandbox(async name=>name==='Tidal Wave'?7:null);
  t.after(box.close);
  let session;
  async function send(content,role='host'){
    const data={session,action:content?'chat':'reset',role,content};
    const req=require('node:stream').Readable.from([Buffer.from(JSON.stringify(data))]);
    req.method='POST';
    req.headers={'content-type':'application/json'};
    let result;
    await box.handle(req,{writeHead(){},end(s){result=JSON.parse(s)}});
    session=result.session;
    return result.reply;
  }
  await send();
  assert.equal(await send('순위 Tidal Wave'),'Tidal Wave · #7');
  assert.equal(await send('Tidal Wave순위'),'Tidal Wave · #7');
  assert.match(await send('dim5l입장'),/^dim5l 님.*1번째/);
  assert.match(await send('other입장'),/^other 님.*1번째/);
  assert.match(await send('dim5l 입장'),/^dim5l 님.*2번째/);
  assert.match(await send('!차단 1'),/차단 등록/);
  assert.match(await send('!순위 Tidal Wave','guest'),/차단해제/);
});

test('setup expires, accepts only first matching message and never grants privileges',()=>{
  let now=100;
  const config={BOT_TOKEN:'bot',WEBHOOK_SECRET:'secret'};
  const s=require('./setup').createSetup(config,()=>now);
  const {command}=s.status();
  assert.ok(command.startsWith('!연결 '));
  assert.equal(s.observe(msg('!연결 wrong')),false);
  assert.equal(s.observe(msg(command)),true);
  assert.equal(s.observe(msg(command,'other')),false);
  assert.deepEqual(s.status().result,{ALLOWED_ROOM:'room',ADMIN_USER:'admin'});
  assert.equal(config.ADMIN_USER,undefined);
  now+=300001;
  assert.equal(s.observe(msg(command)),false);
  assert.equal(s.status().result,undefined);
  assert.notEqual(s.status().command,command);
  assert.equal(require('./setup').createSetup(env).status().command,undefined);
});
test('setup requires authentication and webhook proof, no token disclosure',async t=>{
  const server=createServer({...env,ALLOWED_ROOM:'',ADMIN_USER:''},()=>assert.fail());
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port;
  for(const path of ['/setup','/setup/status']) assert.equal((await fetch(url+path)).status,401);
  const status=async()=> (await fetch(url+'/setup/status',{headers:{
    Authorization:'Basic '+Buffer.from('admin:pass').toString('base64')}})).json();
  const first=await status();
  const post=secret=>fetch(url+'/kakao/webhook',{method:'POST',headers:{
    'Content-Type':'application/json','X-Openbot-Secret':secret},body:JSON.stringify(msg(first.command))});
  assert.equal((await post('wrong')).status,403);
  assert.equal((await status()).result,undefined);
  assert.equal((await post('test')).status,204);
  await delay(20);
  const next=await status();
  assert.equal(next.result.ADMIN_USER,'admin');
  assert.ok(!JSON.stringify(next).includes('local'));
  assert.equal((await (await fetch(url+'/health')).json()).kakaoConfigured,false);
});

test('custom notice, rules and automatic strikes survive real join sequences',t=>{
  const h=fixture(t);
  assert.match(h(msg('!공지설정 오늘 대회')),/설정 완료/);
  h(msg('!규칙설정 서로 존중'));
  h(msg('!금지어설정 스팸,광고'));
  assert.match(h(msg('!공지설정 바꾸기','user')),/관리자/);
  const again={...enter,d:{...enter.d,timestamp:'2026-06-10T12:35:00Z'}};
  assert.match(h(again),/2번째.*\n환영.*\n.*오늘 대회\n.*서로 존중/);
  assert.equal(h(again),'');
  for(let i=1;i<=5;i++){
    const event=msg('스팸 광고','user');
    assert.ok(h(event).includes('경고 '+i+'/5'));
    assert.equal(h(event),'');
  }
  assert.equal(h(msg('!내정보','user')),'');
  assert.match(h(msg('!차단목록')),/#1/);
  assert.match(h({...enter,d:{...enter.d,timestamp:'2026-06-11T12:35:00Z'}}),/3번째.*\n차단 대상/);
  assert.match(h({...enter,d:{...enter.d,user:{botUserKey:'other'}}}),/1번째/);
});
test('spam counts once per five messages and expires',()=>{
  const {checkViolation}=require('./openbot-android');
  const recent={};
  for(let i=0;i<4;i++)assert.equal(checkViolation(recent,1,'hi',[],i),'');
  assert.equal(checkViolation(recent,1,'hi',[],6000),'');
  for(let i=1;i<4;i++)assert.equal(checkViolation(recent,1,'hi',[],6000+i),'');
  assert.equal(checkViolation(recent,1,'hi',[],6004),'도배');
  assert.equal(checkViolation(recent,1,'hi',[],6005),'');
});
test('Android notifications: room isolation, no join inference, dedup and saved block',()=>{
  const {makeAndroidBot}=require('./openbot-android');
  let data=null;
  const db={readObject:()=>data,writeObject:(_,s)=>{data=structuredClone(s)}};
  const config={room:'test',channelId:'987',words:['spam'],notice:'notice',rules:'rules',greetFirstMessage:true};
  const answers=[];
  const base={packageName:'com.kakao.talk',isGroupChat:true,room:'test',channelId:987,
    author:{hash:'sender'},content:'hello',logId:1,reply:s=>answers.push(s)};
  const handle=makeAndroidBot(config,db);
  handle({...base,channelId:123});
  handle({...base,author:{}});
  assert.equal(answers.length,0);
  handle(base);
  handle(base);
  assert.equal(answers.length,1);
  assert.doesNotMatch(answers[0],/번째/);
  for(let i=2;i<=6;i++)handle({...base,logId:i,content:'spam'});
  assert.match(answers.at(-1),/자동 차단/);
  makeAndroidBot(config,db)({...base,logId:7,content:'!공지'});
  assert.equal(answers.length,6);
});

test('Android download and constrained rank lookup',async t=>{
  const queries=[];
  const server=createServer(env,undefined,async name=>{queries.push(name);return 7});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port;
  const apk=await fetch(url+'/android');
  assert.equal(apk.headers.get('content-type'),'application/vnd.android.package-archive');
  assert.deepEqual(Buffer.from(await apk.arrayBuffer()),fs.readFileSync(join(__dirname,'downloads','openbot-3.6.0.apk')));
  for(const name of ['..','https://example.org/path','','a'.repeat(101)]) {
    assert.equal((await fetch(url+'/api/level?name='+encodeURIComponent(name))).status,400);
  }
  assert.deepEqual(await (await fetch(url+'/api/level?name=Tidal+Wave')).json(),{rank:7});
  assert.deepEqual(queries,['Tidal Wave']);
});
