"use client";

import { useEffect, useMemo, useState } from "react";
import { analyze, summary } from "@/lib/criteria";
import { genWith, loadModel, type Model } from "@/lib/criteriaModel";

/** 역량 셋과 항목. 공개된 학종 공통 평가요소 기준. onPick: 항목을 누르면 (질문 열기 등) */
export default function CriteriaSummary({ text, kind = "report", onPick }: { text: string; kind?: "report" | "record"; onPick?: (item: string) => void }) {
  const [model, setModel] = useState<Model | null>(null);
  useEffect(() => {
    loadModel().then(setModel);
  }, []);
  const areas = useMemo(() => summary(analyze(text, kind, model ? genWith(model) : undefined)), [text, kind, model]);
  return (
    <section aria-label="평가요소">
      {areas.map((a) => (
        <div key={a.area} className="ui-row">
          <span className="ui-row-title">{a.area}</span>
          <span className="ui-row-end" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {a.items.map((x) => (
              <button
                key={x.item}
                type="button"
                className={`ui-pill${x.state === "missing" ? " is-red" : x.state === "ok" ? " is-ok" : ""}`}
                aria-label={`${x.name} ${x.state === "missing" ? "없음" : x.state === "weak" ? "약함" : x.n ? `${x.n}문장` : "해당 없음"}`}
                onClick={onPick && (() => onPick(x.item))}
                disabled={!onPick}
              >
                {x.name}
                {x.n ? ` ${x.n}` : ""}
              </button>
            ))}
          </span>
        </div>
      ))}
    </section>
  );
}
