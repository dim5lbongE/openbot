'use strict';

const {checkViolation,warningText} = require('./openbot-android');
const {DatabaseSync} = require('node:sqlite');
const {createHash} = require('node:crypto');
const {createLookup} = require('./forum');

const kst = new Intl.DateTimeFormat('ko-KR', {
  timeZone:'Asia/Seoul', dateStyle:'long', timeStyle:'medium'
});
const help = [
  '!공지 · !규칙 · !내정보 · !순위 맵이름 · !맵이름순위 · !리더보드 [페이지]',
  '관리자 전용 (번호는 입장 안내 또는 !내정보에서 확인)',
  '!추가 번호 맵 · !수정 번호 맵 · !삭제 번호',
  '!경고1~5 번호 · !경고확인 번호 · !경고취소 번호 · !경고초기화 번호',
  '!차단 번호 · !차단해제 번호 · !차단목록 [페이지]',
  '!공지설정 내용 · !규칙설정 내용 · !금지어설정 단어1,단어2',
  '!감지 ON/OFF · !퇴장확인 번호 경과초 · !기본프로필 번호'
].join('\n');

function rankName(text) {
  const c = text.trim().replace(/^!\s*/, '');
  if (c === '순위') return '';
  const prefix = c.match(/^순위(?:\s+|[:：]\s*)(.+)$/u);
  if (prefix) return prefix[1].trim();
  return c.endsWith('순위') ? c.slice(0,-2).trim() : null;
}

function createEngine(env, filename, lookup = createLookup(), displayName = ()=>'') {
  const db = new DatabaseSync(filename);
  db.exec(`
    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY, room TEXT, uid TEXT, joins INTEGER DEFAULT 0,
      warnings INTEGER DEFAULT 0, blocked INTEGER DEFAULT 0, hardest TEXT,
      UNIQUE(room,uid)
    );
    CREATE TABLE IF NOT EXISTS seen (hash TEXT PRIMARY KEY, received INTEGER);
    CREATE INDEX IF NOT EXISTS seen_time ON seen(received);
    CREATE TABLE IF NOT EXISTS notices(room TEXT, name TEXT, value TEXT, PRIMARY KEY(room,name));
    CREATE TABLE IF NOT EXISTS settings(room TEXT PRIMARY KEY, detect INTEGER);
  `);
  const words = (env.BANNED_WORDS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  let recent = Object.create(null);
  const defaults = {'!공지':'오픈프로필로 참여해 주세요. !도움말로 명령어를 확인하세요.',
    '!규칙':'도배와 금지어 사용을 삼가 주세요. 경고 5회부터 봇 이용이 제한됩니다.', '!금지어':words.join(',')};
  const setting = name => get('SELECT value FROM notices WHERE room=? AND name=?',room,name)?.value ?? defaults[name];
  const room = env.ALLOWED_ROOM;
  const get = (sql,...args) => db.prepare(sql).get(...args);
  const run = (sql,...args) => db.prepare(sql).run(...args);

  function handle(event) {
    const {op,t,d} = event;
    if (op !== 0 || !room || d?.botGroupKey !== room) return '';
    if (!['CHAT_JOIN','MESSAGE_CREATE'].includes(t)) return '';
    const join = t === 'CHAT_JOIN';
    const uid = join ? d.user?.botUserKey : d.botUserKey;
    const time = Date.parse(d.timestamp);
    if (typeof uid !== 'string' || !uid || !Number.isFinite(time)) return '';
    if (!join && (typeof d.content !== 'string' || !/^\d+$/.test(String(d.id)) ||
        !['number','string'].includes(typeof d.id))) return '';
    if(env.rankOnly && (join || !d.content.trim().startsWith('!') || rankName(d.content)===null))return '';
    const hash = createHash('sha256').update(JSON.stringify([room,t,uid,join ? time : String(d.id)])).digest('hex');
    const now = Date.now();
    db.exec('BEGIN IMMEDIATE');
    let result;
    try {
      run('DELETE FROM seen WHERE received < ?',now - 86400000);
      if (run('INSERT OR IGNORE INTO seen VALUES (?,?)',hash,now).changes) {
        if(env.rankOnly){
          const name=rankName(d.content);
          if(name && name.length<=100 && /^[-\p{L}\p{N} ._!?&()'+]+$/u.test(name) && !/^\.+$/.test(name))
            result=async()=>{
              const rank=await lookup(name);
              return name+' · '+(rank?'#'+rank:'순위 미확인');
            };
        }else{
          run('INSERT OR IGNORE INTO members(room,uid) VALUES (?,?)',room,uid);
          const actor = get('SELECT * FROM members WHERE room=? AND uid=?',room,uid);
          if (join) {
            run('UPDATE members SET joins=joins+1 WHERE id=?',actor.id);
            result = (displayName(uid) || '#' + actor.id) + ' 님, ' + kst.format(time) + ' · ' + (actor.joins+1) + '번째 입장입니다.' + (displayName(uid)?' (회원 #'+actor.id+')':'') +
              (actor.blocked ? '\n차단 대상 재입장 · 방장 확인 필요' : '\n환영합니다!\n📢 공지 · '+setting('!공지')+'\n📋 규칙 · '+setting('!규칙'));
          } else {
            result = command(actor,d.content.trim());
          }
        }
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    // Network I/O starts only after the transaction is complete.
    return typeof result === 'function' ? result() : result || '';
  }

  function command(actor,c) {
    const admin = actor.uid === env.ADMIN_USER;
    if (!admin && actor.blocked) return displayName(actor.uid) ? '차단된 회원입니다. 관리자 역할에서 !차단해제 '+actor.id+' 을 입력하세요.' : '';
    if (!admin && c && (get('SELECT detect FROM settings WHERE room=?',room)?.detect ?? 1)) {
      const reason=checkViolation(recent,actor.id,c,setting('!금지어').split(','),Date.now());
      if (reason) {
        const count=actor.warnings+1;
        run('UPDATE members SET warnings=?,blocked=? WHERE id=?',count,Number(count>=5),actor.id);
        return warningText('#'+actor.id,reason,count);
      }
    }
    if (c==='!공지' || c==='!규칙') return setting(c);
    const edit = c.match(/^(!(?:공지|규칙|금지어))설정(?:\s+([\s\S]+))?$/);
    if (edit) {
      if (!admin) return '관리자 전용 명령어입니다.';
      const [,name,value]=edit;
      if (!value || value.length>300) return '내용을 1~300자로 입력하세요.';
      run('INSERT OR REPLACE INTO notices VALUES (?,?,?)',room,name,value);
      return name.slice(1)+' 설정 완료';
    }
    if (c === '!도움말') return help;
    if (c === '!내정보') return '#' + actor.id + ' · 입장 ' + actor.joins + '회 · 경고 ' + actor.warnings + '회';
    const [op,target,...args] = c.split(/\s+/);
    if (op === '!리더보드') return () => board(target);
    if (!/^!(추가|수정|삭제|경고[1-5]|경고취소|경고초기화|경고확인|차단|차단해제|차단목록|감지|퇴장확인|기본프로필)$/.test(op)) {
      if (!c.startsWith('!')) return '';
      const name = rankName(c);
      if (name === null) return '';
      if (!name || name.length > 100) return '맵 이름을 입력하세요. 예) !순위 GRIEF 또는 !Tidal Wave순위';
      return async () => {
        const rank = await lookup(name);
        return name + ' · ' + (rank ? '#' + rank : '순위 미확인 (대소문자 또는 API 상태 확인)');
      };
    }
    if (!admin) return '관리자 전용 명령어입니다.';
    if (op === '!감지') {
      if (!['ON','OFF'].includes(target)) return '!감지 ON 또는 !감지 OFF';
      run('INSERT OR REPLACE INTO settings VALUES (?,?)',room,Number(target === 'ON'));
      recent=Object.create(null);
      return '도배·금지어 감지 ' + target;
    }
    if (op === '!차단목록') {
      const page = pageNumber(target);
      const ids = db.prepare('SELECT id FROM members WHERE room=? AND blocked=1 ORDER BY id LIMIT 51 OFFSET ?')
        .all(room,(page-1)*50);
      return '차단목록 ' + page + '쪽\n' + (ids.slice(0,50).map(m=>'#'+m.id).join(' ') || '없음') +
        (ids.length > 50 ? '\n!차단목록 ' + (page+1) : '');
    }
    const m = target && (/^#?\d+$/.test(target)
      ? get('SELECT * FROM members WHERE room=? AND id=?',room,target.replace('#',''))
      : get('SELECT * FROM members WHERE room=? AND uid=?',room,target));
    if (!m) return '기록된 사용자 번호를 입력하세요.';
    if (op === '!기본프로필' && !args.length) {
      return '#' + m.id + ' 님, 오픈프로필로 변경해 주세요. (관리자 확인)';
    }
    if (op === '!퇴장확인') {
      if (args.length !== 1 || !/^\d{1,7}$/.test(args[0])) return '!퇴장확인 번호 경과초';
      if (!m.joins) return '입장 기록이 없습니다.';
      if (Number(args[0]) > 30) return '30초 초과 · 기존 상태 유지';
      m.blocked = 1;
    } else if (op === '!추가' || op === '!수정') {
      const name = args.join(' ');
      if (!name || name.length > 100 || /[{}]/.test(name)) return '유효한 맵 이름을 1~100자로 입력하세요.';
      if (op === '!추가' && m.hardest) return '이미 등록되어 있습니다. !수정을 사용하세요.';
      if (op === '!수정' && !m.hardest) return '먼저 !추가를 사용하세요.';
      m.hardest = name;
    } else if (args.length) return '사용법은 !도움말을 확인하세요.';
    if (op === '!삭제') m.hardest = null;
    if (op === '!차단') m.blocked = 1;
    if (op === '!차단해제') { m.blocked = 0; delete recent[m.id]; }
    if (/^!경고[1-5]$/.test(op)) {
      m.warnings += Number(op.slice(-1));
      if (m.warnings >= 5) m.blocked = 1;
    }
    if (op === '!경고취소') m.warnings = Math.max(0,m.warnings-1);
    if (op === '!경고초기화') m.warnings = 0;
    run('UPDATE members SET warnings=?,blocked=?,hardest=? WHERE id=?',m.warnings,m.blocked,m.hardest,m.id);
    return '#' + m.id + ' · 경고 ' + m.warnings + '회 · ' + (m.blocked ? '차단 등록 (강퇴는 방장 수동 처리)' : '차단 없음') +
      (m.hardest ? ' · ' + m.hardest : '');
  }

  function pageNumber(value) {
    return /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
  }

  async function board(value) {
    const page = pageNumber(value);
    const rows = db.prepare('SELECT id,hardest FROM members WHERE room=? AND hardest IS NOT NULL ORDER BY id').all(room);
    const names = [...new Set(rows.map(r=>r.hardest))];
    const ranks = new Map();
    const deadline = Date.now()+20000;
    async function worker() {
      while (names.length && Date.now() < deadline) {
        const name = names.pop();
        ranks.set(name,await lookup(name));
      }
    }
    await Promise.all(Array.from({length:4},worker));
    const score = row => ranks.get(row.hardest) ?? Infinity;
    rows.sort((a,b)=>score(a)-score(b) || a.id-b.id);
    const offset = (page-1)*7;
    const lines = rows.slice(offset,offset+7).map(r=>'#'+r.id+' — '+r.hardest+' ('+
      (ranks.get(r.hardest) ? '포럼 #'+ranks.get(r.hardest) : '미확인')+')');
    return '[ HARDEST LEADERBOARD ] '+page+'쪽\n'+(lines.join('\n') || '등록 없음')+
      (rows.length > offset+7 ? '\n!리더보드 '+(page+1) : '');
  }
  return {handle, close:()=>db.close()};
}
module.exports = {createEngine,rankName};
