// 채팅 자동응답 봇 · JavaScript 레거시 API · 첫 줄 설정 후 컴파일
var ROOM = ""; // 여기에 알림에 나오는 고유한 단체방 이름 입력
var NOTICE = "오픈프로필로 참여해 주세요.";
var RULES = "도배·금지어 경고 5회부터 봇 이용이 제한됩니다.";
var WORDS = ["금지어"]; // 시험용 단어를 실제 목록으로 교체
var GREET = true;
var historyByUser = {};
var guard = new java.util.concurrent.locks.ReentrantLock();

function levelRank(name) {
    var url = "https://openbot-69jt.onrender.com/api/level?name=" + encodeURIComponent(name);
    var con = new java.net.URL(url).openConnection();
    var reader;
    try {
        con.setConnectTimeout(5000);
        con.setReadTimeout(8000);
        con.setInstanceFollowRedirects(false);
        if (con.getResponseCode() !== 200) throw Error("HTTP");
        reader = new java.io.BufferedReader(new java.io.InputStreamReader(con.getInputStream(), "UTF-8"));
        var rank = JSON.parse(String(reader.readLine())).rank;
        return typeof rank === "number" && rank > 0 && rank % 1 === 0 ? rank : null;
    } finally {
        if (reader) reader.close();
        con.disconnect();
    }
}

function processChat(db, user, text, now) {
    var key = "u:" + user;
    var member = JSON.parse(String(db.getString(key, "null")));
    var first = !member;
    if (first) member = {warnings:0};
    if (member.warnings >= 5) return "";
    var times = (historyByUser[key] || []).filter(function(t){return now-t < 5000;});
    times.push(now);
    var spam = times.length >= 5;
    historyByUser[key] = spam ? [] : times;
    var bad = WORDS.some(function(w){return w.trim() && text.toLowerCase().indexOf(w.trim().toLowerCase()) >= 0;});
    var out = [];
    var dirty = first;
    if (spam || bad) {
        dirty = true;
        member.warnings++;
        out.push(user+" 님 · "+(bad?"금지어":"도배")+" 경고 "+member.warnings+"/5"+
            (member.warnings >= 5 ? " · 봇 이용 차단" : ""));
    } else if (text === "!핑") out.push("퐁");
    else if (text === "!공지") out.push(NOTICE);
    else if (text === "!규칙") out.push(RULES);
    else if (text === "!내정보") out.push(user+" · 경고 "+member.warnings+"/5 · 하디 "+(member.level || "미등록"));
    else if (text === "!도움말") out.push("!핑 · !공지 · !규칙 · !내정보 · !GRIEF순위 · !순위 Tidal Wave · !하디 GRIEF · !하디삭제 · !리더보드");
    else if (text === "!하디삭제") {
        delete member.level;
        delete member.rank;
        dirty = true;
        out.push("하디 등록 해제");
    } else if (text === "!리더보드") {
        var rows = [], it = db.getAll().entrySet().iterator();
        while (it.hasNext()) {
            var entry = it.next(), m = JSON.parse(String(entry.getValue()));
            if (m.level && m.warnings < 5) rows.push({name:String(entry.getKey()).slice(2),level:m.level,rank:m.rank});
        }
        rows.sort(function(a,b){return a.rank-b.rank;});
        out.push("하디 TOP 10 · 등록 당시 순위"+(rows.length?"":" · 등록 없음"));
        rows.slice(0,10).forEach(function(r,i){out.push((i+1)+". "+r.name+" · "+r.level+" #"+r.rank);});
    } else if (text.charAt(0) === "!") {
        var save = text.indexOf("!하디 ") === 0;
        var name = save || text.indexOf("!순위 ") === 0 ? text.slice(4).trim() :
            /순위$/.test(text) ? text.slice(1,-2).trim() : "";
        if (name && name.length <= 100 && /^[a-zA-Z0-9가-힣 ._!?&()'+-]+$/.test(name) && !/^\.+$/.test(name)) {
            try {
                var rank = levelRank(name);
                if (save && rank) {
                    member.level = name;
                    member.rank = rank;
                    dirty = true;
                }
                out.push((save && rank?"하디 등록 · ":"")+name+" · "+(rank?"#"+rank:"순위 미확인"));
            } catch (err) {out.push("순위 서버 연결 실패 · 잠시 후 다시 시도해 주세요.");}
        } else if (/^!(순위|하디)( |$)|순위$/.test(text)) out.push("예) !순위 GRIEF · !하디 GRIEF");
    } else if (first && GREET) out.push(user+" 님, 환영합니다!\n"+NOTICE+"\n"+RULES);
    if (dirty) db.edit().putString(key,JSON.stringify(member)).apply();
    return out.join("\n");
}

function response(room,msg,sender,isGroupChat,replier,imageDB,packageName,isMultiChat) {
    if (!ROOM.trim() || String(room) !== ROOM || String(packageName) !== "com.kakao.talk" ||
        !isGroupChat || isMultiChat || !sender || !msg) return;
    var text = String(msg).trim(), user = String(sender).trim();
    if (!text || !user || text.indexOf("[openbot]") === 0) return;
    guard.lock();
    try {
        var db = Api.getContext().getSharedPreferences("openbot_"+encodeURIComponent(ROOM),0);
        var answer = processChat(db,user,text,Date.now());
        if (answer) replier.reply("[openbot] "+answer);
    } finally {guard.unlock();}
}
