# openbot 인수인계 · 2026-12-14 KST

## 검토 시작
- dim5lbongE/openbot 공개 main, 기준 bffce15. v1 HTTP → e176ba5 브라우저 시뮬레이션 → v3.0 명령·웹훅 시제품. README.md, index.js, package.json 전수 검토. 패키지 버전 1.0.0 불일치, 테스트·배포 설정 없음.
- 이전 대화에서 확인한 방향은 입장 인사와 횟수, 기본 프로필 경고·강퇴 희망, 도배·금지어 감지, 경고 누적 4 초과 시 차단, 30초 이내 퇴장자 및 이미 나간 사용자 차단. 명칭은 차단, 별도 들낙 여부 표시는 제외. v3 구현 기준으로 한국포럼 맵 순위와 하디 리더보드, 관리자 등록·수정·삭제 유지. 과거 대화 전체와 호스팅 주소는 검색에서 확인되지 않음.
- 카카오 명세상 CHAT_JOIN은 d.user.botUserKey, ENTRANCE와 LEAVE는 봇 자체 이벤트. 기존 코드로는 실제 사용자 입장을 누락하고 사용자 퇴장을 판별할 수 없음. 일반 사용자 퇴장·기본 프로필·강퇴 API 근거 없음. 자동 제재를 추측으로 실행하지 않음.
- 포럼 상세 응답은 data.level_name, data.level_rank. 기존 rank 파서 불일치. 메모리 유실·중복 처리·키 노출·입력 오류도 수정 대상.
- 참고 [웹훅](https://developers.kakao.com/docs/ko/bot/webhook) · [이벤트](https://developers.kakao.com/docs/ko/bot/gateway) · [콜백](https://developers.kakao.com/docs/ko/bot/rest-api) · [한국포럼](https://gmdkoreaforum.com/api-docs)
