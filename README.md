# AI42 워크스페이스

생기부 프로젝트 팀을 위한 협업 공간. 구글 드라이브처럼 자료를 모으고, 팀 채팅으로 소통하고,
누가 무엇을 했는지 기록을 남긴다. 최종 목표는 **팀원 각자의 AI가 같은 작업공간에서 함께 작업**하는 것.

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
  teams/[id]/contrib      기여도 요약
components/               클라이언트 컴포넌트 (Chat, FilePanel, DocEditor, Comments, Suggestions, AiPanel 등)
CLAUDE.md                 작업 규칙 (디자인 금지: 기능만, 브라우저 기본 모양)
lib/
  db.ts                   SQLite 스키마와 헬퍼
  auth.ts                 비밀번호 해시, 세션
  teams.ts, files.ts, messages.ts
  docs.ts                 문서(Yjs) 저장, 편집 적용, 글자 수 기록
  textDiff.ts             textarea ↔ Yjs 맞추기 (바뀐 구간 찾기, 커서 옮기기)
  collab.ts               사람과 AI가 같이 쓰는 작업 (채팅, 댓글, 수정 제안)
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
4. 선생님 보기 전용 화면, 기여 보고서 내보내기
