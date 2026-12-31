// 규칙(lib/criteria.ts)과 모델의 정밀도, 재현율. 실행: node ai/criteria/score.mjs [train|held] [--model]
import { readFileSync, existsSync } from "node:fs";
import { INQUIRY, itemsOf, isGeneric } from "../../lib/criteria.ts";

const LABELS = ["inq", "att", "car", "team", "care", "duty", "lead", "gen"];
const MAP = { attitude: "att", career: "car", team: "team", care: "care", duty: "duty", lead: "lead" };
const set = process.argv[2] ?? "held";
const dir = new URL("./data/", import.meta.url);

export const read = (name) =>
  readFileSync(new URL(name + ".txt", dir), "utf8").split("\n").filter((l) => l.includes(" | ") && !l.startsWith("#")).map((l) => {
    const [a, ...b] = l.split(" | ");
    return { gold: new Set(a.trim().split(/\s+/).filter((x) => x !== "-")), text: b.join(" | ").trim() };
  });

const rules = (t, gen = isGeneric(t)) => {
  if (gen) return new Set(["gen"]);
  const out = new Set();
  for (const k of itemsOf(t, false)) out.add(INQUIRY.includes(k) ? "inq" : MAP[k]);
  out.delete(undefined);
  return out;
};

function score(rows, pred) {
  const r = {};
  let tp = 0, fp = 0, fn = 0;
  for (const L of LABELS) {
    let a = 0, b = 0, c = 0;
    for (const x of rows) {
      const p = pred(x.text).has(L), g = x.gold.has(L);
      if (p && g) a++; else if (p) b++; else if (g) c++;
    }
    tp += a; fp += b; fn += c;
    const P = a / (a + b || 1), R = a / (a + c || 1);
    r[L] = { P, R, F: (2 * P * R) / (P + R || 1) };
  }
  const P = tp / (tp + fp || 1), R = tp / (tp + fn || 1);
  r.micro = { P, R, F: (2 * P * R) / (P + R || 1) };
  return r;
}

const show = (name, r) => {
  console.log(name);
  for (const [k, v] of Object.entries(r)) console.log(`  ${k.padEnd(6)} P ${v.P.toFixed(2)}  R ${v.R.toFixed(2)}  F ${v.F.toFixed(2)}`);
};

const rows = read(set);
show(`rules (${set}, ${rows.length})`, score(rows, rules));
if (process.argv.includes("--miss"))
  for (const x of rows) {
    const p = rules(x.text);
    const bad = LABELS.filter((L) => p.has(L) !== x.gold.has(L));
    if (bad.length) console.log(`${[...x.gold].join(" ") || "-"} => ${[...p].join(" ") || "-"} | ${x.text}`);
  }
// 모델: public/ai/criteria-model.json (train.py 가 만든다). 문장 고르기는 모델, 항목은 규칙
const mp = new URL("../../public/ai/criteria-model.json", import.meta.url);
if (process.argv.includes("--model") && existsSync(mp)) {
  const { genWith } = await import("../../lib/criteriaModel.ts");
  const g = genWith(JSON.parse(readFileSync(mp, "utf8")));
  show(`rules + model (${set})`, score(rows, (t) => rules(t, g(t))));
}
