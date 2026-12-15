var OWNER_NICK = "dim5l"; // 따옴표 안에 방장 닉네임 입력 (공백과 대소문자 포함)
var OWNER_ROOM = ""; // 선택 사항. 동명이인 방지용 카톡 알림 방 제목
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
diag("한포 · AREDL · 리더보드 v14 · 듀얼 전용 로드 완료");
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
// Only retain recent group sender identities in memory. Notification text
// does not prove which Kakao account the mention points to.
var observed=[], observedLock=makeLock();
function observeSenders(items,scope,match) {
    var now=Date.now(), cutoff=now-30*60000;
    if (observedLock) observedLock.lock();
    try {
        observed=observed.filter(function(x){return x.time>=cutoff;});
        for (var i=0;i<items.length;i++) {
            try {
                var it=items[i], time=Number(it.getLong("time",0));
                if (!(time>=cutoff && time<=now+5000)) continue;
                var nick=clean(it.getParcelable("sender_person").getName()), id=senderKey(it);
                if (!nick) continue;
                var found=false;
                for (var j=0;j<observed.length;j++) {
                    var x=observed[j];
                    if (x.room===scope && x.id===id && x.nick===nick) {
                        x.time=Math.max(x.time,time);
                        found=true;
                        break;
                    }
                }
                if (!found) observed.push({room:scope,nick:nick,id:id,time:time});
            } catch (ignored) {}
        }
        if (match && match.args && match.args.charAt(0)==="@") {
            var name=clean(match.args.slice(1));
            var hits=observed.filter(function(x){return x.room===scope && x.nick===name;});
            if (hits.length===1 && hits[0].id && !observed.some(function(other){
                return other.room===scope && other.id===hits[0].id && other.nick!==name && other.time>hits[0].time;
            })) match.target=hits[0].id;
            else if (hits.length>1) match.ambiguous=true;
        }
    } finally { if (observedLock) observedLock.unlock(); }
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
    var match=parseBoard(body,false) || parseRank(body);
    var shortcut="";
    try { shortcut=clean(n.getShortcutId()); } catch (ignored) {}
    var scope=shortcut?"id:"+shortcut:conversation?"title:"+conversation:"";
    if (items && scope && (group || conversation) && (!OWNER_ROOM || conversation===OWNER_ROOM.trim()))
        observeSenders(items,scope,match);
    if (match && match.board) {
        match.id=senderKey(item);
        match.title=conversation;
        try { match.nick=clean(item.getParcelable("sender_person").getName()); } catch (ignored) {}
        match.room=scope;
    }
    if (!match) return;
    var key=JSON.stringify([room,body,match.id]);
    var channel=typeof sbn.getKey==="function" ? String(sbn.getKey()) : room;
    var stampKey=JSON.stringify([channel,body,match.id]);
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
    var text=command(msg), match=parseBoard(text,true) || parseRank(text);
    if (!match) return;
    // Ordinary replier sessions can be keyed by room name. Never use one
    // for live chats, even when the parser says isMultiChat=true.
    var pkg=String(packageName);
    if (pkg==="com.darktornado.chatbot" || pkg==="com.darktornado.chatbot.debug") {
        diag("디버그 명령 인식");
        rankReply(match,replier);
    }
}

// One shared leaderboard per installation. The configured nickname binds one owner, who delegates editing.
var boardLock=makeLock(), pendingAdmins={};
function parseBoard(text,local) {
    var m=/^!리더보드(추가|삭제)?(?:[ \t]+(.*))?$/.exec(text);
    if (m) return {board:m[1]||"조회",args:m[2]||"",local:local};
    if (local && text==="!방장초기화") return {board:"방장초기화",local:true};
    if (!local && (m=/^!(방장추가|방장삭제|방장목록|관리자신청|관리자추가|관리자등록|관리자목록|관리자삭제)(?: +(.+))?$/.exec(text)))
        return {board:m[1],args:m[2]||""};
}
function senderKey(item) {
    try {
        var person=item && item.getParcelable("sender_person");
        var id=person && clean(person.getKey());
        if (id && id!==clean(person.getName()) && !/^(0|-1|null|undefined)$/.test(id)) return id;
    } catch (ignored) {}
    return "";
}
function boardText(rows) {
    var lines=["🏆 리더보드 TOP 15 · 등록 당시 한포"];
    if (!rows.length) lines.push("등록된 기록이 없어요.");
    for (var i=0;i<rows.length;i++) {
        var r=rows[i];
        lines.push((i+1)+"위 "+r.nick+" · "+r.name+" (#"+r.rank+")");
    }
    return lines.join("\n");
}
function boardSave(db,key,value) {
    if (!db.edit().putString(key,JSON.stringify(value)).commit()) throw Error("storage");
}
function isBoardOwner(roles,id) {
    return !!id && (roles.owner===id || roles.coOwners.some(function(a){return a.id===id;}));
}
function manageOwners(db,roles,m) {
    if (m.id!==roles.owner) return "대표 방장만 공동 방장을 관리할 수 있어요.";
    var list=roles.coOwners, args=m.args;
    if (m.board==="방장목록") {
        return "대표 방장 · "+roles.nick+"\n공동 방장 · "+list.length+"명"+
            list.map(function(a){return "\n"+a.number+". "+a.nick;}).join("");
    }
    var add=m.board==="방장추가", byNumber=!add && /^[1-9]\d*$/.test(args);
    if (!byNumber) {
        if (args.charAt(0)!=="@") return add?"예) !방장추가 @닉네임":"예) !방장삭제 @닉네임 또는 !방장삭제 1";
        if (m.ambiguous) return "동명이인이 있어요. 닉네임을 구분해 주세요.";
        if (!m.target) return "대상을 확인할 수 없어요. 이 방에서 한마디 보낸 뒤 다시 멘션해 주세요.";
        if (m.target===roles.owner) return "대표 방장 권한은 변경할 수 없어요.";
    }
    var pos=-1;
    for (var i=0;i<list.length;i++) {
        if (byNumber?list[i].number===Number(args):list[i].id===m.target) pos=i;
    }
    if (add) {
        if (pos>=0) return "이미 공동 방장이에요.";
        var nick=clean(args.slice(1));
        if (!nick || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(nick)) return "닉네임을 확인해 주세요.";
        roles.nextOwner=(roles.nextOwner||0)+1;
        list.push({id:m.target,nick:nick,number:roles.nextOwner});
        roles.admins=roles.admins.filter(function(a){return a.id!==m.target;});
        boardSave(db,"roles11",roles);
        for (var k in pendingAdmins) if (pendingAdmins[k].id===m.target) delete pendingAdmins[k];
        return "공동 방장 추가 완료 · "+nick;
    }
    if (pos<0) return "공동 방장이 아니에요. !방장목록 에서 확인하세요.";
    var removed=list.splice(pos,1)[0];
    boardSave(db,"roles11",roles);
    return "공동 방장 삭제 완료 · "+removed.nick;
}
function boardAction(m) {
    var db=Api.getContext().getSharedPreferences("openbot_board_v1",0);
    var op=m.board, args=m.args, now=Date.now();
    var rows=JSON.parse(String(db.getString("rows","[]")));
    if (!Array.isArray(rows)) throw Error("rows");
    if (op==="조회") return boardText(rows);
    var roles=JSON.parse(String(db.getString("roles11",'{"admins":[]}')));
    if (!roles || !Array.isArray(roles.admins)) throw Error("roles");
    for (var p in pendingAdmins) if (pendingAdmins[p].until<=now) delete pendingAdmins[p];
    if (m.local && op==="방장초기화") {
        boardSave(db,"roles11",{admins:[]});
        pendingAdmins={};
        return "방장과 관리자 권한을 초기화했어요. 기록은 유지돼요.";
    }
    if (!m.local) {
        var nickSetting=String(OWNER_NICK).trim(), roomSetting=String(OWNER_ROOM).trim();
        if (!nickSetting) return "봇 코드 첫 줄에 OWNER_NICK을 입력하세요.";
        if (!m.id || !m.room) return "방 또는 보낸 사람을 식별할 수 없어요. 봇 폰의 디버깅룸에서 기록을 관리하세요.";
        if (roomSetting && roomSetting!==m.title) return "지정된 방에서만 관리할 수 있어요.";
        if (roles.owner && (roles.nick!==nickSetting || roles.title!==roomSetting)) {
            roles={admins:[]};
            boardSave(db,"roles11",roles);
        }
        // Bind once on an owner command. Never grant access on nickname alone afterwards.
        if (!roles.owner && m.nick===nickSetting && op!=="관리자신청") {
            roles={owner:m.id,room:m.room,nick:nickSetting,title:roomSetting,admins:[]};
            boardSave(db,"roles11",roles);
        }
        if (roles.owner && roles.room!==m.room) return "등록된 방에서만 관리할 수 있어요.";
        if (!roles.coOwners) {
            roles.coOwners=[];
            if (roles.coOwner) {
                roles.nextOwner=1;
                roles.coOwners.push({id:roles.coOwner,nick:"기존 공동 방장",number:1});
                delete roles.coOwner;
                delete roles.coHash;
                boardSave(db,"roles11",roles);
            }
        }
        if (op.indexOf("방장")===0) return manageOwners(db,roles,m);
        var owner=isBoardOwner(roles,m.id);
        var idx=roles.admins.map(function(a){return a.id;}).indexOf(m.id);
        if (op==="관리자신청") {
            if (owner || idx>=0) return "이미 관리 권한이 있어요.";
            var code=String(java.util.UUID.randomUUID()).slice(0,8);
            if (pendingAdmins[code] || roles.admins.some(function(a){return a.code===code;})) return "다시 신청하세요.";
            for (var k in pendingAdmins) if (pendingAdmins[k].id===m.id && pendingAdmins[k].room===m.room) delete pendingAdmins[k];
            pendingAdmins[code]={id:m.id,room:m.room,role:op,until:now+300000};
            return "방장이 이 방에서 5분 안에 !관리자추가 "+code;
        }
        if (op.indexOf("관리자")===0) {
            if (!owner) return "등록된 방장만 관리자를 변경할 수 있어요.";
            if (op==="관리자목록") return "관리자 번호 · "+(roles.admins.map(function(a){return a.code;}).join(", ") || "없음");
            if (args.charAt(0)==="@") {
                if (m.ambiguous) return "동명이인이 있어요. 신청번호로 추가하거나 관리자 번호로 삭제하세요.";
                if (!m.target) return "대상을 확인할 수 없어요. 이 방에서 한마디 보낸 뒤 다시 멘션해 주세요.";
                if (isBoardOwner(roles,m.target)) return "방장은 이미 관리 권한이 있어요.";
                var existing=roles.admins.filter(function(a){return a.id===m.target;});
                if (op==="관리자삭제") {
                    if (!existing.length) return "등록된 관리자가 아니에요.";
                    args=existing[0].code;
                } else {
                    if (existing.length) return "이미 등록된 관리자예요.";
                    var number=String(java.util.UUID.randomUUID()).slice(0,8);
                    if (pendingAdmins[number] || roles.admins.some(function(a){return a.code===number;})) return "다시 시도하세요.";
                    roles.admins.push({id:m.target,code:number});
                    boardSave(db,"roles11",roles);
                    for (var key in pendingAdmins) if (pendingAdmins[key].id===m.target) delete pendingAdmins[key];
                    return "관리자 추가 완료 · "+args+" ("+number+")";
                }
            }
            if (op==="관리자삭제") {
                var left=roles.admins.filter(function(a){return a.code!==args;});
                if (left.length===roles.admins.length) return "!관리자목록 에서 번호를 확인하세요.";
                roles.admins=left;
                boardSave(db,"roles11",roles);
                return "관리자 삭제 완료";
            }
            var entry=/^[0-9a-f]{8}$/.test(args) && pendingAdmins[args];
            if (!entry || entry.role!=="관리자신청" || entry.room!==m.room) return "관리자 신청번호를 확인하세요. 유효 시간은 5분이에요.";
            if (isBoardOwner(roles,entry.id)) return "방장은 이미 관리 권한이 있어요.";
            if (roles.admins.some(function(a){return a.id===entry.id;})) return "이미 등록된 관리자예요.";
            roles.admins.push({id:entry.id,code:args});
            boardSave(db,"roles11",roles);
            delete pendingAdmins[args];
            return "관리자 추가 완료 · "+args;
        }
        if (!owner && idx<0) return "등록된 방장과 관리자만 변경할 수 있어요.";
    }
    var parts=/^(?:"([^"]+)"|([^"\s]+))(?:[ \t]+(.+))?$/.exec(args);
    var nick=parts && clean(parts[1]||parts[2]), name=parts && clean(parts[3]);
    if (!nick || nick.length>30 || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(args) ||
        (op==="삭제"?name:!name || name.length>120))
        return op==="삭제"?"예) !리더보드삭제 닉네임":'예) !리더보드추가 "닉 네임" Tidal Wave';
    var pos=-1;
    for (var i=0;i<rows.length;i++) if (rows[i].nick.toLowerCase()===nick.toLowerCase()) pos=i;
    if (op==="삭제") {
        if (pos<0) return "등록되지 않은 닉네임이에요.";
        rows.splice(pos,1);
        boardSave(db,"rows",rows);
        return nick+" 기록 삭제 완료";
    }
    var choice=/^(.+?)\s+#(\d+)$/.exec(name), matches;
    try { matches=levelRank(choice?choice[1]:name,"한포"); }
    catch (err) { return "한포 조회 실패 · 기록을 변경하지 않았어요."; }
    if (matches.oldMinutes!=null) return "한포 갱신 실패 · 최신 목록으로 다시 시도하세요.";
    if (choice) matches=matches.filter(function(x){return x.rank===Number(choice[2]);});
    if (!matches.length) return "한포에서 맵과 순위를 확인할 수 없어요.";
    if (matches.length>1) return formatLevels(name,matches,"한포")+"\n맵 이름 뒤에 순위를 붙이세요. 예) "+name+" #"+matches[0].rank;
    var level=matches[0], row={nick:nick,name:level.name,rank:level.rank};
    if (pos>=0) rows.splice(pos,1);
    var at=0;
    while (at<rows.length && rows[at].rank<=row.rank) at++;
    rows.splice(at,0,row);
    if (at>=15) return "15위 밖이라 등록하지 않았어요.";
    var removed=rows.length>15?rows.pop():null;
    boardSave(db,"rows",rows);
    return (pos>=0?"수정":"등록")+" 완료 · "+(at+1)+"위 "+nick+" · "+row.name+" (#"+row.rank+")"+
        (removed?"\n15위 밖으로 제외 · "+removed.nick:"");
}
function boardReply(m,replier) {
    var result;
    if (boardLock) boardLock.lock();
    try { result=boardAction(m); }
    catch (e) { result="리더보드 처리 실패 · 앱 저장소와 권한을 확인하세요."; }
    finally { if (boardLock) boardLock.unlock(); }
    answer(replier,result);
}

function rankReply(match, replier) {
    if (match.board) return boardReply(match,replier);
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
