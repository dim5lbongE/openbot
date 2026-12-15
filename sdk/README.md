# @dim5l/openbot 0.2.0

명령어와 이벤트를 처리하는 JavaScript 라이브러리입니다. 외부 런타임 의존성이 없습니다. 카카오 공식 SDK가 아니며 카톡 로그인 기능은 없습니다.

## 채자봇에서 시작하기

1. 기존 순위봇을 보존하고 JavaScript 레거시 봇을 별도로 만드세요. [단일 파일](https://raw.githubusercontent.com/dim5lbongE/openbot/main/sdk/openbot.chajabot.js)을 전부 붙여 넣고 저장·컴파일합니다.
2. 디버깅룸에서 !핑, !안녕, !도움말을 시험하세요. 실제 알림은 삼성 기본 공간의 채자봇과 듀얼 카톡 사용자 95 조합을 가정합니다. 알림 접근과 바로 답장이 필요합니다. 개인톡 포함 모든 방에 답할 수 있습니다. 기존 봇과 같은 명령을 등록하면 중복 답장할 수 있습니다.
3. 파일 맨 위 답장 목록에서 "핑" 위에 다음 한 줄을 넣고 다시 컴파일하세요. 끝의 쉼표도 포함하세요.

```js
    "인사": "{닉네임}님 안녕하세요!",
```

!인사 를 보내면 발신자의 이름이 들어갑니다. !따라해 반가워 를 보내면 {내용} 자리에 반가워가 들어갑니다. 명령어 이름에는 느낌표와 공백을 넣지 마세요. !도움말은 목록에서 자동 생성됩니다. 기존 함수형 명령어도 bot.start() 앞에 추가할 수 있습니다. 같은 이름은 중복 등록하지 마세요.

저장소에서 개발할 때는 example.js를 수정한 뒤 sdk 폴더에서 npm run build 를 실행하세요. 생성한 파일을 직접 수정하면 다음 빌드에서 덮어씁니다.

## Node 프로젝트

저장소를 내려받고 사용하려는 프로젝트에서 아래처럼 로컬 경로로 설치합니다. npm 레지스트리에는 게시하지 않았습니다.

```sh
npm install ../openbot/sdk
```

```js
const OpenBot = require('@dim5l/openbot');
const bot = new OpenBot({prefix:'!'});
bot.command('순위', async ctx => {
  ctx.reply('조회할 맵 ' + ctx.args);
});
bot.on('join', ctx => ctx.reply(ctx.sender + '님 환영합니다!'));
bot.start();
bot.dispatch({text:'!순위 Tidal Wave', reply:console.log});
bot.dispatch({type:'join', sender:'테스트', reply:console.log});
```

위 코드는 콘솔 예제입니다. Node에서 실제 이벤트를 받으려면 별도 연결 코드가 dispatch에 입력을 전달해야 합니다. 채자봇 어댑터는 알림 메시지만 전달합니다. 입장·퇴장 이벤트를 자동 감지하지 않습니다.

- command(name, handler)는 접두사 뒤 첫 단어를 정확히 비교합니다. args는 나머지 문자열입니다. 기본 접두사는 ! 입니다.
- on(event, handler)는 이벤트별 한 개를 등록합니다. message는 등록된 명령어에 해당하지 않는 메시지를 처리합니다. 전체 대화에 무조건 답하면 봇끼리 반복 응답할 수 있습니다.
- ctx는 text, command, args, sender, room, isGroup, debug, type, reply를 제공합니다. sender와 room은 표시용이며 권한 검증에 쓰지 마세요. reply는 입력당 한 번만 전송을 시도합니다.
- start와 stop은 입력 처리를 켜고 끕니다. dispatch는 처리 여부를 반환하며 비동기 핸들러면 Promise를 반환합니다. 생성자에 onError(error, ctx)를 지정할 수 있습니다.
