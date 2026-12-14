// 채팅 자동응답 봇 · JavaScript 레거시 API · 첫 줄 설정 후 컴파일
var ROOM = ""; // 여기에 알림에 나오는 고유한 단체방 이름 입력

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

function response(room,msg,sender,isGroupChat,replier,imageDB,packageName,isMultiChat) {
    if (!ROOM.trim() || String(room) !== ROOM || String(packageName) !== "com.kakao.talk" ||
        !isGroupChat || isMultiChat || !msg) return;
    var text = String(msg).trim();
    if (text === "!순위") return replier.reply("[openbot] 예) !순위 GRIEF");
    var match = /^!순위[ \t]+(.+)$/.exec(text) || /^!(.+)순위$/.exec(text);
    if (!match) return;
    var name = match[1].trim();
    if (!name || name.length > 100 || !/^[a-zA-Z0-9가-힣 ._!?&()'+-]+$/.test(name) || /^\.+$/.test(name)) {
        replier.reply("[openbot] 맵 이름을 확인해 주세요. 예) !순위 GRIEF");
        return;
    }
    var result;
    try {
        var rank = levelRank(name);
        result = name+" · "+(rank ? "#"+rank : "순위 미확인");
    } catch (err) {
        result = "순위 서버 연결 실패 · 잠시 후 다시 시도해 주세요.";
    }
    replier.reply("[openbot] "+result);
}
