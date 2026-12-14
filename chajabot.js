// 채팅 자동응답 봇 · JavaScript 레거시 API · ROOM 설정 후 컴파일
var ROOM = ""; // 여기에 알림에 나오는 고유한 단체방 이름 입력

function levelRank(name) {
    var url = "https://openbot-69jt.onrender.com/api/level?name=" + encodeURIComponent(name);
    var con = new java.net.URL(url).openConnection();
    var reader;
    try {
        con.setConnectTimeout(15000);
        con.setReadTimeout(25000);
        con.setInstanceFollowRedirects(false);
        var code = Number(con.getResponseCode());
        if (code !== 200) throw Error("HTTP " + code);
        reader = new java.io.BufferedReader(new java.io.InputStreamReader(con.getInputStream(), "UTF-8"));
        var rank = JSON.parse(String(reader.readLine())).rank;
        return typeof rank === "number" && rank > 0 && rank % 1 === 0 ? rank : null;
    } finally {
        if (reader) reader.close();
        con.disconnect();
    }
}

function diag(note) {
    try { Log.i("[openbot] " + note, false); } catch (ignored) {}
}
diag("코드 로드 완료");

function onNotificationPosted(sbn, sm) {
    if (sbn && String(sbn.getPackageName()) === "com.kakao.talk") diag("카톡 알림 수신");
}

function answer(replier, text) {
    try {
        var sent = replier.reply("[openbot] " + text);
        diag(sent === false ? "답장 실패" : "답장 요청 완료");
    } catch (err) { diag("답장 오류"); }
}

function response(room,msg,sender,isGroupChat,replier,imageDB,packageName,isMultiChat) {
    if (!msg) return;
    var text = String(msg).trim();
    var match = /^!순위[ \t]+(.+)$/.exec(text) || /^!(.+)순위$/.exec(text);
    if (!match && text !== "!순위") return;
    if (String(packageName) !== "com.kakao.talk") return diag("카톡 패키지 아님 · 디버깅 룸 제외");
    if (String(isMultiChat) === "true") return diag("듀얼 메신저 제외");
    if (String(isGroupChat) !== "true") return diag("단체방 인식 실패");
    if (!ROOM.trim()) return diag("ROOM 미설정");
    if (String(room) !== ROOM) return diag("방 이름 불일치");
    diag("순위 명령 인식");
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
        diag(/timeout|timed out/i.test(String(err)) ? "조회 시간 초과" : "순위 서버 요청 오류");
        result = "순위 서버 연결 실패 · 잠시 후 다시 시도해 주세요.";
    }
    answer(replier,result);
}
