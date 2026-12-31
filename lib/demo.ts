import "server-only";
import { randomBytes } from "node:crypto";
import * as Y from "yjs";
import { all, db, get } from "./db";
import { applyEdit, docState, docText, initDoc } from "./docs";
import { kindOf } from "./templates";
import { DEMO_EMAIL, DEMO_PREFIX } from "./auth";

/*
 * 가입 없이 둘러보기. 지어낸 모둠 하나를 서버가 켜질 때(처음 /demo 를 열 때) 새로 만든다.
 * 모둠원은 비밀번호가 없는 시스템 사람들이고, 둘러보는 사람(DEMO_EMAIL)은 이 모둠의 'teacher' 라서 읽기만 한다 (lib/teams.ts roleIn).
 * 초대 코드는 소문자라 누가 쳐도 맞지 않는다 (teamByCode 는 대문자로 바꿔 찾는다). 그래서 진짜 사람이 이 모둠에 들어올 수 없다.
 */

const TEAM = "생명과학 탐구 2모둠";
const PEOPLE: [string, string][] = [
  ["김민수", "생명공학 연구원"],
  ["이서연", "의사"],
  ["박지훈", "환경공학자"],
  ["최유나", "약사"],
];
const email = (i: number) => `demo-${i + 1}@demo`; // 가입에서 받지 않는 주소 (lib/auth.ts DEMO_EMAIL)

/** [칸 제목의 앞부분, 쓴 사람 번호, 글] */
const CELLS: [string, number, string][] = [
  ["과목과 단원", 0, "생명과학Ⅰ, 세포와 물질대사의 효소 단원. 효소는 단백질이라 열에 약하다는 설명을 듣고, 몇 ℃부터 약해지는지 직접 재 보고 싶었다."],
  ["탐구 질문", 1, "감자 카탈레이스는 몇 ℃에서 과산화수소를 가장 빨리 분해할까?"],
  ["왜 궁금했나", 0, "교과서에는 사람 효소의 최적 온도가 35~40℃라고 나온다. 식물 효소도 같은지, 데친 감자는 정말 반응하지 않는지 궁금했다."],
  ["탐구 방법과 역할", 2, "감자 조각 2g을 10, 20, 30, 40, 50, 60℃ 물에 5분 담근 뒤 3% 과산화수소 10mL에 넣고, 30초 동안 생긴 거품 높이를 눈금 실린더로 쟀다. 온도마다 3번씩 반복했다. 실험 설계는 박지훈, 측정은 이서연과 최유나, 기록과 그래프는 김민수가 맡았다."],
  ["알아낸 것", 3, "거품 높이 평균은 10℃ 12mm, 20℃ 21mm, 30℃ 34mm, 40℃ 38mm, 50℃ 19mm, 60℃ 4mm였다. 40℃에서 가장 높았고 50℃부터 크게 줄었다."],
  ["내 생각과 해석", 1, "40℃ 근처가 최적 온도이고, 50℃ 이상에서는 단백질 구조가 바뀌어 활성을 잃은 것으로 보인다. 30℃와 40℃의 차이가 4mm로 작아서 최적 온도는 35~45℃ 사이라고 좁혀 말하는 것이 정확하다."],
  ["한계와 더 해 볼 것", 2, "거품 높이를 눈으로 읽어 오차가 컸다. 다음에는 35℃와 45℃를 더 넣고, 산소 센서로 기체 양을 재 보고 싶다. pH를 바꿨을 때도 비교할 계획이다."],
  ["진로와의 연결", 3, "효소가 온도에 민감하다는 것을 보고 약을 정해진 온도에 보관하는 까닭을 알게 됐다. 바이오 의약품의 보관 기준을 더 찾아보고 싶다."],
  ["참고 자료", 0, "생명과학Ⅰ 교과서 효소 단원 (2026년 4월 2일 봄), 학교 실험실 안전 수칙 안내문"],
];

/** [쓴 사람, 몇 시간 전, 글] */
const CHAT: [number, number, string][] = [
  [0, 52, "금요일 실험실 예약했어요. 감자랑 과산화수소는 제가 챙길게요"],
  [1, 51, "온도는 10도 간격으로 6개 어때요?"],
  [2, 50, "좋아요. 온도마다 3번씩 하면 시간 맞을 것 같아요"],
  [3, 49, "측정표 만들어서 올릴게요"],
  [1, 26, "40도가 제일 높게 나왔어요. 50도부터 확 줄었어요"],
  [0, 25, "그래프는 오늘 밤까지 정리할게요"],
  [2, 3, "한계 칸에 35도랑 45도 더 해 보자는 거 적어 둘게요"],
];

/** [할 일, 맡은 사람, 며칠 뒤까지, 끝냄] */
const TASKS: [string, number, number, boolean][] = [
  ["실험 재료 챙기기", 0, -2, true],
  ["측정표 만들기", 3, -2, true],
  ["결과 그래프 그리기", 0, 2, false],
  ["한계와 후속 탐구 정리", 2, 3, false],
  ["발표 자료 만들기", 1, 5, false],
];

const g = globalThis as unknown as { __demoTeam?: number };
const day = (n: number) => new Date(Date.now() + n * 86400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
const code = () => "demo-" + randomBytes(6).toString("hex"); // 소문자: 칠 수 있는 코드와 겹치지 않는다

/** 비밀번호 없는 사람 (있으면 그대로) */
function person(mail: string, name: string, career: string): number {
  db.prepare("INSERT INTO users (email, name, password_hash, career) VALUES (?, ?, '', ?) ON CONFLICT(email) DO UPDATE SET name = excluded.name, password_hash = '', career = excluded.career").run(mail, name, career);
  return get<{ id: number }>("SELECT id FROM users WHERE email = ?", mail)!.id;
}

/** 둘러보는 사람의 id */
export const demoUserId = () => person(DEMO_EMAIL, "둘러보기", "생명공학 연구원");

/** 둘러보기 모둠. 서버가 켜진 뒤 처음 부를 때 지우고 새로 만든다 */
export function demoTeam(): number {
  if (g.__demoTeam && get("SELECT 1 FROM teams WHERE id = ?", g.__demoTeam)) return g.__demoTeam;
  const guest = demoUserId();
  const ids = PEOPLE.map(([name, career], i) => person(email(i), name, career));
  // 예전 것 지우기: 이 사람들이 만든 모둠, 둘러보기 로그인
  for (const t of all<{ id: number }>(`SELECT id FROM teams WHERE owner_id IN (${ids.map(() => "?").join(",")})`, ...ids)) db.prepare("DELETE FROM teams WHERE id = ?").run(t.id);
  db.prepare("DELETE FROM sessions WHERE token LIKE ? OR user_id = ?").run(DEMO_PREFIX + "%", guest);
  // 둘러보기 사람들은 이 모둠 말고 어디에도 없어야 한다 (진짜 모둠의 글이 보이지 않게)
  for (const id of [guest, ...ids]) db.prepare("DELETE FROM team_members WHERE user_id = ?").run(id);
  for (const id of [guest, ...ids]) db.prepare("DELETE FROM notifications WHERE user_id = ?").run(id);

  const teamId = Number(
    db.prepare("INSERT INTO teams (name, description, invite_code, teacher_code, ref_code, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now', '-3 days'))")
      .run(TEAM, "효소와 온도 탐구", code(), code(), code(), ids[0]).lastInsertRowid,
  );
  const join = db.prepare("INSERT INTO team_members (team_id, user_id, role, joined_at) VALUES (?, ?, ?, datetime('now', '-3 days'))");
  ids.forEach((id, i) => join.run(teamId, id, i ? "member" : "owner"));
  join.run(teamId, guest, "teacher");
  const act = db.prepare("INSERT INTO activity (team_id, user_id, kind, detail, created_at) VALUES (?, ?, ?, ?, datetime('now', ?))");
  act.run(teamId, ids[0], "team.create", TEAM, "-72 hours");
  ids.slice(1).forEach((id, i) => act.run(teamId, id, "team.join", "", `-${71 - i} hours`));

  // 보고서: 양식을 넣고, 칸마다 그 사람이 쓴 것으로 (기여도, 누가 쓴 글)
  const title = "온도에 따른 감자 효소의 활성";
  const docId = Number(
    db.prepare("INSERT INTO docs (team_id, title, creator_id, kind, due, created_at) VALUES (?, ?, ?, 'inquiry', ?, datetime('now', '-60 hours'))").run(teamId, title, ids[0], day(7)).lastInsertRowid,
  );
  initDoc(docId, kindOf("inquiry").body);
  act.run(teamId, ids[0], "doc.create", title, "-60 hours");
  const copies = new Map<number, Y.Doc>();
  for (const [head, who, text] of CELLS) {
    const mine = copies.get(who) ?? new Y.Doc();
    copies.set(who, mine);
    Y.applyUpdate(mine, docState(docId));
    const body = docText(docId);
    const at = body.indexOf("\n", body.indexOf(head)) + 1;
    if (at <= 0) continue;
    const before = Y.encodeStateVector(mine);
    mine.getText("body").insert(at, text + "\n");
    applyEdit(docId, ids[who], Y.encodeStateAsUpdate(mine, before));
  }
  for (const d of copies.values()) d.destroy();

  const say = db.prepare("INSERT INTO messages (team_id, user_id, body, created_at) VALUES (?, ?, ?, datetime('now', ?))");
  for (const [who, h, body] of CHAT) say.run(teamId, ids[who], body, `-${h} hours`);
  const task = db.prepare("INSERT INTO tasks (team_id, title, assignee_id, due, done, created_by, done_by, done_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? THEN datetime('now', '-30 hours') END, datetime('now', '-48 hours'))");
  for (const [title, who, d, done] of TASKS) task.run(teamId, title, ids[who], day(d), done ? 1 : 0, ids[0], done ? ids[who] : null, done ? 1 : 0);
  return (g.__demoTeam = teamId);
}
