import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

// DATA_DIR 환경변수로 저장 위치를 바꿀 수 있다 (예: Render 영구 디스크 /var/data)
export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

const SCHEMA = `
PRAGMA busy_timeout = 5000;
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teams (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  invite_code TEXT NOT NULL UNIQUE,
  owner_id    INTEGER NOT NULL REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS team_members (
  team_id   INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      TEXT NOT NULL DEFAULT 'member',  -- 'owner' | 'member' | 'teacher'(읽기 전용)
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (team_id, user_id)
);

CREATE TABLE IF NOT EXISTS files (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id     INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  uploader_id INTEGER NOT NULL REFERENCES users(id),
  name        TEXT NOT NULL,
  mime        TEXT NOT NULL,
  size        INTEGER NOT NULL,
  stored_name TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id    INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  body       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS messages_team ON messages(team_id, id);

-- 기여도 타임라인: 누가 언제 무엇을 했는지 (2단계 기여 보고서의 기반)
CREATE TABLE IF NOT EXISTS activity (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id    INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  kind       TEXT NOT NULL,   -- 'team.create' | 'team.join' | 'file.upload' | 'file.delete' | 'doc.create' | 'comment'
  detail     TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS activity_team ON activity(team_id, id);

-- 공동 문서. state = Yjs 문서 전체 상태(바이너리)
CREATE TABLE IF NOT EXISTS docs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id    INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  creator_id INTEGER NOT NULL REFERENCES users(id),
  state      BLOB,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 누가 문서에 몇 글자를 넣고 지웠는지 (기여도 계산용)
CREATE TABLE IF NOT EXISTS doc_edits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id     INTEGER NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  inserted   INTEGER NOT NULL,
  deleted    INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS doc_edits_doc ON doc_edits(doc_id);

CREATE TABLE IF NOT EXISTS comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id     INTEGER NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  quote      TEXT NOT NULL DEFAULT '',  -- 댓글이 가리키는 문서 속 문장 (선택)
  body       TEXT NOT NULL,
  resolved   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- AI가 낸 수정 제안. 사람이 수락해야 문서에 들어간다.
-- find = 바꿀 원래 글 (문서에 정확히 한 번 있어야 함, 비어 있으면 문서 끝에 덧붙임)
CREATE TABLE IF NOT EXISTS suggestions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id     INTEGER NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id),  -- 누구의 AI가 냈는지
  find       TEXT NOT NULL,
  replace    TEXT NOT NULL,
  reason     TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'pending',        -- 'pending' | 'accepted' | 'rejected'
  decided_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 내 AI를 MCP로 연결할 때 쓰는 개인 토큰 (원문은 저장하지 않고 해시만)
CREATE TABLE IF NOT EXISTS api_tokens (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT
);

-- 모둠 패스: 팀 단위로 산다. expires_at 까지 유료 기능이 열린다.
CREATE TABLE IF NOT EXISTS passes (
  team_id    INTEGER PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

-- 결제 주문. 금액은 서버가 정하고, 토스 승인 때 다시 맞춰 본다.
CREATE TABLE IF NOT EXISTS orders (
  id          TEXT PRIMARY KEY,               -- 토스 orderId
  team_id     INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  amount      INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending', -- pending | paid | failed | refunded
  payment_key TEXT,
  method      TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at     TEXT
);

-- 서버 AI 사용 횟수 (팀별 하루 한도)
CREATE TABLE IF NOT EXISTS ai_usage (
  team_id INTEGER NOT NULL,
  day     TEXT NOT NULL,
  n       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (team_id, day)
);
`;

/** 예전 DB에 없는 칸을 추가한다 (이미 있으면 그냥 둔다). */
function addColumn(db: DatabaseSync, table: string, column: string, def: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
}

// Keep one connection across Next.js hot reloads in dev.
const g = globalThis as unknown as { __db?: DatabaseSync };

function open(): DatabaseSync {
  // 빌드(next build) 중에는 여러 작업이 동시에 파일 DB를 열다 부딪치므로 메모리 DB를 쓴다.
  if (process.env.NEXT_PHASE === "phase-production-build") {
    const mem = new DatabaseSync(":memory:");
    mem.exec(SCHEMA);
    return migrate(mem);
  }
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const db = new DatabaseSync(path.join(DATA_DIR, "app.db"));
  db.exec(SCHEMA);
  return migrate(db);
}

function migrate(db: DatabaseSync): DatabaseSync {
  // via_ai = 1 이면 사람이 아니라 그 사람의 AI가 한 것
  addColumn(db, "messages", "via_ai", "INTEGER NOT NULL DEFAULT 0");
  addColumn(db, "comments", "via_ai", "INTEGER NOT NULL DEFAULT 0");
  addColumn(db, "doc_edits", "via_ai", "INTEGER NOT NULL DEFAULT 0");
  // 선생님 초대 코드 (이 코드로 들어오면 읽기만 할 수 있는 'teacher' 역할)
  addColumn(db, "teams", "teacher_code", "TEXT");
  // 문서 종류 (lib/templates.ts)
  addColumn(db, "docs", "kind", "TEXT NOT NULL DEFAULT 'free'");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS teams_teacher_code ON teams(teacher_code)");
  // AI 활용 내역: 무엇을 부탁했고 어떤 AI였는지
  addColumn(db, "suggestions", "request", "TEXT NOT NULL DEFAULT ''");
  addColumn(db, "suggestions", "via", "TEXT NOT NULL DEFAULT ''");
  // 내 진로 (키워드 우주 가운데 뜨는 별)
  addColumn(db, "users", "career", "TEXT NOT NULL DEFAULT ''");
  // Yjs 편집기 번호 → 사람. 어떤 글자를 누가 썼는지 알아내는 데 쓴다.
  db.exec(`CREATE TABLE IF NOT EXISTS doc_clients (
    doc_id  INTEGER NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    client  INTEGER NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id),
    PRIMARY KEY (doc_id, client)
  )`);
  // 빈 곳 찾기: 어떤 질문에 답해서 어떤 문장을 넣었는지. ai = 1 이면 답을 AI가 문장으로 이은 것
  db.exec(`CREATE TABLE IF NOT EXISTS doc_answers (
    id         INTEGER PRIMARY KEY,
    doc_id     INTEGER NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    question   TEXT NOT NULL,
    text       TEXT NOT NULL,
    ai         INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  // 수업 모드: 선생님이 만든 수업(학급)에 모둠을 연결하고, 수업 시간을 기록한다
  db.exec(`CREATE TABLE IF NOT EXISTS classes (
    id         INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    teacher_id INTEGER NOT NULL REFERENCES users(id),
    code       TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS class_sessions (
    id         INTEGER PRIMARY KEY,
    class_id   INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    ended_at   TEXT
  )`);
  addColumn(db, "teams", "class_id", "INTEGER");
  // 공유 링크 (키워드 우주, 별자리만), 추천 코드
  addColumn(db, "docs", "share_token", "TEXT");
  addColumn(db, "teams", "share_token", "TEXT");
  // 완성본의 제목, 이름, 글꼴 (lib/paper.ts 의 Cover 를 JSON 으로)
  addColumn(db, "docs", "cover", "TEXT NOT NULL DEFAULT ''");
  // 발표 (lib/deck.ts 의 Deck 을 JSON 으로), 교실 컴퓨터에 띄울 때 쓰는 숫자
  addColumn(db, "docs", "deck", "TEXT NOT NULL DEFAULT ''");
  db.exec(`CREATE TABLE IF NOT EXISTS shows (
    code       TEXT PRIMARY KEY,
    doc_id     INTEGER NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    expires_at TEXT NOT NULL
  )`);
  // 다른 AI에게 받아 넣은 글 (lib/draft.ts). chars, cut: 넣고 지운 글자 수. places: 들어간 칸, added: 학생에게 물은 것
  db.exec(`CREATE TABLE IF NOT EXISTS ai_drafts (
    id         INTEGER PRIMARY KEY,
    doc_id     INTEGER NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    user_id    INTEGER NOT NULL REFERENCES users(id),
    via        TEXT NOT NULL,
    job        TEXT NOT NULL,
    request    TEXT NOT NULL,
    chars      INTEGER NOT NULL,
    cut        INTEGER NOT NULL,
    places     TEXT NOT NULL,
    added      TEXT NOT NULL,
    version_id INTEGER NOT NULL,
    undone     INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  // 질문 연습 (lib/viva.ts). 답은 쓴 사람만 본다
  db.exec(`CREATE TABLE IF NOT EXISTS drills (
    doc_id   INTEGER NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    user_id  INTEGER NOT NULL REFERENCES users(id),
    qid      TEXT NOT NULL,
    question TEXT NOT NULL,
    answer   TEXT NOT NULL,
    ok       INTEGER NOT NULL,
    seconds  INTEGER NOT NULL,
    tries    INTEGER NOT NULL DEFAULT 1,
    at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (doc_id, user_id, qid)
  )`);
  addColumn(db, "teams", "ref_code", "TEXT");
  addColumn(db, "teams", "referred_by", "INTEGER");
  addColumn(db, "orders", "ref_team_id", "INTEGER");
  // 환불: 모둠 패스 기능을 처음 쓴 때(전액 환불인지 가른다), 돌려준 금액과 때, 영수증
  addColumn(db, "orders", "used_at", "TEXT");
  addColumn(db, "orders", "refunded", "INTEGER NOT NULL DEFAULT 0");
  addColumn(db, "orders", "refunded_at", "TEXT");
  addColumn(db, "orders", "receipt", "TEXT NOT NULL DEFAULT ''");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS teams_ref_code ON teams(ref_code)");
  // 버전 기록: 10분에 한 번(또는 직접 저장할 때) 문서 글을 통째로 남긴다
  db.exec(`CREATE TABLE IF NOT EXISTS doc_versions (
    id         INTEGER PRIMARY KEY,
    doc_id     INTEGER NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id),
    text       TEXT NOT NULL,
    label      TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.exec("CREATE INDEX IF NOT EXISTS doc_versions_doc ON doc_versions(doc_id, id)");
  // 지운 문서는 숨기기만 한다 (쓴 사람의 기여 기록은 남는다)
  addColumn(db, "docs", "deleted_at", "TEXT");
  // 할 일 (역할 분담, 마감)
  db.exec(`CREATE TABLE IF NOT EXISTS tasks (
    id          INTEGER PRIMARY KEY,
    team_id     INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    assignee_id INTEGER REFERENCES users(id),
    due         TEXT,
    done        INTEGER NOT NULL DEFAULT 0,
    created_by  INTEGER NOT NULL REFERENCES users(id),
    done_by     INTEGER REFERENCES users(id),
    done_at     TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  addColumn(db, "sessions", "shared", "INTEGER NOT NULL DEFAULT 0"); // 1 이면 같이 쓰는 컴퓨터에서 한 로그인
  addColumn(db, "tasks", "seen_by", "INTEGER"); // 끝낸 일을 봤다고 확인해 준 모둠원
  addColumn(db, "docs", "due", "TEXT"); // 내는 날
  addColumn(db, "docs", "rubric", "TEXT NOT NULL DEFAULT ''"); // 붙여 넣은 채점 기준표 (lib/rubric.ts)
  addColumn(db, "docs", "guide", "TEXT NOT NULL DEFAULT ''"); // 받은 양식의 칸마다 안내 (JSON, lib/formFit.ts)
  addColumn(db, "tasks", "msg_id", "INTEGER"); // 채팅에서 뽑은 할 일이면 그 채팅 (lib/chatTask.ts)
  addColumn(db, "tasks", "done_msg", "INTEGER"); // 채팅에서 끝냈다고 했으면 그 채팅
  // 알림 (lib/notify.ts). dedup: 같은 알림을 두 번 만들지 않기 위한 키
  db.exec(`CREATE TABLE IF NOT EXISTS notifications (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    team_id    INTEGER REFERENCES teams(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL,
    body       TEXT NOT NULL,
    link       TEXT NOT NULL DEFAULT '',
    dedup      TEXT UNIQUE,
    read_at    TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.exec("CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, id)");
  // 폰 알림을 받을 기기 (lib/push.ts). 로그아웃해서 로그인이 지워지면 같이 지워진다
  db.exec(`CREATE TABLE IF NOT EXISTS push_subs (
    endpoint   TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session    TEXT REFERENCES sessions(token) ON DELETE CASCADE,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.exec("CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs(user_id)");
  db.exec("CREATE TABLE IF NOT EXISTS app_keys (name TEXT PRIMARY KEY, value TEXT NOT NULL)"); // 서버 열쇠 (폰 알림)
  // 서로 평가 (lib/peer.ts). a, b, c: 맡은 일, 같이 하기, 글·자료 (1~3)
  db.exec(`CREATE TABLE IF NOT EXISTS peer_reviews (
    team_id    INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    from_id    INTEGER NOT NULL REFERENCES users(id),
    to_id      INTEGER NOT NULL REFERENCES users(id),
    a          INTEGER NOT NULL,
    b          INTEGER NOT NULL,
    c          INTEGER NOT NULL,
    note       TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (team_id, from_id, to_id)
  )`);
  addColumn(db, "users", "cal_token", "TEXT"); // 폰 달력 주소의 열쇠 (lib/cal.ts)
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_cal_token ON users(cal_token)");
  // 모일 시간 (lib/meet.ts). slot: "2026-12-28T14" = 그날 오후 2시~3시 (한국 시간)
  db.exec(`CREATE TABLE IF NOT EXISTS meet_free (
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id),
    slot    TEXT NOT NULL,
    PRIMARY KEY (team_id, user_id, slot)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS meets (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id    INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    day        TEXT NOT NULL,
    from_h     INTEGER NOT NULL,
    to_h       INTEGER NOT NULL,
    place      TEXT NOT NULL DEFAULT '',
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.exec("CREATE INDEX IF NOT EXISTS meets_team ON meets(team_id, day)");
  // 글자리 AI 학습 (lib/learn.ts). 동의한 사람 것만. 표본에는 사람·모둠·문서 번호 없이 가명 열쇠(pkey)만
  db.exec(`CREATE TABLE IF NOT EXISTS learn_consent (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    on_     INTEGER NOT NULL,
    version TEXT NOT NULL,
    at      TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS learn_samples (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    pkey       TEXT NOT NULL,
    kind       TEXT NOT NULL,
    data       TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.exec("CREATE INDEX IF NOT EXISTS learn_samples_pkey ON learn_samples(pkey, created_at)");
  return db;
}

export const db: DatabaseSync = g.__db ?? (g.__db = open());

export function logActivity(teamId: number, userId: number, kind: string, detail = "") {
  db.prepare("INSERT INTO activity (team_id, user_id, kind, detail) VALUES (?, ?, ?, ?)").run(
    teamId,
    userId,
    kind,
    detail,
  );
}

/*
 * node:sqlite returns null-prototype rows, which React refuses to pass to Client Components.
 * Always read through these helpers so callers get plain objects.
 */
type Param = string | number | bigint | null | Uint8Array;

export function all<T>(sql: string, ...params: Param[]): T[] {
  return db.prepare(sql).all(...params).map((r) => ({ ...r }) as T);
}

export function get<T>(sql: string, ...params: Param[]): T | undefined {
  const r = db.prepare(sql).get(...params);
  return r ? ({ ...r } as T) : undefined;
}

// ── 실험 일지 (참고문헌·실험 일지 묶음). 문서마다 한 줄 메모, 수치, 사진. lib/labLog.ts ──
db.exec(`CREATE TABLE IF NOT EXISTS lab_notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id     INTEGER NOT NULL,
  user_id    INTEGER NOT NULL,
  at         TEXT NOT NULL,
  memo       TEXT NOT NULL DEFAULT '',
  value      TEXT NOT NULL DEFAULT '',
  unit       TEXT NOT NULL DEFAULT '',
  photo      TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS lab_notes_doc ON lab_notes(doc_id, at)");

// ── 일정 짜기 (lib/schedule.ts). 일정으로 넣은 할 일이면 그 문서. 두 번 넣지 않으려고 ──
addColumn(db, "tasks", "plan_doc", "INTEGER");

// ── 면접 준비 (lib/interview.ts). 질문마다 내 답과 표시 (자신 있음 ok / 다시 보기 again) ──
db.exec(`CREATE TABLE IF NOT EXISTS interview_answers (
  user_id  INTEGER NOT NULL,
  qid      TEXT NOT NULL,
  question TEXT NOT NULL,
  answer   TEXT NOT NULL DEFAULT '',
  mark     TEXT NOT NULL DEFAULT '',
  seconds  INTEGER NOT NULL DEFAULT 0,
  tries    INTEGER NOT NULL DEFAULT 1,
  at       TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, qid)
)`);

// ── 폰으로 실험 (실험 일지: 3번 재기, 끊겼을 때 모아 보내기). lib/labLog.ts, lib/measure.ts ──
addColumn(db, "lab_notes", "trials", "TEXT NOT NULL DEFAULT ''"); // 여러 번 잰 값 "1.2,1.4,1.3" (value 는 그 평균)
addColumn(db, "lab_notes", "ckey", "TEXT NOT NULL DEFAULT ''"); // 화면이 붙인 표 (다시 보내도 한 줄만)
// ── 폰으로 실험 끝 ──

// ── 발표 준비: 청중 질문 (lib/talkStore.ts). 친구가 발표 장마다 남기는 질문과 발표자의 답 ──
db.exec(`CREATE TABLE IF NOT EXISTS talk_questions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id      INTEGER NOT NULL,
  slide_id    TEXT NOT NULL,
  slide_title TEXT NOT NULL DEFAULT '',
  user_id     INTEGER NOT NULL,
  text        TEXT NOT NULL,
  answer      TEXT NOT NULL DEFAULT '',
  answered_by INTEGER,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS talk_questions_doc ON talk_questions(doc_id, created_at)");
// ── 발표 준비 끝 ──

// ── 같이 쓰기 (lib/sectionClaimDb.ts, lib/history.ts). 칸 맡기, 칸마다 고친 기록 ──
db.exec(`CREATE TABLE IF NOT EXISTS section_claims (
  doc_id  INTEGER NOT NULL,
  cell    TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  at      TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (doc_id, cell)
)`);
db.exec(`CREATE TABLE IF NOT EXISTS section_history (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id  INTEGER NOT NULL,
  cell    TEXT NOT NULL,
  user_id INTEGER,
  text    TEXT NOT NULL,
  label   TEXT NOT NULL DEFAULT '',
  at      TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS section_history_doc ON section_history(doc_id, cell, id)");

// ── 모둠 회의록 (lib/meeting.ts). attend: 참석한 사람 id "3,5". 할 일 줄로 만든 할 일은 tasks.meeting_id ──
db.exec(`CREATE TABLE IF NOT EXISTS meetings (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id    INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,
  attend     TEXT NOT NULL DEFAULT '',
  decided    TEXT NOT NULL DEFAULT '',
  todo       TEXT NOT NULL DEFAULT '',
  next_day   TEXT NOT NULL DEFAULT '',
  next_what  TEXT NOT NULL DEFAULT '',
  created_by INTEGER NOT NULL,
  updated_by INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS meetings_team ON meetings(team_id, day)");
addColumn(db, "tasks", "meeting_id", "INTEGER");
// ── 모둠 회의록 끝 ──

// ── 독서 기록 (lib/reading.ts). 탐구로 읽은 책: 핵심 문장, 생긴 질문, 이어 쓴 보고서 (동기/근거) ──
db.exec(`CREATE TABLE IF NOT EXISTS books (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,
  title      TEXT NOT NULL,
  author     TEXT NOT NULL DEFAULT '',
  quote      TEXT NOT NULL DEFAULT '',
  question   TEXT NOT NULL DEFAULT '',
  doc_id     INTEGER,
  role       TEXT NOT NULL DEFAULT '',
  read_on    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS books_user ON books(user_id, id)");
// ── 독서 기록 끝 ──

// ── 수행평가 달력 (lib/calendar.ts). 학생이 적은 시험 기간 ──
db.exec(`CREATE TABLE IF NOT EXISTS exam_periods (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,
  name       TEXT NOT NULL DEFAULT '시험 기간',
  start_day  TEXT NOT NULL,
  end_day    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS exam_periods_user ON exam_periods(user_id, start_day)");
// ── 수행평가 달력 끝 ──

// ── 피드백 반영 (lib/feedbackTrack.ts). 댓글마다: 처음 본 때 그 자리 글(before), 반영함 done / 안 할래요 skip + 이유 ──
db.exec(`CREATE TABLE IF NOT EXISTS feedback_track (
  comment_id INTEGER PRIMARY KEY,
  doc_id     INTEGER NOT NULL,
  before     TEXT NOT NULL DEFAULT '',
  state      TEXT NOT NULL DEFAULT '',
  reason     TEXT NOT NULL DEFAULT '',
  decided_by INTEGER,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS feedback_track_doc ON feedback_track(doc_id)");
// ── 피드백 반영 끝 ──

// ── 후속 탐구 잇기 (lib/followUp.ts). 이어서 만든 보고서가 가리키는 앞 보고서 ──
addColumn(db, "docs", "prev_doc_id", "INTEGER");
// ── 후속 탐구 잇기 끝 ──

// ── 창체 기록 (lib/activity.ts). 자율·자치, 동아리, 진로활동에서 한 일 (특기사항 재료) ──
db.exec(`CREATE TABLE IF NOT EXISTS activities (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,
  day        TEXT NOT NULL,
  area       TEXT NOT NULL,
  what       TEXT NOT NULL,
  role       TEXT NOT NULL DEFAULT '',
  learned    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS activities_user ON activities(user_id, day)");
// ── 창체 기록 끝 ──

// ── 면접 꼬리 질문 (lib/drillStore.ts). 내 보고서 문장마다 꼬리 질문에 한 답. 고치지 않고 늘 새 줄 ──
db.exec(`CREATE TABLE IF NOT EXISTS interview_drills (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,
  doc_id     INTEGER NOT NULL,
  sid        TEXT NOT NULL,
  step       TEXT NOT NULL,
  question   TEXT NOT NULL,
  line       TEXT NOT NULL DEFAULT '',
  answer     TEXT NOT NULL DEFAULT '',
  grounded   INTEGER NOT NULL DEFAULT 0,
  hits       TEXT NOT NULL DEFAULT '',
  seconds    INTEGER NOT NULL DEFAULT 0,
  voice      INTEGER NOT NULL DEFAULT 0,
  at         TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS interview_drills_user ON interview_drills(user_id, sid, step)");
// ── 면접 꼬리 질문 끝 ──

// ── 모둠 역할 나누기 (lib/roleSplit.ts). 칸마다 누구에게 맡기자고 제안했는지. state: wait 기다림, ok 맡음, no 다른 칸 원함 ──
db.exec(`CREATE TABLE IF NOT EXISTS role_offers (
  doc_id  INTEGER NOT NULL,
  cell    TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  by_id   INTEGER NOT NULL,
  state   TEXT NOT NULL DEFAULT 'wait',
  at      TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (doc_id, cell)
)`);
// ── 모둠 역할 나누기 끝 ──

// ── 제출본 (lib/submission.ts). 낸 때의 글을 그대로 얼려 둔다. 다시 내면 새 줄 (지우지 않음) ──
db.exec(`CREATE TABLE IF NOT EXISTS doc_submissions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id     INTEGER NOT NULL,
  user_id    INTEGER,
  text       TEXT NOT NULL,
  state      TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS doc_submissions_doc ON doc_submissions(doc_id, id)");
// ── 제출본 끝 ──

// ── 학교 이름과 학년 끝내기 (lib/school.ts). 학교: 수업(선생님이 적음)과 학생 설정 (둘 다 선택). 끝낸 모둠은 읽기만 ──
addColumn(db, "classes", "school", "TEXT NOT NULL DEFAULT ''");
addColumn(db, "users", "school", "TEXT NOT NULL DEFAULT ''");
addColumn(db, "teams", "archived_at", "TEXT");
// ── 학교 이름과 학년 끝내기 끝 ──

// ── 채팅으로 회의록 (lib/minutes.ts). 고른 때의 채팅에서 모은 글을 모둠이 고쳐 저장한다. day 는 한국 날짜, from_at/to_at 은 모은 범위 (UTC) ──
db.exec(`CREATE TABLE IF NOT EXISTS team_minutes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id    INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,
  body       TEXT NOT NULL,
  from_at    TEXT NOT NULL DEFAULT '',
  to_at      TEXT NOT NULL DEFAULT '',
  created_by INTEGER NOT NULL REFERENCES users(id),
  updated_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
db.exec("CREATE INDEX IF NOT EXISTS team_minutes_team ON team_minutes(team_id, day)");
// ── 채팅으로 회의록 끝 ──

// ── 세특 반 전체 내보내기 (lib/seteukExport.ts). 선생님이 적는 학생 번호 (수업마다) ──
db.exec(`CREATE TABLE IF NOT EXISTS class_numbers (
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  no       INTEGER NOT NULL,
  PRIMARY KEY (class_id, user_id)
)`);
// ── 세특 반 전체 내보내기 끝 ──

// ── BE r24: 학년 끝 수업 보관 (classes.archived_at). 보관한 수업은 목록 아래에 접고, 수업 시작을 막는다 ──
addColumn(db, "classes", "archived_at", "TEXT");
// ── BE r24 끝 ──
