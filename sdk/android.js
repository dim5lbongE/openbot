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
