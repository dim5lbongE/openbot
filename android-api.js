'use strict';
const {createLookup} = require('./forum');
const fs = require('node:fs');
const path = require('node:path');
const filename='openbot-3.6.0.apk';

function androidAPI(lookup=createLookup(fetch,'https://gmdkoreaforum.com/api/demonlist/levels/{name}?find_by=name',250)) {
  let start=0,count=0;
  return async (req,res)=>{
    if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405);res.end();return}
    if (req.url.split('?')[0]==='/android'){
      const apk=path.join(__dirname,'downloads',filename);
      const stat=await fs.promises.stat(apk);
      res.writeHead(200,{'Content-Type':'application/vnd.android.package-archive',
        'Content-Disposition':'attachment; filename="'+filename+'"','Content-Length':stat.size});
      if(req.method==='HEAD') return res.end();
      const stream=fs.createReadStream(apk);
      stream.on('error',()=>res.destroy());
      stream.pipe(res);
      return;
    }
    const respond=(code,rank=null)=>{
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify({rank}));
    };
    if (Date.now()-start>=60000){start=Date.now();count=0}
    if (++count>120) return respond(429);
    const params=new URLSearchParams(req.url.slice(req.url.indexOf('?')+1));
    const name=(params.get('name')||'').trim();
    if (!name || name.length>100 || !/^[\p{L}\p{N} ._!?&()'+-]+$/u.test(name) || /^\.+$/.test(name)) return respond(400);
    const rank=await lookup(name);
    return respond(200,rank);
  };
}
module.exports={androidAPI};
