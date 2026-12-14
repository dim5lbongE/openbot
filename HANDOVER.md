# openbot 인수인계 · 2026-12-14 KST

## 검토 시작
- dim5lbongE/openbot 공개 main, 기준 bffce15. v1 HTTP → e176ba5 브라우저 시뮬레이션 → v3.0 명령·웹훅 시제품. README.md, index.js, package.json 전수 검토. 패키지 버전 1.0.0 불일치, 테스트·배포 설정 없음.
- 이전 대화에서 확인한 방향은 입장 인사와 횟수, 기본 프로필 경고·강퇴 희망, 도배·금지어 감지, 경고 누적 4 초과 시 차단, 30초 이내 퇴장자 및 이미 나간 사용자 차단. 명칭은 차단, 별도 들낙 여부 표시는 제외. v3 구현 기준으로 한국포럼 맵 순위와 하디 리더보드, 관리자 등록·수정·삭제 유지. 과거 대화 전체와 호스팅 주소는 검색에서 확인되지 않음.
- 카카오 명세상 CHAT_JOIN은 d.user.botUserKey, ENTRANCE와 LEAVE는 봇 자체 이벤트. 기존 코드로는 실제 사용자 입장을 누락하고 사용자 퇴장을 판별할 수 없음. 일반 사용자 퇴장·기본 프로필·강퇴 API 근거 없음. 자동 제재를 추측으로 실행하지 않음.
- 포럼 상세 응답은 data.level_name, data.level_rank. 기존 rank 파서 불일치. 메모리 유실·중복 처리·키 노출·입력 오류도 수정 대상.
- 참고 [웹훅](https://developers.kakao.com/docs/ko/bot/webhook) · [이벤트](https://developers.kakao.com/docs/ko/bot/gateway) · [콜백](https://developers.kakao.com/docs/ko/bot/rest-api) · [한국포럼](https://gmdkoreaforum.com/api-docs)

## 3.1.0 배포 요청
- 사용자 확인으로 Render https://openbot-69jt.onrender.com 연결. 변경 전 /health HTTP 200, v3.0, kakaoConnected=false. GitHub 기록과 운영 서버 상태를 구분함.
- Node 24 내장 SQLite, 24시간 이벤트 중복 방지, Long ID 원문 보존, 64 KiB 제한, 방·관리자 검사, 콜백 전 204 응답, 원본 키 대신 사용자 번호 표시. 차단목록은 관리자 전용으로 변경. 경고 취소·초기화 후에도 !차단해제로 명시 해제.
- !감지 기본 OFF. 전달된 메시지만 검사하며 임시 기준 5초 5건, 금지어는 BANNED_WORDS. 전체 채팅 감시, 자동 강퇴, 기본 프로필 판별, 30초 퇴장 판정 미지원. 이미 나간 사용자는 저장된 번호로 수동 차단 가능.
- GMD 한국포럼 목록과 상세 조회 성공. GRIEF 이름 조회 및 코드 실행 결과 #1 (검사 당시). 5분 캐시, 동시 요청 병합. 브라우저 입장 테스트는 실데이터와 분리.
- Node 24.24.0 자동 테스트 9/9 통과. HTTP 및 DB 재열기 포함. 카카오 콜백은 모의 검증. 제휴 승인과 운영 키, 영구 디스크 미확인. 설정과 명령은 README.md 참고.

## 운영 확인 및 후속 수정
- Render /health에서 v3.1.0, revision f94fe804, online 확인. 인증 없는 /dashboard 401, /kakao/webhook POST 403 확인. GitHub main 자동 배포 작동.
- kakaoConfigured=false, kakaoConnected=false. WEBHOOK_SECRET, BOT_TOKEN, ALLOWED_ROOM 중 하나 이상 미설정. 관리자 권한에는 ADMIN_USER도 필요. 비밀값은 Render 환경 설정에서만 관리. 카카오 제휴·웹훅 설정 후 실제 방에서 !내정보, !GRIEF순위, 사용자 입장 확인 필요. 현재 실제 메시지 전달·강퇴 검증 없음.
- 추가 점검에서 분리한 대시보드의 줄바꿈을 복원하고 모의 DOM으로 재입장·초기화 테스트 추가. 총 10/10 통과. 실제 브라우저 화면 검증은 로컬 Chromium 실행 파일 부재로 생략.
- 후속 배포 확인 기준은 /health의 revision과 main SHA 앞 8자 일치. 다음 작업 시 이 파일에 날짜·결정·테스트·실배포 결과를 추가.

## 2026-12-14 · 3.2.0
- 사용자는 카카오 봇 제휴 신청 전 또는 승인 여부 미확인. 운영 연결을 모의로 표시하지 않음. README에 제휴 신청용 서비스 설명과 디스크 설정 예시 추가. 실제 제휴 신청 및 유료 디스크 구매 없음.
- /test 공개 테스트방과 /test/event 추가. 운영 엔진을 별도 메모리 DB로 실행하며 운영 키, DB, 카카오 전송을 사용하지 않음. 테스트 세션 10분 미사용 또는 150회 제한. GRIEF만 실조회. 관리자와 회원 권한을 바꿔 검증 가능.
- !기본프로필 번호는 관리자 확인 후 안내, !퇴장확인 번호 경과초는 30초 이하일 때 봇 차단. 일반 사용자 퇴장 자동 감지나 실제 강퇴 기능은 없음.
- Node 테스트 12/12 통과. 이전 버전 운영 revision 87b02c18. 후속 배포는 /health와 /test에서 확인.
- 배포 확인 완료. Render /health 3.2.0 revision fe56ef33 online, kakaoConfigured=false. 운영 URL의 /test에서 브라우저 자동 테스트 9/9 및 !GRIEF순위 → GRIEF · #1 확인. 이 기록은 문서만 변경하며 배포 대상 코드와 동일함.

## 2026-12-14 · 3.2.1
- 3.2.0에서 !순위 GRIEF, GRIEF순위 입력 시 응답 없음 재현. 테스트방의 GRIEF 전용 제한 제거. !순위 맵이름, !맵이름순위 지원. 테스트방에서는 느낌표 생략과 입장 전 조회도 허용. 차단 회원과 인식 실패 시 안내 추가.
- dim5l입장 또는 dim5l 입장으로 테스트방 단일 가상 회원의 이름을 지정하고 재입장 가능. 실제 카카오는 CHAT_JOIN으로만 입장 처리. 테스트방 외부 조회 한도 30분 200회. Node 14개 테스트 통과.

## 2026-12-14 · 3.3.0 실제 방 연결 준비
- 운영 3.2.1 a5033602 확인 당시 kakaoConfigured=false. 공식 그룹채팅 봇 신청서에 개인 항목 확인. 제휴 승인 및 실제 카카오 계정 설정 필요.
- /setup 및 /setup/status는 DASHBOARD_TOKEN 인증 필수. 5분 만료 일회용 명령으로 검증된 웹훅에서 첫 발신자와 방 키를 확인. 자동 등록·권한 부여 없음. Render 저장 후 실제 방에서 재검증 필요.
- 로컬 16/16 통과. 제휴 신청 제출, 실제 방 초대 및 콜백 검증은 미완료. README 최초 연결 절차 참고.

## 2026-12-14 · 제휴 없이 운영하는 방법 검토
- Render 3.3.0 af717da8 배포 확인. 연결 화면 인증 없는 요청 401. 카카오 제휴 신청 미제출, 운영 설정 변경 없음.
- 검토 의견으로 내장 오픈채팅봇은 환영·정해진 답변, 별도 웹은 한국포럼 순위·공유 리더보드 담당. 현재 /test는 임시 개별 세션으로 공유 운영용이 아님. 공유 데이터 저장과 운영자 인증을 분리한 웹 기능은 아직 미구현.
- 안드로이드 알림 답장 방식은 단말과 알림 동작에 의존하며 사용자 식별·권한 검증에 부적합. PC 화면 자동화 및 비공식 프로토콜도 채택하지 않음. 실제 연동 방식은 아직 미확정.
- [공식 봇](https://developers.kakao.com/docs/ko/bot/common) · [내장 기능](https://pc.kakao.com/talk/notices/ko/2686?agent=win32) · [운영정책](https://talksafety.kakao.com/policy/stability/abnormalusage)

## 2026-12-14 · 3.4.0 자동 운영
- 사용자 우선 요구는 실제 회원별 몇 번째 입장인지 자동 집계하는 것. 최초 발화와 입장 구분. 공식 CHAT_JOIN의 방·회원 키별 집계 유지, 공지·규칙 자동 전송 추가. 테스트방은 닉네임별 독립 집계로 변경. 제휴 미연결로 실제 방 입장 키 유지 여부는 미확인.
- 신규 방 자동 감지 기본 ON, 기존 OFF 유지. 5초 내 5개 단위 도배, 설정한 금지어는 건당 경고 1회, 5회부터 자동 봇 차단. 실제 강퇴 아님. 채팅 내 공지·규칙·금지어 설정 지원.
- 선택적 Android 알림 보조 스크립트는 최초 수신 메시지에만 인사. 실제 입장 집계 미지원, 실기기 검증 전. 서버와 별도 동작. Node 모의 테스트 포함 19개 통과.

## 2026-12-14 · Render 단독 운영 검토
- 사용자 요구는 PC·휴대폰 상시 실행 없이 회원별 재입장 집계와 오픈프로필 외 자동 퇴장. 3.4.0 eab7b245 online, kakaoConfigured=false. 운영 설정·요금제 변경 없음.
- 카카오 공식 [봇 API](https://developers.kakao.com/docs/ko/bot/common)는 제휴 필요. 웹훅과 게이트웨이 모두 CHAT_JOIN에 프로필 유형 없음. 별도 소셜 프로필 조회와 botUserKey의 연결 근거 및 강퇴 API 없음. 프로필 미확인은 제재하지 않음.
- [웹훅](https://developers.kakao.com/docs/ko/bot/webhook)은 1초 내 수신 확인, [Render 무료 플랜](https://render.com/docs/free)은 유휴 시 중지 및 로컬 데이터 유실 가능. 요금제와 영구 디스크는 미확인. 유료 전환으로 카카오 권한 문제가 해결되지 않음.
