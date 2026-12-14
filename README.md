# openbot 3.1.0

카카오톡 그룹채팅용 웹훅 서버입니다. [진행 기록](HANDOVER.md) · [운영 상태](https://openbot-69jt.onrender.com/health)

## 실행

Node.js 24.x, 외부 패키지 없음. npm test 후 npm start로 실행합니다. 기본 포트는 10000입니다.
Render에서는 main을 연결하고 빌드 명령을 npm test, 시작 명령을 npm start로 설정할 수 있습니다.
.env 자동 로드는 없습니다. 환경 변수나 로컬의 node --env-file=.env index.js를 사용하세요.

| 환경 변수 | 용도 |
|---|---|
| WEBHOOK_SECRET | 길고 무작위인 값. 카카오 웹훅 커스텀 헤더 X-Openbot-Secret에 동일 값 등록 |
| BOT_TOKEN | 카카오 봇 인증 토큰 |
| ALLOWED_ROOM | 허용할 단일 방의 botGroupKey |
| ADMIN_USER | 관리자 botUserKey. 비우면 관리 명령 비활성 |
| DASHBOARD_TOKEN | /dashboard의 Basic 인증 비밀번호. 사용자명 admin. 미설정 시 잠김 |
| DB_PATH | 기본 data/openbot.sqlite. 영구 디스크를 연결한 경우 그 안의 파일 경로 지정 |
| BANNED_WORDS | 쉼표로 구분한 선택 금지어. !감지 ON으로 활성화 |
| FORUM_LOOKUP_URL | 선택 사항. {name}이 들어간 신뢰하는 상세 조회 URL. 기본값은 GMD 한국포럼 |

카카오 제휴 승인 후 [봇 설정](https://developers.kakao.com/docs/ko/bot/prerequisite)에서 HTTPS 웹훅 /kakao/webhook과 헤더를 등록합니다. 키와 토큰은 저장소·채팅에 올리지 마세요.
한 인스턴스로 운영하세요. 영구 디스크가 없으면 Render 재배포나 인스턴스 교체 시 기록이 사라질 수 있습니다.
DB에는 방·사용자 키, 입장 횟수, 경고, 차단, 하디, 감지 설정 및 중복 방지 해시가 저장됩니다. 채팅 원문은 저장하지 않습니다.
대시보드는 브라우저 안에서만 동작하는 가상 입장 테스트입니다.

## 명령

- !내정보, !도움말, !GRIEF순위, !리더보드 [페이지]. 맵은 대소문자를 구분합니다.
- 관리자 예시로 !추가 1 GRIEF, !수정 1 Thinking Space II, !삭제 1. 입장 또는 !내정보의 번호를 사용합니다.
- !경고1 1부터 !경고5 1까지 누적합니다. !경고확인 1, !경고취소 1, !경고초기화 1 지원. 5 이상이면 차단합니다. 경고를 줄여도 차단은 별도로 해제합니다.
- !차단 1, !차단해제 1, !차단목록 [페이지]. 차단은 봇 응답 제한과 재입장 알림이며 실제 강퇴는 방장이 수행합니다. 명령 결과는 같은 방에 표시됩니다.
- !감지 ON 또는 !감지 OFF. 기본 OFF. 봇이 전달받은 발화 중 5초 내 5건 또는 금지어 포함 시 안내합니다. 자동 경고 누적은 없습니다.

## 점검

/health의 kakaoConfigured는 웹훅 비밀값·토큰·방 키 설정 여부, kakaoConnected는 최근 5분 동안 콜백 HTTP 성공 여부입니다. 실제 방에서 !내정보로 답장을 확인하세요.
수신 확인 후 비동기 처리하므로 처리 중 프로세스 중단 시 이벤트가 유실될 수 있습니다. 콜백 토큰은 재사용하지 않습니다.
