// 규칙 결과를 학습 입력으로 내보낸다. 실행: node ai/criteria/dump.mjs > /tmp/rules.json
import { readFileSync } from "node:fs";
import { INQUIRY, itemsOf, isGeneric } from "../../lib/criteria.ts";
const MAP = { attitude: "att", career: "car", team: "team", care: "care", duty: "duty", lead: "lead" };
const rules = (t) => (isGeneric(t) ? ["gen"] : [...new Set(itemsOf(t).map((k) => (INQUIRY.includes(k) ? "inq" : MAP[k])).filter(Boolean))]);
const out = {};
for (const name of ["train", "held"])
  for (const l of readFileSync(new URL(`./data/${name}.txt`, import.meta.url), "utf8").split("\n"))
    if (l.includes(" | ") && !l.startsWith("#")) { const t = l.split(" | ").slice(1).join(" | ").trim(); out[t] = rules(t); }
console.log(JSON.stringify(out));
