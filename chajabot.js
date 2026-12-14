// 채팅 자동응답 봇 · JavaScript 레거시 API · ROOM 설정 후 컴파일
var ROOM = ""; // 여기에 알림에 나오는 고유한 단체방 이름 입력

function levelRank(name) {
    var url = "https://gmdkoreaforum.com/api/demonlist/levels/" + encodeURIComponent(name) + "?find_by=name";
    var con = new java.net.URL(url).openConnection();
    var reader;
    try {
        con.setConnectTimeout(15000);
        con.setReadTimeout(25000);
        con.setInstanceFollowRedirects(false);
        var code = Number(con.getResponseCode());
        if (code === 404) return null;
        if (code !== 200) throw Error("HTTP " + code);
        reader = new java.io.BufferedReader(new java.io.InputStreamReader(con.getInputStream(), "UTF-8"));
        var body = [], line;
        while ((line = reader.readLine()) != null) body.push(String(line));
        var result = JSON.parse(body.join("\n"));
        if (result.status !== "success" || !result.data) throw Error("API");
        if (result.data.level_name !== name) return null;
        var rank = Number(result.data.level_rank);
        return typeof rank === "number" && rank > 0 && rank % 1 === 0 ? rank : null;
    } finally {
        try { if (reader) reader.close(); } finally { con.disconnect(); }
    }
}

function diag(note) {
    try { Log.i("[openbot] " + note, false); } catch (ignored) {}
}
diag("한국포럼 직결 v3 로드 완료");
var lastNotice = 0;

function onNotificationPosted(sbn, sm) {
    if (sbn && String(sbn.getPackageName()) === "com.kakao.talk" && Date.now()-lastNotice >= 15000) {
        lastNotice = Date.now();
        diag("카톡 알림 수신");
    }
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
        (!ROOM.trim() && (packageName == null || pkg === "" || pkg === "debug"));
    if (!debug) {
        if (pkg !== "com.kakao.talk") return diag("패키지 미확인 · 로거 자체 검사 이용");
        if (String(isMultiChat) === "true") return diag("듀얼 메신저 제외");
        if (String(isGroupChat) !== "true") return diag("단체방 인식 실패");
        if (!ROOM.trim()) return diag("ROOM 미설정");
        if (String(room) !== ROOM) return diag("방 이름 불일치");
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
        var rank = levelRank(name);
        diag(rank ? "조회 성공" : "순위 미확인");
        result = name+" · "+(rank ? "#"+rank : "순위 미확인");
    } catch (err) {
        var error = String(err);
        diag(/timeout|timed out/i.test(error) ? "조회 시간 초과" : "한국포럼 요청 오류");
        result = "한국포럼 연결 실패 · 잠시 후 다시 시도해 주세요.";
    }
    answer(replier,result);
}

// ROOM을 비운 상태에서만 고정 맵으로 1회 검사. 실제 카톡에는 보내지 않습니다.
function selfCheck() {
    try {
        var n = levelRank("GRIEF");
        diag(n ? "자가검사 GRIEF #" + n : "자가검사 순위 미확인");
    } catch (e) { diag("자가검사 서버 조회 실패"); }
}
if (!ROOM.trim() && typeof java !== "undefined" && java.lang) {
    try {
        diag("자가검사 시작 · 카톡 답장 꺼짐");
        new java.lang.Thread(new java.lang.Runnable({run:selfCheck})).start();
    } catch (e) { diag("자가검사 시작 실패"); }
}
