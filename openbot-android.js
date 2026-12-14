// MessengerBot R · API2. 로컬 복사본에서만 설정하세요.
var openbotConfig = {
  room: "",            // 카카오톡 방 제목
  channelId: "",       // !방확인 후 앱 로그에서 확인한 숫자를 따옴표 안에 입력
  words: ["금지어"],   // 시험용. 방의 실제 금지어로 변경
  notice: "오픈프로필로 참여해 주세요. !규칙으로 규칙을 확인할 수 있어요.",
  rules: "도배와 금지어 사용을 삼가 주세요. 경고 5회부터 봇 이용이 제한됩니다.",
  greetFirstMessage: true
};

// Both runtimes use one strike per message, never two for overlapping rules.
function checkViolation(recent, key, content, words, now) {
  var times = (recent[key] || []).filter(function(t){return now-t < 5000;});
  times.push(now);
  var spam = times.length >= 5;
  recent[key] = spam ? [] : times;
  var text = content.toLowerCase();
  var banned = words.some(function(w){return w.trim() && text.indexOf(w.trim().toLowerCase()) >= 0;});
  return banned ? "금지어" : spam ? "도배" : "";
}

function warningText(label, reason, count) {
  return label+" · "+reason+" 감지 · 경고 "+count+"/5"+
    (count >= 5 ? "\n누적 5회로 봇 이용을 자동 차단했습니다." : "");
}

function makeAndroidBot(config, db, log) {
  var recent = Object.create(null);
  var filename = "openbot-"+config.channelId+".json";
  var state = null;
  return function(msg) {
    if (!config.room || msg.packageName !== "com.kakao.talk" || !msg.isGroupChat ||
        msg.room !== config.room || msg.isDebugRoom || msg.isMultiChat ||
        typeof msg.content !== "string" || msg.channelId == null) return;
    var channel = String(msg.channelId);
    if (!/^[1-9][0-9]*$/.test(channel)) return;
    var text = msg.content.trim();
    if (!config.channelId) {
      if (text === "!방확인") log("openbot channelId = "+channel);
      return;
    }
    if (channel !== String(config.channelId) || !msg.author || msg.logId == null) return;
    var uid = msg.author.hash || msg.author.userHash;
    if (typeof uid !== "string" || !uid.trim() || /^(null|undefined|0)$/.test(uid)) return;
    var key = "u_"+uid;
    var id = String(msg.logId);
    if (!/^[1-9][0-9]*$/.test(id)) return;
    if (!state) state = db.readObject(filename) || {members:{},seen:[],next:1};
    if (state.seen.indexOf(id) >= 0) return;
    var first = !state.members[key];
    var m = state.members[key] || {number:state.next++,warnings:0};
    if (m.warnings >= 5) return;
    var label = "회원 #"+m.number;
    var out = [];
    var reason = checkViolation(recent,key,text,config.words,Date.now());
    if (first && config.greetFirstMessage) out.push(label+" 님, 환영합니다!\n"+config.notice+"\n"+config.rules);
    if (reason) out.push(warningText(label,reason,++m.warnings));
    else if (text === "!내정보") out.push(label+" · 경고 "+m.warnings+"/5");
    else if (!(first && config.greetFirstMessage)) {
      if (text === "!공지") out.push(config.notice);
      if (text === "!규칙") out.push(config.rules);
    }
    state.members[key] = m;
    state.seen.push(id);
    if (state.seen.length > 256) state.seen.shift();
    db.writeObject(filename,state);
    if (out.length) msg.reply(out.join("\n"));
  };
}

if (typeof BotManager !== "undefined") {
  BotManager.getCurrentBot().addListener(Event.MESSAGE,
    makeAndroidBot(openbotConfig, Database, function(s){Log.i(s);}));
} else if (typeof module !== "undefined") {
  module.exports = {checkViolation:checkViolation,warningText:warningText,makeAndroidBot:makeAndroidBot};
}
