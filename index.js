const http = require('http');
const start = Date.now();
const page = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>openbot 2.0</title><style>
*{box-sizing:border-box}body{margin:0;background:#10141e;color:#e8edf8;font:16px system-ui;padding:24px}main{max-width:760px;margin:auto}section{background:#1c2434;border:1px solid #34415a;border-radius:20px;padding:22px;margin:16px 0}h1{font-size:34px}small{color:#aab8d0}input,select,button{font:inherit;padding:12px;border-radius:10px;border:1px solid #46546e;background:#101827;color:white;margin:5px 0;width:100%}button{background:#6557dd;cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere}strong{color:#82e0b4}</style><main><h1>openbot <small>2.0</small></h1><section><strong>SERVER ONLINE</strong><p>카카오톡 미연결 · 테스트 모드</p><small>실제 강퇴 및 메시지 전송 없음</small></section><section><h2>입장 이벤트 테스트</h2><input id="name" placeholder="닉네임" maxlength="60"><select id="type"><option value="unknown">프로필 유형 미확인</option><option value="open">오픈프로필 (가상)</option><option value="basic">기본 프로필 (가상)</option></select><button id="join">입장 시뮬레이션</button><pre id="out"></pre></section><section><h2>기록</h2><small>현재 브라우저에만 저장되는 테스트 기록</small><pre id="log"></pre><button id="clear">테스트 기록 초기화</button></section></main><script>
let counts=Object.create(null),logs=[];try{Object.assign(counts,JSON.parse(localStorage.getItem('ob-counts')||'{}'));logs=JSON.parse(localStorage.getItem('ob-logs')||'[]')}catch(e){}
const el=id=>document.getElementById(id);function render(){el('log').textContent=logs.join('\\n\\n')}render();
el('join').onclick=()=>{const n=el('name').value.trim();if(!n)return;counts[n]=(counts[n]||0)+1;const d=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric',hourCycle:'h23'}).format(new Date());const t=el('type').value;const m='@'+n+' 님이 '+d+'에 입장하였습니다.\\n'+counts[n]+'번째 입장입니다.'+(t==='basic'?'\\n[테스트 경고] 오픈프로필로 변경해주세요.':t==='unknown'?'\\n프로필 유형 미확인':'');el('out').textContent=m;logs.unshift(m);logs=logs.slice(0,100);try{localStorage.setItem('ob-counts',JSON.stringify(counts));localStorage.setItem('ob-logs',JSON.stringify(logs))}catch(e){}render()};
el('clear').onclick=()=>{counts=Object.create(null);logs=[];localStorage.removeItem('ob-counts');localStorage.removeItem('ob-logs');el('out').textContent='';render()};
</script></html>`;
http.createServer((req,res)=>{
const path=new URL(req.url,'http://localhost').pathname;
res.setHeader('Cache-Control','no-store');
if(path==='/'||path==='/health'){res.setHeader('Content-Type','application/json; charset=utf-8');return res.end(JSON.stringify({bot:'openbot v2.0',status:'online',kakaoConnected:false,uptime:Math.floor((Date.now()-start)/1000),dashboard:'/dashboard'}))}
if(path==='/dashboard'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(page)}
res.statusCode=404;res.end('Not found');
}).listen(process.env.PORT||10000,'0.0.0.0');
