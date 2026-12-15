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

// ES5 for Chajabot. No Android globals needed in Node.
function OpenBot(options) {
    if (!(this instanceof OpenBot)) return new OpenBot(options);
    var prefix=options && options.prefix!=null ? options.prefix : "!";
    if (typeof prefix!=="string" || !prefix || /\s/.test(prefix)) throw Error("Invalid prefix");
    var commands={}, events={}, active=false, bot=this;
    function register(table,name,fn) {
        if (typeof name!=="string" || !name || /\s/.test(name) || typeof fn!=="function")
            throw Error("Invalid handler");
        var key="$"+name;
        if (table[key]) throw Error("Duplicate handler: "+name);
        table[key]=fn;
        return bot;
    }
    bot.command=function(name,fn){return register(commands,name,fn);};
    bot.replies=function(answers) {
        Object.keys(answers).forEach(function(name) {
            var template=answers[name];
            if (typeof template!=="string" || !template.trim()) throw Error("Invalid reply: "+name);
            bot.command(name,function(ctx) {
                if (!ctx.args && template.indexOf("{내용}")!==-1)
                    return ctx.reply("예) "+prefix+name+" 안녕하세요");
                ctx.reply(template.replace(/\{(닉네임|내용)\}/g,function(_,key) {
                    return key==="닉네임" ? (ctx.sender || "친구") : ctx.args;
                }));
            });
        });
        return bot;
    };
    bot.on=function(event,fn){return register(events,event,fn);};
    bot.start=function(){active=true;return bot;};
    bot.stop=function(){active=false;return bot;};
    function parse(text) {
        if (text.indexOf(prefix)!==0) return null;
        var parts=/^(\S+)(?:\s+([\s\S]*))?$/.exec(text.slice(prefix.length));
        if (!parts || !commands["$"+parts[1]]) return null;
        return {name:parts[1],args:parts[2]||""};
    }
    bot.accepts=function(text){
        return active && !!(events.$message || parse(String(text).trim()));
    };
    bot.dispatch=function(input) {
        if (!active || !input) return false;
        var type=input.type || "message", text=String(input.text || "").trim();
        var parsed=type==="message" ? parse(text) : null;
        var handler=parsed ? commands["$"+parsed.name] : events["$"+type];
        if (!handler) return false;
        var replied=false;
        var ctx={
            type:type, text:text, room:input.room || "", sender:input.sender || "",
            isGroup:!!input.isGroup, debug:!!input.debug,
            command:parsed?parsed.name:"", args:parsed?parsed.args:"",
            reply:function(value) {
                if (replied || !active || value==null || !String(value).trim() ||
                    typeof input.reply!=="function") return false;
                replied=true;
                return input.reply(String(value))!==false;
            }
        };
        function fail(error) {
            if (options && typeof options.onError==="function") {
                options.onError(error,ctx);
                return false;
            }
            throw error;
        }
        try {
            var result=handler(ctx);
            if (result && typeof result.then==="function") return result.then(function(){return true;},fail);
            return true;
        } catch (error) { return fail(error); }
    };
}
if (typeof module!=="undefined" && module.exports) {
    module.exports=OpenBot;
    module.exports.OpenBot=OpenBot;
}

function dualUser(sbn) {
    var os=Packages.android.os;
    if (String(os.Build.MANUFACTURER).toLowerCase()!=="samsung") return false;
    var owner=os.UserHandle.getUserHandleForUid(0);
    var dual=os.UserHandle.getUserHandleForUid(9500000);
    return owner.equals(os.Process.myUserHandle()) && !owner.equals(dual) &&
        dual.equals(sbn.getUser()) && String(sbn.getPackageName())==="com.kakao.talk";
}
function sameCreator(sbn,intent) {
    return dualUser(sbn) && String(intent.getCreatorPackage())==="com.kakao.talk" &&
        sbn.getUser().equals(intent.getCreatorUserHandle());
}
function findButton(n, sdk, sbn) {
    var actions = n.actions || [];
    for (var i=0;i<actions.length;i++) {
        var a=actions[i], intent=a.actionIntent;
        if (!intent || !sameCreator(sbn,intent)) continue;
        if (sdk>=31 && (intent.isImmutable() || a.isAuthenticationRequired())) continue;
        if (!(sdk>=28 && Number(a.getSemanticAction())===1) && !/답장|회신|reply/i.test(clean(a.title))) continue;
        var inputs=a.getRemoteInputs() || [];
        for (var j=0;j<inputs.length;j++) {
            if (inputs[j].getAllowFreeFormInput()) return {intent:intent,inputs:inputs,key:inputs[j].getResultKey()};
        }
    }
    return null;
}
// Dual profile notifications only. Debug uses the app's isolated replier.
var loadedAt=Date.now(), stamps={};
function clean(value) {
    return value==null?"":String(value).replace(/[\u200b\ufeff]/g,"").trim();
}
function normalized(value) { return clean(value).replace(/^！/,"!"); }
function onNotificationPosted(sbn,sm) {
    try {
        if (!sbn || !dualUser(sbn)) return;
        var n=sbn.getNotification(), b=n && n.extras;
        if (!b || (n.flags & 514)!==0) return;
        var items=b.getParcelableArray("android.messages");
        var item=items && items.length ? items[items.length-1] : null;
        var text=normalized(item?item.getCharSequence("text"):b.getCharSequence("android.text"));
        if (!text || !bot.accepts(text)) return;
        var now=Date.now(), stamp=Number(item?item.getLong("time",0):sbn.getPostTime());
        if (!stamp || stamp<loadedAt || now-stamp>30000 || stamp>now+5000) return;
        var os=Packages.android, button=findButton(n,Number(os.os.Build.VERSION.SDK_INT),sbn);
        if (!button) return;
        var room=clean(b.getCharSequence("android.conversationTitle")) ||
            clean(b.getCharSequence("android.subText")) || clean(b.getCharSequence("android.title"));
        var sender="";
        try { sender=clean(item.getParcelable("sender_person").getName()); } catch (ignored) {}
        var key="$"+(typeof sbn.getKey==="function"?String(sbn.getKey()):room);
        for (var k in stamps) if (now-stamps[k]>30000) delete stamps[k];
        if (stamp<=stamps[key]) return;
        stamps[key]=stamp;
        var input={text:text,room:room,sender:sender,isGroup:!!b.getBoolean("android.isGroupConversation",false),
            reply:function(value) {
                if (Date.now()-now>45000) return false;
                var intent=new os.content.Intent(), result=new os.os.Bundle();
                result.putCharSequence(button.key,value);
                os.app.RemoteInput.addResultsToIntent(button.inputs,intent,result);
                if (!sameCreator(sbn,button.intent)) return false;
                button.intent.send(Api.getContext(),0,intent);
                return true;
            }};
        new java.lang.Thread(new java.lang.Runnable({run:function(){
            try { bot.dispatch(input); } catch (error) { Log.i("OpenBot 명령 처리 실패",false); }
        }})).start();
    } catch (error) { Log.i("OpenBot 알림 처리 실패",false); }
}
function response(room,msg,sender,isGroupChat,replier,imageDB,packageName) {
    if (!/^com\.darktornado\.chatbot(?:\.debug)?$/.test(String(packageName))) return;
    bot.dispatch({text:normalized(msg),room:clean(room),sender:clean(sender),isGroup:isGroupChat,
        debug:true,reply:function(value){return replier.reply(value);}});
}
