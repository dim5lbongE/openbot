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
