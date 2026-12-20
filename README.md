# 모둠 — 무임승차 없는 모둠 과제

(저장소 이름은 AI42)

생기부 프로젝트 팀을 위한 협업 공간. 구글 드라이브처럼 자료를 모으고, 팀 채팅으로 소통하고,
누가 무엇을 했는지 기록을 남긴다. 최종 목표는 **팀원 각자의 AI가 같은 작업공간에서 함께 작업**하는 것.

## 바로 써보기 (설치 없이)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/packsunjin/AI42)

버튼 → GitHub로 로그인 → **Deploy** 를 누르면 몇 분 뒤 `https://ai42-workspace-xxxx.onrender.com` 같은 주소가 생긴다.
그 주소를 컴퓨터·휴대폰 브라우저에서 열면 되고, 팀원에게 보내면 같이 쓸 수 있다.

무료 플랜이라서 15분 동안 아무도 안 쓰면 잠들고(다음 접속 때 30초쯤 걸림), **잠들거나 다시 배포하면 데이터가 지워진다.**
테스트용으로만 쓰고, 실제로 쓸 때는 Render의 유료 플랜에 디스크(Disk)를 붙여 `data/` 폴더를 유지해야 한다.

## 지금 되는 것

### 1단계

- **회원가입 / 로그인**: 이메일과 비밀번호 (scrypt 해시, httpOnly 세션 쿠키)
- **팀(프로젝트) 만들기**, **초대 코드**(8자리)로 참여하기
- **팀 채팅**: 실시간 (Server-Sent Events), 대화 기록 저장
- **자료실**: 파일 업로드/다운로드/삭제 (파일당 최대 20MB, 올린 사람이나 팀장만 삭제 가능)
- **활동 기록**: 팀 생성, 참여, 파일 업로드/삭제를 시간순으로 기록 (기여도 보고서의 기반)
- 다른 팀 사람은 팀 페이지, 채팅, 파일, 문서에 접근할 수 없음 (404)

### 2단계

- **공동 문서**: 여러 명이 동시에 같은 문서를 고쳐도 합쳐진다 (Yjs). 남이 고쳐도 내 커서는 제자리.
  한글 조합 중에는 조합이 끝날 때 한꺼번에 반영한다. 끊겼다 다시 연결되면 빠진 편집을 채운다.
- **댓글**: 문서에서 글을 드래그한 뒤 댓글을 달면 그 부분이 인용된다. 해결/다시 열기.
- **기여도 요약** (팀 페이지 → "기여도 요약 보기"): 멤버별 활동한 날, 만든 문서, 쓴/지운 글자 수,
  댓글, 채팅, 올린 파일 수와 복사해서 쓸 수 있는 요약 문장.
  글자 수는 서버가 실제로 적용한 편집에서 세므로, 같은 편집을 두 번 보내도 두 번 세지 않는다.

### 3단계: 각자의 AI 연결

AI는 문서를 **직접 고치지 못한다.** 고칠 곳을 "수정 제안"으로 올리면 팀원이 읽고 수락/거절한다.
AI가 한 일은 모두 "○○의 AI"로 표시되고, 기여도 요약에서도 사람이 직접 한 일과 **따로** 센다.

- **내장 AI** (문서 화면 아래 "AI에게 부탁하기"): 내 Claude API 키로 브라우저에서 바로 Claude를 부른다.
  키는 그 브라우저(localStorage)에만 저장되고 우리 서버로 가지 않는다. 공용 컴퓨터에서는 쓰지 말 것.
  모델은 `claude-opus-5-5`. 안전 문제로 거절되면 서버가 다른 모델로 다시 시도하도록(`fallbacks: "default"`) 켜 두었다.
- **내가 쓰는 AI를 MCP로 연결** (위쪽 "내 AI 연결" → 토큰 만들기): 화면에 나오는 명령을 그대로 실행하면 된다.

```bash
claude mcp add --transport http ai42 http://localhost:3000/api/mcp --header "Authorization: Bearer ai42_..."
```

  AI가 쓸 수 있는 도구: `list_teams`, `list_docs`, `read_doc`, `suggest_edit`, `add_comment`, `read_chat`, `post_chat`.
  토큰은 만들 때 한 번만 보이고, DB에는 해시만 저장된다. 삭제하면 바로 못 쓴다.
- 제안을 수락할 때 그새 문서가 바뀌어서 바꿀 글이 없어졌으면, 문서를 건드리지 않고 알려준다.

### 4단계: 선생님 보기, 기여도 보고서

- **선생님 초대 코드**: 팀장 화면의 "선생님 초대 코드"(T로 시작)를 선생님께 드리면, 선생님은 같은 "초대 코드로 참여"
  칸에 넣고 들어온다. 선생님은 문서(실시간)·채팅·파일·댓글·AI 제안·기여도를 **보기만** 할 수 있다.
  화면에서 입력칸이 빠질 뿐 아니라, 서버도 선생님의 모든 쓰기 요청(채팅, 업로드, 파일 삭제, 문서 편집, 댓글,
  해결 표시, 제안, 수락/거절)을 403으로 막는다. 선생님 토큰으로 연결한 AI도 읽기만 된다.
- **기여도 보고서** (팀 화면 → "기여도 보고서"): 표, 멤버별 요약 문장, **날짜별 활동 기록**.
  선생님은 표에서 빠지고, AI가 한 일은 "(AI)"로 따로 적힌다.
  - "인쇄 / PDF로 저장" 버튼: 브라우저 인쇄 창에서 PDF로 저장할 수 있다.
  - "CSV(엑셀)로 받기": 엑셀에서 한글이 깨지지 않게 저장. `=`로 시작하는 이름 등은 수식으로 실행되지 않게 막는다.

## 실행하기

Node.js **22.13 이상**이 필요하다 (내장 SQLite인 `node:sqlite` 사용, 별도 DB 설치 없음).

```bash
npm install
```

```bash
npm run dev
```

브라우저에서 http://localhost:3000 을 연다. 실제로 쓸 때는:

```bash
npm run build
```

```bash
npm start
```

데이터는 `data/` 폴더에 저장된다 (`data/app.db`, 업로드 파일은 `data/uploads/`). 지우면 초기화된다.

## 구조

```
app/
  actions.ts              회원가입·로그인·팀 생성·참여 (Server Actions)
  login, signup, teams/   페이지
  teams/[id]/page.tsx     팀 워크스페이스 (채팅 + 자료실 + 멤버 + 활동 기록)
  api/teams/[id]/messages 채팅 조회/전송
  api/teams/[id]/stream   실시간 이벤트 (SSE)
  api/teams/[id]/files    파일 목록/업로드
  api/files/[fileId]      파일 다운로드/삭제
  docs/[docId]/page.tsx   문서 편집 화면
  api/docs/[docId]        문서 상태 조회 / 편집 보내기
  api/docs/[docId]/comments 댓글 조회/작성/해결
  api/docs/[docId]/suggestions AI 수정 제안 조회/올리기/수락·거절
  api/mcp                 MCP 서버 (각자의 AI가 연결하는 곳)
  settings/               내 AI 연결 (토큰 관리)
  teams/[id]/contrib      기여도 보고서 (인쇄용)
  api/teams/[id]/report   기여도 보고서 CSV
components/               클라이언트 컴포넌트 (Chat, FilePanel, DocEditor, Comments, Suggestions, AiPanel 등)
CLAUDE.md                 작업 규칙 (디자인 금지: 기능만, 브라우저 기본 모양)
lib/
  db.ts                   SQLite 스키마와 헬퍼
  auth.ts                 비밀번호 해시, 세션
  teams.ts, files.ts, messages.ts
  docs.ts                 문서(Yjs) 저장, 편집 적용, 글자 수 기록
  textDiff.ts             textarea ↔ Yjs 맞추기 (바뀐 구간 찾기, 커서 옮기기)
  collab.ts               사람과 AI가 같이 쓰는 작업 (채팅, 댓글, 수정 제안)
  contrib.ts              기여도 계산 (표, 요약 문장, 날짜별 활동)
  tokens.ts               MCP용 개인 토큰
  events.ts               팀별 실시간 이벤트 버스
```

## 알아둘 점

- 실시간 이벤트는 서버 프로세스 하나 안에서만 전달된다. 서버를 여러 대로 늘리려면
  `lib/events.ts`를 Redis나 Supabase Realtime 같은 것으로 바꿔야 한다.
- 문서는 지금 제목 바꾸기·삭제가 없다. 편집 내역(되돌리기용 버전 기록)도 아직 없다.
- 업로드한 파일은 항상 "다운로드"로만 내려준다 (브라우저에서 열리지 않게 해서 악성 HTML 실행을 막음).
- 학생 개인정보가 들어갈 수 있으니 실제 배포할 때는 HTTPS를 쓴다 (HTTPS면 쿠키에 Secure가 자동으로 붙음).

## 다음 단계

1. ~~로그인, 팀, 파일, 채팅~~ ✅
2. ~~공동 문서 편집, 댓글, 멤버별 기여도 요약~~ ✅
3. ~~AI 연결: MCP 서버, 각자 키로 쓰는 내장 AI, 제안 → 사람이 승인~~ ✅
4. ~~선생님 보기 전용 화면, 기여 보고서 내보내기~~ ✅


## 결제·운영 설정 (환경 변수)

| 변수 | 뜻 |
|---|---|
| `TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY` | 토스페이먼츠 키. 없으면 공개 테스트 키로 돌아서 실제 돈이 나가지 않는다 |
| `ANTHROPIC_API_KEY` | 있으면 모둠 패스 모둠은 API 키 없이 AI를 쓴다 (모둠당 하루 40번) |
| `DATA_DIR` | DB·파일 저장 위치. Render는 유료 디스크를 붙이고 `/var/data`로 |
| `BIZ_NAME`, `BIZ_OWNER`, `BIZ_REG_NO`, `BIZ_MAIL_ORDER_NO`, `BIZ_ADDRESS`, `BIZ_EMAIL`, `BIZ_PHONE` | 아래쪽에 나오는 사업자 정보 (전자상거래법 표시 의무) |

실결제 전에 필요한 것: 사업자등록, 통신판매업 신고, 토스페이먼츠 가맹 계약(미성년자는 법정대리인 동의·명의 필요), 약관·개인정보처리방침·환불 규정 검토.
