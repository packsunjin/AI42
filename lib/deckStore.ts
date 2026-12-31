import "server-only";
import { randomInt } from "node:crypto";
import { all, db, get } from "./db";
import { isEdited, patchDeck, readDeck, stamp, type Deck, type Patch } from "./deck";
import { getDoc, type DocRow } from "./docs";
import { publish } from "./events";
import { listMembers } from "./teams";

/** 발표를 만들지 않는 글: 생기부에 옮겨 적는 글 */
export const NO_DECK = ["setuk", "autonomy", "club", "career", "behavior", "selfeval"];

export const deckOfDoc = (docId: number): Deck | null => readDeck(get<{ deck: string }>("SELECT deck FROM docs WHERE id = ?", docId)?.deck ?? "");

const save = (doc: DocRow, deck: Deck, from: string) => {
  db.prepare("UPDATE docs SET deck = ? WHERE id = ?").run(JSON.stringify(deck), doc.id);
  publish(doc.team_id, { type: "deck", docId: doc.id, from });
  return deck;
};
/** 처음 만들기. 그사이 모둠원이 먼저 만들었으면 그것을 쓴다 */
export const makeDeck = (doc: DocRow, deck: Deck, from: string) => deckOfDoc(doc.id) ?? save(doc, deck, from);
export function changeDeck(doc: DocRow, patch: Patch, from: string): Deck | null {
  const now = deckOfDoc(doc.id);
  return now && save(doc, patchDeck(now, patch), from);
}

/** 발표할 사람 이름, 가나다순 */
export const speakers = (teamId: number) => listMembers(teamId).filter((m) => m.role !== "teacher").map((m) => m.name).sort((a, b) => a.localeCompare(b, "ko"));

/** 표지와 끝 장의 이름 목록도 같이: "김민수, 박서준" → "김민서, 박서준". 탈퇴면 목록에서 뺀다 */
const swapName = (t: string, from: string, to: string) =>
  !t.includes(from) ? t : to ? t.split(from).join(to) : t.split(`${from}, `).join("").split(`, ${from}`).join("").split(from).join("");

/** 말할 사람은 이름으로 적혀 있어서, 이름을 바꾸거나 탈퇴하면(to = "") 같이 고친다 */
export function renameSpeaker(userId: number, from: string, to: string) {
  if (!from) return;
  const docs = all<DocRow>("SELECT d.* FROM docs d JOIN team_members m ON m.team_id = d.team_id AND m.user_id = ? WHERE d.deck != ''", userId);
  for (const doc of docs) {
    const deck = deckOfDoc(doc.id);
    if (!deck || !JSON.stringify(deck.slides).includes(from)) continue;
    const slides = deck.slides.map((s) => {
      const t = { ...s, title: swapName(s.title, from, to), lines: s.lines.map((l) => swapName(l, from, to)).filter((l, i) => l || !s.lines[i]), script: swapName(s.script, from, to) };
      return { ...t, who: s.who === from ? to : s.who, base: s.base && !isEdited(s) ? stamp(t) : s.base }; // 이름만 바뀐 장은 고친 장으로 치지 않는다
    });
    save(doc, { ...deck, slides }, "");
  }
}

/* ---------- 넘기기 (리모컨과 화면이 같이 본다) ---------- */

type Show = { n: number; at: number | null };
const g = globalThis as unknown as { __shows?: Map<number, Show> };
const shows = (g.__shows ??= new Map());

export function showOf(docId: number) {
  const s = shows.get(docId) ?? { n: 0, at: null };
  return { n: s.n, ms: s.at === null ? null : Date.now() - s.at };
}

/** n: 몇째 장(0부터), run: true 는 시간 재기 시작, false 는 처음으로 */
export function moveShow(doc: DocRow, x: { n?: unknown; run?: unknown }, from: string) {
  const s = shows.get(doc.id) ?? { n: 0, at: null };
  const n = Number(x.n);
  if (Number.isInteger(n) && n >= 0 && n < 60) {
    if (s.at === null && s.n === 0 && n === 1) s.at = Date.now(); // 첫 장을 넘기면 시작한 것으로 본다
    s.n = n;
  }
  if (x.run === true) s.at = Date.now();
  if (x.run === false) s.at = null;
  shows.set(doc.id, s);
  const now = showOf(doc.id);
  publish(doc.team_id, { type: "show", docId: doc.id, ...now, from });
  return now;
}

/* ---------- 로그인하지 않은 교실 컴퓨터에 띄우기 ---------- */

const HOURS = 3;

export function openCode(docId: number, userId: number): { code: string; until: string } {
  const now = new Date().toISOString();
  db.prepare("DELETE FROM shows WHERE expires_at < ?").run(now);
  const old = get<{ code: string; expires_at: string }>("SELECT code, expires_at FROM shows WHERE doc_id = ? AND expires_at > ?", docId, new Date(Date.now() + 3600_000).toISOString());
  if (old) return { code: old.code, until: old.expires_at };
  const until = new Date(Date.now() + HOURS * 3600_000).toISOString();
  for (;;) {
    const code = String(randomInt(100000, 1000000));
    if (db.prepare("INSERT OR IGNORE INTO shows (code, doc_id, user_id, expires_at) VALUES (?, ?, ?, ?)").run(code, docId, userId, until).changes) return { code, until };
  }
}

export function docOfCode(code: string): DocRow | undefined {
  const row = /^\d{6}$/.test(code) ? get<{ doc_id: number }>("SELECT doc_id FROM shows WHERE code = ? AND expires_at > ?", code, new Date().toISOString()) : undefined;
  return row && getDoc(row.doc_id);
}
export const closeCode = (docId: number) => db.prepare("DELETE FROM shows WHERE doc_id = ?").run(docId);

/** 화면에 띄울 것만. 대본과 이름표는 교실 컴퓨터로 보내지 않는다 */
export const publicDeck = (deck: Deck): Deck => ({ ...deck, cut: [], slides: deck.slides.map((s) => ({ ...s, base: "", script: "", who: "" })) });
