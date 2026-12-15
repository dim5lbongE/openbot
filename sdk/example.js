// 아래 목록만 수정하세요. 새 줄은 "핑" 위에 넣고 끝에 쉼표를 붙이세요.
var 답장 = {
    "안녕": "{닉네임}님 반가워요!",
    "따라해": "{내용}",
    "핑": "퐁!"
};

// 여기부터는 그대로 두세요. !도움말은 자동으로 만들어집니다.
var bot = new OpenBot();
bot.replies(답장);
if (!Object.prototype.hasOwnProperty.call(답장, "도움말")) {
    bot.command("도움말", function(ctx) {
        ctx.reply("!" + Object.keys(답장).join(" · !"));
    });
}
bot.start();
