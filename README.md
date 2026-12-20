# AI42 워크스페이스

생기부 프로젝트 팀을 위한 협업 공간. 구글 드라이브처럼 자료를 모으고, 팀 채팅으로 소통하고,
누가 무엇을 했는지 기록을 남긴다. 최종 목표는 **팀원 각자의 AI가 같은 작업공간에서 함께 작업**하는 것.

## 지금 되는 것 (1단계)

- **회원가입 / 로그인**: 이메일과 비밀번호 (scrypt 해시, httpOnly 세션 쿠키)
- **팀(프로젝트) 만들기**, **초대 코드**(8자리)로 참여하기
- **팀 채팅**: 실시간 (Server-Sent Events), 대화 기록 저장
- **자료실**: 파일 업로드/다운로드/삭제 (파일당 최대 20MB, 올린 사람이나 팀장만 삭제 가능)
- **활동 기록**: 팀 생성, 참여, 파일 업로드/삭제를 시간순으로 기록 (기여도 보고서의 기반)
- 다른 팀 사람은 팀 페이지, 채팅, 파일에 접근할 수 없음 (404)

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
components/               클라이언트 컴포넌트 (Chat, FilePanel 등)
CLAUDE.md                 작업 규칙 (디자인 금지: 기능만, 브라우저 기본 모양)
lib/
  db.ts                   SQLite 스키마와 헬퍼
  auth.ts                 비밀번호 해시, 세션
  teams.ts, files.ts, messages.ts
  events.ts               팀별 실시간 이벤트 버스
```

## 알아둘 점

- 실시간 이벤트는 서버 프로세스 하나 안에서만 전달된다. 서버를 여러 대로 늘리려면
  `lib/events.ts`를 Redis나 Supabase Realtime 같은 것으로 바꿔야 한다.
- 업로드한 파일은 항상 "다운로드"로만 내려준다 (브라우저에서 열리지 않게 해서 악성 HTML 실행을 막음).
- 학생 개인정보가 들어갈 수 있으니 실제 배포할 때는 HTTPS를 쓴다 (HTTPS면 쿠키에 Secure가 자동으로 붙음).

## 다음 단계

1. ~~로그인, 팀, 파일, 채팅~~ ✅
2. 실시간 공동 문서 편집 (Yjs + Tiptap), 단락별 댓글, 멤버별 기여도 요약
3. AI 연결: 작업공간용 MCP 서버, 각자 API 키로 쓰는 내장 AI, AI 수정은 "제안"으로 올리고 사람이 승인
4. 선생님 보기 전용 화면, 기여 보고서 내보내기
