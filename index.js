'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {timingSafeEqual} = require('node:crypto');
const {createEngine} = require('./engine');
const {version} = require('./package.json');
const page = fs.readFileSync(path.join(__dirname,'dashboard.html'));
const sandboxPage = fs.readFileSync(path.join(__dirname,'test.html'));
const setupPage = fs.readFileSync(path.join(__dirname,'setup.html'));
const callback = 'https://kapi.kakao.com/v1/bot/callback';

function equal(a,b) {
  if (!a || !b) return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left,right);
}

function createServer(env=process.env, request=fetch, lookup) {
  const filename = env.DB_PATH || path.join(__dirname,'data','openbot.sqlite');
  fs.mkdirSync(path.dirname(filename),{recursive:true});
  const engine = createEngine({...env,rankOnly:true},filename,lookup);
  const android = require('./android-api').androidAPI(lookup);
  const sandbox = require('./sandbox').createSandbox();
  const setup = require('./setup').createSetup(env);
  const configured = Boolean(env.BOT_TOKEN && env.ALLOWED_ROOM && env.WEBHOOK_SECRET);
  const worker={status:"disabled"};
  const stopWorker=require("./worker").start(env,worker);
  let lastCallback = 0;

  async function dispatch(event) {
    if (setup.observe(event)) return;
    const reply = await engine.handle(event);
    const token = event.d.callbackToken;
    if (!reply || !env.BOT_TOKEN || typeof token !== 'string' || !token) return;
    const text = Array.from(reply.replaceAll('{{','｛｛')).slice(0,990).join('');
    const response = await request(callback,{
      method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
      headers:{Authorization:'KakaoAK '+env.BOT_TOKEN,'X-Bot-Callback-Token':token,'Content-Type':'application/json'},
      body:JSON.stringify({skillResponse:{version:'2.0',template:{outputs:[{simpleText:{text}}]}}})
    });
    if (response.ok) lastCallback = Date.now();
    else console.error('Kakao callback HTTP',response.status);
    await response.body?.cancel();
  }

  const server = http.createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    const end = (status,body='') => {res.statusCode=status; res.end(body)};
    const route = req.url.split('?')[0];
    if (route === '/api/level' || route === '/android') {
      return android(req,res).catch(()=>{if(!res.headersSent) end(503);else res.destroy()});
    }
    if (route === '/test/event') {
      return sandbox.handle(req,res).catch(()=>{if (!res.headersSent) end(500)});
    }
    if (route === '/kakao/webhook') {
      if (req.method !== 'POST') return end(405);
      if (!equal(req.headers['x-openbot-secret'],env.WEBHOOK_SECRET)) return end(403);
      if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return end(415);
      const chunks = [];
      let size = 0;
      req.on('error',()=>res.destroy());
      req.on('data',chunk=>{
        size += chunk.length;
        if (size <= 65536) chunks.push(chunk);
        else if (!res.writableEnded) end(413);
      });
      req.on('end',()=>{
        if (res.writableEnded) return;
        let event;
        try {
          // Kakao Long IDs exceed JS safe integer precision.
          event = JSON.parse(Buffer.concat(chunks).toString('utf8'),(key,value,context)=>
            key === 'id' && typeof value === 'number' ? context.source : value);
        } catch {return end(400)}
        if (!Number.isInteger(event?.op) || typeof event.t !== 'string' ||
            !event.d || typeof event.d !== 'object' || Array.isArray(event.d)) return end(400);
        res.once('finish',()=>setImmediate(()=>dispatch(event).catch(()=>console.error('Event processing failed'))));
        end(204);
      });
      return;
    }
    if (!['GET','HEAD'].includes(req.method)) return end(405);
    if (route === '/' || route === '/health') {
      res.setHeader('Content-Type','application/json; charset=utf-8');
      return end(200,JSON.stringify({bot:'openbot v'+version,status:'online',version,
        revision:env.RENDER_GIT_COMMIT?.slice(0,8),kakaoConfigured:configured,
        kakaoConnected:configured && Date.now()-lastCallback < 300000,
        openchatWorker:worker.status,uptime:Math.floor(process.uptime()),dashboard:'/dashboard',test:'/test'}));
    }
    if (route === '/test') {
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.setHeader('X-Frame-Options','DENY');
      return end(200,sandboxPage);
    }
    if (['/dashboard','/setup','/setup/status'].includes(route)) {
      if (!env.DASHBOARD_TOKEN || !equal(req.headers.authorization,
          'Basic '+Buffer.from('admin:'+env.DASHBOARD_TOKEN).toString('base64'))) {
        res.setHeader('WWW-Authenticate','Basic realm="openbot"');
        return end(401);
      }
      res.setHeader('Content-Type','text/html; charset=utf-8');
      res.setHeader('X-Frame-Options','DENY');
      res.setHeader('Referrer-Policy','no-referrer');
      if (route === '/setup/status') {
        res.setHeader('Content-Type','application/json; charset=utf-8');
        return end(200,JSON.stringify(setup.status()));
      }
      return end(200,route==='/setup' ? setupPage : page);
    }
    end(404);
  });
  server.once("close",stopWorker);
  server.once('close',engine.close);
  server.once('close',sandbox.close);
  return server;
}

if (require.main === module) {
  createServer().listen(Number(process.env.PORT || 10000),'0.0.0.0',()=>console.log('openbot',version,'ready'));
}
module.exports = {createServer};
