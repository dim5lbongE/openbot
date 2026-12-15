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
test('reply templates preserve user input literally and handle missing values',()=>{
 const out=[], bot=new OpenBot().replies({'인사':'{닉네임}님 {내용}', '핑':'퐁!'}).start();
 for(const text of ['!인사 {닉네임} $&', '!인사', '!핑'])
    bot.dispatch({text,reply:x=>out.push(x)});
 assert.deepEqual(out,['친구님 {닉네임} $&','예) !인사 안녕하세요','퐁!']);
});
test('single-file example auto-generates help from edited table',()=>{
 const ctx={}, replies=[];
 require('node:vm').runInNewContext(require('./build')().replace('var 답장 = {','var 답장 = {"인사":"{닉네임}님!",'),ctx);
 for(const text of ['!인사','!도움말','!따라해 여러 단어'])
    ctx.response('방',text,'dim5l',true,{reply:x=>replies.push(x)},null,'com.darktornado.chatbot');
 assert.equal(replies[0],'dim5l님!');
 assert.match(replies[1],/!인사/);
 assert.equal(replies[2],'여러 단어');
});
