// 채자봇 레거시 API · 삼성 듀얼 메신저 전용. 기본 공간에서 실행하세요.

function fetchLevels(page,source) {
    var url = source==="AREDL" ? "https://api.aredl.net/v2/api/aredl/levels" :
        "https://gmdkoreaforum.com/api/demonlist/levels?page=" + page + "&count=1000";
    var con = new java.net.URL(url).openConnection();
    var reader;
    try {
        con.setConnectTimeout(15000);
        con.setReadTimeout(25000);
        con.setInstanceFollowRedirects(false);
        var code = Number(con.getResponseCode());
        if (code===429) {
            var error=Error("HTTP 429"), header="";
            try { header=String(con.getHeaderField("Retry-After")); } catch (ignored) {}
            var after=/^\d+$/.test(header)?Date.now()+Number(header)*1000:Date.parse(header);
            error.retryAfter=Math.max(Date.now()+lifetime,after || 0);
            throw error;
        }
        if (code !== 200) throw Error("HTTP " + code);
        reader = new java.io.BufferedReader(new java.io.InputStreamReader(con.getInputStream(), "UTF-8"));
        var body = [], line;
        while ((line = reader.readLine()) != null) body.push(String(line));
        var result = JSON.parse(body.join("\n"));
        if (source==="AREDL" && Array.isArray(result)) return result;
        if (result.status !== "success" || !Array.isArray(result.data)) throw Error("API");
        return result.data;
    } finally {
        try { if (reader) reader.close(); } finally { con.disconnect(); }
    }
}

// Share downloads across rooms, never persist messages or chat identities.
var catalogs={}, retryAt={}, lifetime=30*60*1000;
function makeLock() {
    try { return new java.util.concurrent.locks.ReentrantLock(); }
    catch (ignored) { return null; }
}
var locks={"한포":makeLock(),AREDL:makeLock()};
function pref(key,value) {
    try {
        var db=Api.getContext().getSharedPreferences("openbot_rank_v9",0);
        if (value===undefined) return String(db.getString(key,""));
        db.edit().putString(key,value).apply();
    } catch (ignored) {
        if (value!==undefined) diag("기기 저장 불가 · 메모리만 사용");
    }
    return "";
}
function downloadList(source) {
    var aredl=source==="AREDL", levels=[], seen={}, page=1, rows;
    do {
        if (page>20) throw Error("Pagination");
        rows=fetchLevels(page++,source);
        var before=levels.length;
        for (var i=0;i<rows.length;i++) {
            var row=rows[i], title=clean(aredl?row.name:row.level_name);
            var rank=Number(aredl?row.position:row.level_rank);
            if (!title || !(rank>0 && rank%1===0)) throw Error("Invalid level");
            var id="id:"+((aredl?row.id:row.level_id) || "rank:"+rank);
            if (seen[id]) continue;
            seen[id]=true;
            levels.push({name:title,rank:rank,id:row.level_id,
                legacy:aredl && row.status==="Legacy",
                publisher:clean(row.publisher && row.publisher.nickname)});
        }
        if (!aredl && before===levels.length && rows.length===1000) throw Error("Repeated page");
    } while (!aredl && rows.length===1000);
    return {levels:levels,saved:Date.now()};
}
function buildIndex(source,data) {
    if (!data || !Array.isArray(data.levels) || !data.levels.length ||
        !(data.saved>0 && data.saved<=Date.now())) throw Error("Invalid catalog");
    var index={};
    function add(key,level) {
        if (!index[key]) index[key]=[];
        index[key].push(level);
    }
    for (var i=0;i<data.levels.length;i++) {
        var level=data.levels[i], full=level.name.toLowerCase();
        if (!full || !(level.rank>0)) throw Error("Invalid row");
        add("map:"+full,level);
        add("rank:"+level.rank,level);
        if (source==="AREDL") {
            var base=full.replace(/\s+\([^()]+\)$/,"");
            if (base!==full) add("map:"+base,level);
        }
    }
    return {index:index,saved:data.saved,until:data.saved+lifetime};
}
function getCatalog(source) {
    var lock=locks[source];
    if (lock) lock.lock();
    try {
        var catalog=catalogs[source];
        if (retryAt[source]===undefined) {
            retryAt[source]=Number(pref(source+"_retry")) || 0;
            var json=pref(source);
            if (json) {
                try { catalog=catalogs[source]=buildIndex(source,JSON.parse(json)); }
                catch (ignored) { diag("저장 목록 손상 · 다시 조회"); }
            }
        }
        if (catalog && Date.now()<catalog.until) return catalog;
        if (Date.now()<retryAt[source]) {
            if (catalog) return catalog;
            throw Error("Retry later");
        }
        try {
            var data=downloadList(source);
            var fresh=buildIndex(source,data);
            pref(source,JSON.stringify(data));
            retryAt[source]=0;
            pref(source+"_retry","0");
            return catalogs[source]=fresh;
        } catch (e) {
            retryAt[source]=Math.max(Date.now()+60000,Number(e.retryAfter)||0);
            pref(source+"_retry",String(retryAt[source]));
            if (!catalog) throw e;
            diag(source+" 갱신 실패 · 마지막 저장 목록 사용");
            return catalog;
        }
    } finally { if (lock) lock.unlock(); }
}
function levelRank(name,source,position) {
    var catalog=getCatalog(source || "한포");
    var key=position!=null?"rank:"+position:"map:"+name.toLowerCase();
    var result=(catalog.index[key] || []).slice().sort(function(a,b){return a.rank-b.rank;});
    if (Date.now()>=catalog.until) result.oldMinutes=Math.floor((Date.now()-catalog.saved)/60000);
    return result;
}

function formatLevels(name,matches,source,position) {
    if (!matches.length) return position!=null?"한포 "+position+"위에 해당하는 맵이 없어요.":name+" · 순위 미확인";
    var lines=[];
    for (var i=0;i<matches.length;i++) {
        var m=matches[i], line=m.name+" · #"+m.rank;
        if (m.legacy) line+=" · Legacy";
        if (matches.length>1 && source!=="AREDL") line+=" · "+(m.publisher || "포럼 ID "+m.id);
        lines.push(line);
    }
    return lines.join("\n");
}

function parseRank(text) {
    if (text==="!순위") return {help:true};
    var pos=/^!순위[ \t]*([0-9]+)$/.exec(text);
    if (pos) return {source:"한포",position:Number(pos[1]),name:""};
    var prefix=/^!순위[ \t]+(.+)$/.exec(text);
    if (prefix) return {source:"한포",name:prefix[1].trim()};
    var suffix=/^!(.+)(순위|한포|AREDL)$/i.exec(text);
    if (!suffix) return null;
    return {source:suffix[2].toUpperCase()==="AREDL"?"AREDL":"한포",name:suffix[1].trim()};
}

function diag(note) {
    try { Log.i("[openbot] " + note, false); } catch (ignored) {}
}
diag("한포 · AREDL v9 · 듀얼 전용 로드 완료");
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
// Samsung Dual Messenger profile 95 only. Do not treat arbitrary secondary
// profiles (including work and Secure Folder) as clones.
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
    var match=parseRank(body);
    if (!match) return;
    var key=JSON.stringify([room,body]);
    var channel=typeof sbn.getKey==="function" ? String(sbn.getKey()) : room;
    var stampKey=JSON.stringify([channel,body]);
    var stamp=Number(item ? item.getLong("time",0) : sbn.getPostTime());
    var now=Date.now();
    if (!stamp || stamp<loadedAt || stamp<=stamps[stampKey] || now-stamp>30000 || stamp>now+5000) return;
    var os=Packages.android;
    if (!dualUser(sbn)) return;
    var button=findButton(n,Number(os.os.Build.VERSION.SDK_INT),sbn);
    if (!button) return diag("명령 수신 · 사용 가능한 답장 버튼 없음");
    for (var k in stamps) if (now-stamps[k]>30000) delete stamps[k];
    stamps[stampKey]=stamp;
    if (!allowedOnce(key)) return;
    diag("듀얼 알림과 답장 계정 확인");
    var reply={reply:function(value) {
        if (Date.now()-now>45000) return false;
        var intent=new os.content.Intent(), result=new os.os.Bundle();
        result.putCharSequence(button.key,String(value));
        os.app.RemoteInput.addResultsToIntent(button.inputs,intent,result);
        if (!sameCreator(sbn,button.intent)) return false;
        button.intent.send(Api.getContext(),0,intent);
        return true;
    }};
    if (match.help) return rankReply(match,reply);
    try {
        new java.lang.Thread(new java.lang.Runnable({run:function(){
            rankReply(match,reply);
        }})).start();
    } catch (e) {
        delete recent[key];
        diag("알림 조회 스레드 시작 실패");
    }
}
function onNotificationPosted(sbn, sm) {
    if (!sbn || String(sbn.getPackageName())!=="com.kakao.talk") return;
    try {
        if (!dualUser(sbn)) {
            if (Date.now()-lastNotice>=15000) {
                lastNotice=Date.now();
                diag("기본 또는 미확인 프로필 제외");
            }
            return;
        }
        noticeCommand(sbn);
    } catch (e) { diag("듀얼 알림 확인 실패 · 전송 안 함"); }
}

function answer(replier, text) {
    try {
        var sent = replier.reply(text);
        diag(sent === false ? "답장 실패" : "답장 요청 완료");
    } catch (err) { diag("답장 오류"); }
}

function response(room,msg,sender,isGroupChat,replier,imageDB,packageName,isMultiChat) {
    if (!msg) return;
    var text=command(msg), match=parseRank(text);
    if (!match) return;
    // Ordinary replier sessions can be keyed by room name. Never use one
    // for live chats, even when the parser says isMultiChat=true.
    var pkg=String(packageName);
    if (pkg==="com.darktornado.chatbot" || pkg==="com.darktornado.chatbot.debug") {
        diag("디버그 명령 인식");
        rankReply(match,replier);
    }
}

function rankReply(match, replier) {
    if (match.help) return answer(replier,"예) !순위100 · !GRIEF순위 · !GRIEF한포 · !GRIEFAREDL");
    var name=match.name;
    if (match.position!=null) {
        if (!(match.position>0 && match.position<=999999)) return answer(replier,"순위를 확인해 주세요. 예) !순위100");
    } else if (!name || name.length>100 || /[\x00-\x1f]/.test(name) || /^\.+\/?$/.test(name)) {
        return answer(replier,"맵 이름을 확인해 주세요. 예) !순위 GRIEF");
    }
    var result;
    try {
        var matches = levelRank(name,match.source,match.position);
        diag(matches.length ? "조회 성공" : "순위 미확인");
        result = formatLevels(name,matches,match.source,match.position);
        if (matches.oldMinutes!=null) result+="\n("+matches.oldMinutes+"분 전 저장 순위)";
    } catch (err) {
        var error = String(err);
        diag(/timeout|timed out/i.test(error) ? "조회 시간 초과" : match.source+" 요청 오류");
        var wait=Math.ceil(((retryAt[match.source]||0)-Date.now())/60000);
        result = wait>0 ? match.source+" 저장 목록 없음 · "+wait+"분 후 다시 시도해 주세요." :
            match.source+" 연결 실패 · 잠시 후 다시 시도해 주세요.";
    }
    answer(replier,result);
}
