// 채자봇 레거시 API · 모든 카카오톡 방(개인톡 포함)에서 순위 명령에 응답합니다.

function fetchLevels(page) {
    var url = "https://gmdkoreaforum.com/api/demonlist/levels?page=" + page + "&count=1000";
    var con = new java.net.URL(url).openConnection();
    var reader;
    try {
        con.setConnectTimeout(15000);
        con.setReadTimeout(25000);
        con.setInstanceFollowRedirects(false);
        var code = Number(con.getResponseCode());
        if (code !== 200) throw Error("HTTP " + code);
        reader = new java.io.BufferedReader(new java.io.InputStreamReader(con.getInputStream(), "UTF-8"));
        var body = [], line;
        while ((line = reader.readLine()) != null) body.push(String(line));
        var result = JSON.parse(body.join("\n"));
        if (result.status !== "success" || !Array.isArray(result.data)) throw Error("API");
        return result.data;
    } finally {
        try { if (reader) reader.close(); } finally { con.disconnect(); }
    }
}

// The forum's single-level endpoint is case-sensitive and can omit namesakes.
var catalog = null;
function levelRank(name) {
    if (!catalog || Date.now() >= catalog.until) {
        var index = {}, seen = {}, page = 1, rows, added;
        do {
            rows = fetchLevels(page++);
            added = 0;
            for (var i=0; i<rows.length; i++) {
                var row=rows[i], title=clean(row.level_name), rank=Number(row.level_rank);
                if (!title || !(rank>0 && rank%1===0)) continue;
                var id = "id:"+(row.level_id || "rank:"+rank);
                if (seen[id]) continue;
                seen[id]=true;
                added++;
                var key="map:"+title.toLowerCase();
                if (!index[key]) index[key]=[];
                index[key].push({name:title,rank:rank,id:row.level_id,
                    publisher:clean(row.publisher && row.publisher.nickname)});
            }
            if (!added && rows.length===1000) throw Error("Repeated page");
        } while (rows.length===1000);
        catalog={index:index,until:Date.now()+60000};
    }
    return (catalog.index["map:"+name.toLowerCase()] || []).slice().sort(function(a,b){return a.rank-b.rank;});
}

function formatLevels(name, matches) {
    if (!matches.length) return name+" · 순위 미확인";
    var lines=[];
    for (var i=0;i<matches.length;i++) {
        var m=matches[i], line=m.name+" · #"+m.rank;
        if (matches.length>1) line+=" · "+(m.publisher || "포럼 ID "+m.id);
        lines.push(line);
    }
    return lines.join("\n");
}

function diag(note) {
    try { Log.i("[openbot] " + note, false); } catch (ignored) {}
}
diag("한국포럼 직결 v6 · 방 제한 없음 로드 완료");
var lastNotice = 0;

var loadedAt = Date.now();
var recent = {};
var stamps = {};
function clean(s) {
    return s == null ? "" : String(s).replace(/[\u200b\ufeff]/g,"").trim();
}
function command(s) {
    return clean(s).replace(/^！/,"!");
}
function allowedOnce(key) {
    var now = Date.now();
    for (var old in recent) if (now-recent[old] >= 4000) delete recent[old];
    if (recent[key]) return false;
    recent[key] = now;
    return true;
}
function findButton(n, sdk) {
    var actions = n.actions || [];
    for (var i=0;i<actions.length;i++) {
        var a=actions[i], intent=a.actionIntent;
        if (!intent || String(intent.getCreatorPackage()) !== "com.kakao.talk") continue;
        if (sdk>=31 && (intent.isImmutable() || a.isAuthenticationRequired())) continue;
        if (!(sdk>=28 && Number(a.getSemanticAction())===1) && !/답장|회신|reply/i.test(clean(a.title))) continue;
        var inputs=a.getRemoteInputs() || [];
        for (var j=0;j<inputs.length;j++) {
            if (inputs[j].getAllowFreeFormInput()) return {intent:intent,inputs:inputs,key:inputs[j].getResultKey()};
        }
    }
    return null;
}
function noticeCommand(sbn) {
    var n=sbn.getNotification(), b=n && n.extras;
    if (!b || (n.flags & 514)!==0) return;
    var conversation=clean(b.getCharSequence("android.conversationTitle"));
    var sub=clean(b.getCharSequence("android.subText"));
    var title=clean(b.getCharSequence("android.title"));
    var group=b.getBoolean("android.isGroupConversation",false);
    var room=conversation || sub || title;
    var items=b.getParcelableArray("android.messages");
    var item=items && items.length ? items[items.length-1] : null;
    var body=command(item ? item.getCharSequence("text") : b.getCharSequence("android.text"));
    if (!item && title===room && (group || conversation || sub)) body=body.replace(/^[^:\n]{1,60}:\s+(?=[!！])/,"");
    body=command(body);
    var match=/^!순위[ \t]+(.+)$/.exec(body) || /^!(.+)순위$/.exec(body);
    if (!match && body!=="!순위") return;
    var key=JSON.stringify([room,body]);
    var channel=typeof sbn.getKey==="function" ? String(sbn.getKey()) : room;
    var stampKey=JSON.stringify([channel,body]);
    var stamp=Number(item ? item.getLong("time",0) : sbn.getPostTime());
    var now=Date.now();
    if (!stamp || stamp<loadedAt || stamp<=stamps[stampKey] || now-stamp>30000 || stamp>now+5000) return;
    var os=Packages.android;
    if (!os.os.Process.myUserHandle().equals(sbn.getUser())) return;
    var button=findButton(n,Number(os.os.Build.VERSION.SDK_INT));
    if (!button) return diag("명령 수신 · 사용 가능한 답장 버튼 없음");
    for (var k in stamps) if (now-stamps[k]>30000) delete stamps[k];
    stamps[stampKey]=stamp;
    if (!allowedOnce(key)) return;
    diag("알림에서 순위 명령 인식");
    var reply={reply:function(value) {
        if (Date.now()-now>45000) return false;
        var intent=new os.content.Intent(), result=new os.os.Bundle();
        result.putCharSequence(button.key,String(value));
        os.app.RemoteInput.addResultsToIntent(button.inputs,intent,result);
        button.intent.send(Api.getContext(),0,intent);
        return true;
    }};
    if (!match) return rankReply(body,match,reply);
    try {
        new java.lang.Thread(new java.lang.Runnable({run:function(){
            rankReply(body,match,reply);
        }})).start();
    } catch (e) {
        delete recent[key];
        diag("알림 조회 스레드 시작 실패");
    }
}
function onNotificationPosted(sbn, sm) {
    if (!sbn || String(sbn.getPackageName())!=="com.kakao.talk") return;
    if (Date.now()-lastNotice >= 15000) {
        lastNotice=Date.now();
        diag("카톡 알림 수신");
    }
    try { noticeCommand(sbn); } catch (e) { diag("알림 형식 또는 권한 확인 필요"); }
}

function answer(replier, text) {
    try {
        var sent = replier.reply("[openbot] " + text);
        diag(sent === false ? "답장 실패" : "답장 요청 완료");
    } catch (err) { diag("답장 오류"); }
}

function response(room,msg,sender,isGroupChat,replier,imageDB,packageName,isMultiChat) {
    if (!msg) return;
    var text = String(msg).replace(/[\u200b\ufeff]/g,"").trim().replace(/^！/,"!");
    var match = /^!순위[ \t]+(.+)$/.exec(text) || /^!(.+)순위$/.exec(text);
    if (!match && text !== "!순위") return;
    var pkg = String(packageName);
    var debug = pkg === "com.darktornado.chatbot" || pkg === "com.darktornado.chatbot.debug" ||
        (packageName == null || pkg === "" || pkg === "debug");
    if (!debug) {
        if (pkg !== "com.kakao.talk") return diag("다른 앱 제외");
        if (String(isMultiChat) === "true") return diag("듀얼 메신저 제외");
        if (!allowedOnce(JSON.stringify([clean(room),text]))) return;
    }
    diag(debug ? "디버그 명령 인식" : "순위 명령 인식");
    rankReply(text, match, replier);
}

function rankReply(text, match, replier) {
    if (text === "!순위") return answer(replier,"예) !순위 GRIEF");
    var name = match[1].trim();
    if (!name || name.length > 100 || !/^[a-zA-Z0-9가-힣 ._!?&()'+-]+$/.test(name) || /^\.+$/.test(name)) {
        answer(replier,"맵 이름을 확인해 주세요. 예) !순위 GRIEF");
        return;
    }
    var result;
    try {
        var matches = levelRank(name);
        diag(matches.length ? "조회 성공" : "순위 미확인");
        result = formatLevels(name,matches);
    } catch (err) {
        var error = String(err);
        diag(/timeout|timed out/i.test(error) ? "조회 시간 초과" : "한국포럼 요청 오류");
        result = "한국포럼 연결 실패 · 잠시 후 다시 시도해 주세요.";
    }
    answer(replier,result);
}
