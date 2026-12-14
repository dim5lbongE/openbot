# openbot 3.3.0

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

## 승인 전 테스트

[공개 테스트방](https://openbot-69jt.onrender.com/test)에서 **자동 테스트 시작**을 누르면 9단계 검사가 실행됩니다. 관리자 또는 회원 #1로 명령어를 입력할 수 있습니다. 방은 임시 메모리에 격리되며 카카오 콜백을 호출하지 않습니다. 입장 전에도 !순위 Tidal Wave, !GRIEF순위, GRIEF순위 등으로 한국포럼을 조회합니다. dim5l입장 또는 dim5l 입장 입력 시 가상 회원 1명의 표시 이름을 지정합니다. 테스트방은 외부 호출을 30분당 200회로 제한합니다.

- !기본프로필 1 은 관리자가 프로필을 확인한 뒤 보내는 안내입니다. 경고 점수를 더하지 않습니다.
- !퇴장확인 1 30 은 관리자가 입장 후 퇴장까지 경과한 초를 직접 입력하는 명령입니다. 0~30초는 봇 차단, 31초 이상은 상태 유지입니다. 오입력 시 !차단해제 1 로 복구합니다.

## 실제 운영 준비

[카카오 제휴 안내](https://developers.kakao.com/docs/ko/bot/common)에서 봇 API 이용 신청하기를 선택합니다. 서비스 설명 예시는 다음과 같습니다.

> openbot은 Geometry Dash 그룹채팅 참가자가 한국포럼 레벨 순위를 조회하고 방별 최고 난이도 클리어 기록을 공유하는 봇입니다. 입장 횟수와 방 규칙 안내를 제공하고, 지정된 관리자만 경고 및 봇 이용 제한을 관리합니다. 한 방에서 소규모 검증을 시작하며 채팅 본문은 DB에 저장하지 않습니다.

승인 후 웹훅 주소는 https://openbot-69jt.onrender.com/kakao/webhook 입니다. 공개 테스트방 주소를 웹훅으로 등록하지 마세요.
Render 유료 디스크를 사용하는 경우 예를 들어 /var/data 에 디스크를 연결하고 DB_PATH=/var/data/openbot.sqlite 를 설정합니다. 경로 설정만으로 디스크가 생기지 않습니다. [Render 디스크 안내](https://render.com/docs/disks)

## 최초 오픈채팅 연결

1. [그룹채팅 봇 제휴 신청](https://with.kakao.com/proposition?page=chatbot&type=service) 승인 후 카카오디벨로퍼스에서 봇을 생성합니다.
2. Render 환경 변수에 BOT_TOKEN과 서로 다른 무작위 비밀값 WEBHOOK_SECRET, DASHBOARD_TOKEN을 저장합니다. 공개 저장소나 채팅에 올리지 마세요.
3. 카카오에 위 웹훅 URL과 X-Openbot-Secret 헤더를 설정하고 대상 방의 ☰ → 챗봇 beta에서 봇을 초대합니다.
4. [연결 화면](https://openbot-69jt.onrender.com/setup)에 admin과 DASHBOARD_TOKEN으로 로그인합니다. 관리자 본인이 대상 방에서 봇을 호출해 표시된 일회용 명령을 보내고 5분 안에 결과를 확인합니다. 첫 일치 발화의 방·사용자 키만 임시 표시합니다. 연결 코드에 자동 권한 부여 기능은 없습니다.
5. 본인 요청임을 확인하고 ALLOWED_ROOM과 ADMIN_USER를 Render 환경 변수에 저장합니다. 재배포 후 봇을 호출해 !내정보와 !순위 GRIEF를 확인합니다. 한 방 필터는 봇 자체의 검색 노출 여부와 별개입니다.
