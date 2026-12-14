const http = require('http');
const start = Date.now();
const page = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>openbot 3.0</title><style>
*{box-sizing:border-box}body{margin:0;background:#10141e;color:#e8edf8;font:16px system-ui;padding:24px}main{max-width:760px;margin:auto}section{background:#1c2434;border:1px solid #34415a;border-radius:20px;padding:22px;margin:16px 0}h1{font-size:34px}small{color:#aab8d0}input,select,button{font:inherit;padding:12px;border-radius:10px;border:1px solid #46546e;background:#101827;color:white;margin:5px 0;width:100%}button{background:#6557dd;cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere}strong{color:#82e0b4}</style><main><h1>openbot <small>3.0</small></h1><section><strong>SERVER ONLINE</strong><p>카카오톡 미연결 · 테스트 모드</p><small>실제 강퇴 및 메시지 전송 없음</small></section><section><h2>입장 이벤트 테스트</h2><input id="name" placeholder="닉네임" maxlength="60"><select id="type"><option value="unknown">프로필 유형 미확인</option><option value="open">오픈프로필 (가상)</option><option value="basic">기본 프로필 (가상)</option></select><button id="join">입장 시뮬레이션</button><pre id="out"></pre></section><section><h2>기록</h2><small>현재 브라우저에만 저장되는 테스트 기록</small><pre id="log"></pre><button id="clear">테스트 기록 초기화</button></section></main><script>
let counts=Object.create(null),logs=[];try{Object.assign(counts,JSON.parse(localStorage.getItem('ob-counts')||'{}'));logs=JSON.parse(localStorage.getItem('ob-logs')||'[]')}catch(e){}
const el=id=>document.getElementById(id);function render(){el('log').textContent=logs.join('\\n\\n')}render();
el('join').onclick=()=>{const n=el('name').value.trim();if(!n)return;counts[n]=(counts[n]||0)+1;const d=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric',hourCycle:'h23'}).format(new Date());const t=el('type').value;const m='@'+n+' 님이 '+d+'에 입장하였습니다.\\n'+counts[n]+'번째 입장입니다.'+(t==='basic'?'\\n[테스트 경고] 오픈프로필로 변경해주세요.':t==='unknown'?'\\n프로필 유형 미확인':'');el('out').textContent=m;logs.unshift(m);logs=logs.slice(0,100);try{localStorage.setItem('ob-counts',JSON.stringify(counts));localStorage.setItem('ob-logs',JSON.stringify(logs))}catch(e){}render()};
el('clear').onclick=()=>{counts=Object.create(null);logs=[];localStorage.removeItem('ob-counts');localStorage.removeItem('ob-logs');el('out').textContent='';render()};
</script></html>`;

const rooms=new Map();
const cache=new Map();
function room(id){if(!rooms.has(id))rooms.set(id,new Map());return rooms.get(id)}
function member(r,id){if(!r.has(id))r.set(id,{name:id,joins:0,warning:0,blocked:false,entered:null,hardest:null});return r.get(id)}
async function rank(name){
 const endpoint=process.env.FORUM_LOOKUP_URL;
 if(!endpoint)return null;
 const key=name.toLowerCase();const hit=cache.get(key);if(hit&&Date.now()-hit.at<300000)return hit.value;
 const u=new URL(endpoint.replace('{name}',encodeURIComponent(name)));
 const response=await fetch(u,{signal:AbortSignal.timeout(5000)});if(!response.ok)throw Error('forum unavailable');
 const data=await response.json();const list=Array.isArray(data)?data:Array.isArray(data.data)?data.data:[data.data||data];
 const item=list.find(x=>String(x.name||x.levelName||'').toLowerCase()===key);
 const value=item&&Number.isInteger(Number(item.rank))&&Number(item.rank)>0?Number(item.rank):null;
 cache.set(key,{at:Date.now(),value});return value;
}
async function command(r,actor,content,admin){
 const c=content.trim();const a=c.split(/\s+/);const op=a.shift();const target=a.shift();
 if(c==='!도움말')return '!맵이름순위 / !리더보드 / !차단목록 / 관리자: !추가 ID 맵 / !수정 ID 맵 / !삭제 ID / !경고1 ID / !차단 ID / !차단해제 ID';
 if(c==='!리더보드'){const rows=await Promise.all([...r.values()].filter(x=>x.hardest).map(async x=>({...x,rank:await rank(x.hardest).catch(()=>null)})));rows.sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity));return '[ HARDEST LEADERBOARD ]\n'+(rows.map((x,i)=>x.name+' — '+x.hardest+' (#'+(x.rank??'미확인')+')').join('\n')||'등록 없음')}
 if(c==='!차단목록')return '[ 차단목록 ]\n'+([...r.values()].filter(x=>x.blocked).map(x=>x.name).join('\n')||'없음');
 if(/^!.+순위$/.test(c)){const n=c.slice(1,-2).trim();const k=await rank(n).catch(()=>null);return n+' : '+(k===null?'순위 미확인 (API 설정 또는 맵 확인 필요)':'#'+k)}
 if(!/^!(추가|수정|삭제|차단|차단해제|경고[1-5]|경고취소|경고초기화)$/.test(op))return '';
 if(!admin)return '관리자 전용 명령어입니다.';
 if(!target||!r.has(target))return '기록된 사용자 ID를 입력하세요.';
 const m=r.get(target);
 if(op==='!추가'||op==='!수정'){if(!a.length)return '맵 이름을 입력하세요.';m.hardest=a.join(' ')}
 if(op==='!삭제')m.hardest=null;
 if(op==='!차단')m.blocked=true;
 if(op==='!차단해제')m.blocked=false;
 if(/^!경고[1-5]$/.test(op)){m.warning+=Number(op.slice(-1));if(m.warning>=5)m.blocked=true}
 if(op==='!경고취소')m.warning=Math.max(0,m.warning-1);
 if(op==='!경고초기화')m.warning=0;
 return m.name+' | 경고 '+m.warning+'회 | '+(m.blocked?'차단 등록 (실제 강퇴는 방장 수동 처리)':'처리 완료');
}
async function event(e){
 const d=e.d||{};if(!d.botGroupKey||!d.botUserKey||d.botGroupKey!==process.env.ALLOWED_ROOM)return;
 const r=room(d.botGroupKey),m=member(r,d.botUserKey);
 const t=Date.parse(d.timestamp);const now=Number.isFinite(t)?t:Date.now();
 let reply='';
 if(e.t==='ENTRANCE'||e.t==='CHAT_JOIN'){m.joins++;m.entered=now;reply=m.blocked?'차단 대상 재입장: 방장 확인 필요':m.name+' 입장 '+m.joins+'회'}
 if(e.t==='LEAVE'){if(m.entered!==null&&now>=m.entered&&now-m.entered<=30000)m.blocked=true;m.entered=null}
 if(e.t==='MESSAGE_CREATE')reply=await command(r,d.botUserKey,String(d.content||''),d.botUserKey===process.env.ADMIN_USER);
 if(reply&&d.callbackToken&&process.env.BOT_TOKEN){const result=await fetch('https://kapi.kakao.com/v1/bot/callback',{method:'POST',headers:{Authorization:'KakaoAK '+process.env.BOT_TOKEN,'X-Bot-Callback-Token':d.callbackToken,'Content-Type':'application/json'},body:JSON.stringify({skillResponse:{version:'2.0',template:{outputs:[{simpleText:{text:reply.slice(0,900)}}]}}}),signal:AbortSignal.timeout(8000)});if(!result.ok)console.error('callback status',result.status)}
}

http.createServer((req,res)=>{
const path=new URL(req.url,'http://localhost').pathname;
res.setHeader('Cache-Control','no-store');
if(path==='/kakao/webhook'&&req.method==='POST'){
 if(!process.env.WEBHOOK_SECRET||req.headers['x-openbot-secret']!==process.env.WEBHOOK_SECRET){res.statusCode=403;return res.end()}
 let body='';req.on('data',c=>{body+=c;if(body.length>65536)req.destroy()});req.on('end',()=>{let e;try{e=JSON.parse(body)}catch{res.statusCode=400;return res.end()}res.statusCode=204;res.end();if(e.op===0)event(e).catch(()=>console.error('event processing failed'))});return;
}
if(path==='/dashboard'&&(!process.env.DASHBOARD_TOKEN||req.headers.authorization!=='Basic '+Buffer.from('admin:'+process.env.DASHBOARD_TOKEN).toString('base64'))){res.statusCode=401;res.setHeader('WWW-Authenticate','Basic realm="openbot"');return res.end('Dashboard authentication required')}

if(path==='/'||path==='/health'){res.setHeader('Content-Type','application/json; charset=utf-8');return res.end(JSON.stringify({bot:'openbot v3.0',status:'online',kakaoConnected:false,uptime:Math.floor((Date.now()-start)/1000),dashboard:'/dashboard'}))}
if(path==='/dashboard'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(page)}
res.statusCode=404;res.end('Not found');
}).listen(process.env.PORT||10000,'0.0.0.0');
