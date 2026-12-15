// 여기에서 명령어를 추가하세요. 채자봇 레거시에서는 function 문법을 사용합니다.
var bot = new OpenBot({prefix:"!"});

bot.command("핑", function(ctx) {
    ctx.reply("퐁!");
});

bot.command("안녕", function(ctx) {
    ctx.reply((ctx.sender || "친구") + "님 반가워요!");
});

bot.command("도움말", function(ctx) {
    ctx.reply("!핑 · !안녕 · !도움말");
});

bot.start();
