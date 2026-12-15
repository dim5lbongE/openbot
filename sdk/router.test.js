const test=require('node:test'), assert=require('node:assert/strict');
const OpenBot=require('.');
test('prefix, exact commands, args, sender and single reply',()=>{
 const out=[], bot=new OpenBot({prefix:'!!'}).command('순위',ctx=>{
   ctx.reply(ctx.sender+' '+ctx.args);ctx.reply('duplicate');
 });
 const input={text:'!!순위 Tidal Wave',sender:'A',reply:m=>out.push(m)};
 assert.equal(bot.dispatch(input),false);
 bot.start();
 assert.equal(bot.accepts('!!순위표'),false);
 assert.equal(bot.accepts('!순위'),false);
 assert.equal(bot.dispatch(input),true);
 assert.deepEqual(out,['A Tidal Wave']);
 assert.equal(bot.stop().accepts(input.text),false);
});
test('custom events require explicit dispatch, command takes precedence',()=>{
 const out=[], bot=new OpenBot().on('join',c=>out.push(c.sender))
  .on('message',c=>out.push(c.type)).command('핑',()=>out.push('pong')).start();
 bot.dispatch({text:'A님이 들어왔습니다.'});
 bot.dispatch({text:'!핑'});
 bot.dispatch({type:'join',sender:'A'});
 assert.deepEqual(out,['message','pong','A']);
});
test('async, errors, duplicate commands',async()=>{
 const out=[], bot=new OpenBot({onError:e=>out.push(e.message)}).start();
 bot.command('async',async c=>c.reply(await Promise.resolve('ok')));
 bot.command('error',async()=>{throw Error('failed')});
 assert.throws(()=>bot.command('async',()=>{}));
 await bot.dispatch({text:'!async',reply:m=>out.push(m)});
 await bot.dispatch({text:'!error'});
 assert.deepEqual(out,['ok','failed']);
});
test('compiled Chajabot example is current',()=>{
 assert.equal(require('./build')(),require('node:fs').readFileSync(__dirname+'/openbot.chajabot.js','utf8'));
});
