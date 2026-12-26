"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { useRouter } from "next/navigation";
import { listen, streamUrl } from "@/lib/stream";
import { dayLabel, hourLabel, weekday, whenLabel } from "@/lib/when";
import type { FormState } from "@/lib/form";
import type { MeetView } from "@/lib/meet";

const key = (d: string, h: number) => `${d}T${String(h).padStart(2, "0")}`;

/**
 * 모일 시간 표 (lib/meet.ts): 칸을 누르면 그때 된다/안 된다. 마우스는 끌어서 여러 칸, 날짜·시간 글자를 누르면 줄 전체.
 * 칸의 숫자(와 색)는 그때 되는 사람 수. 바꾸면 잠깐 뒤 저장하고, 다른 사람이 바꾸면 실시간으로 따라 바뀐다
 */
export default function MeetGrid({
  teamId,
  me,
  canEdit,
  initial,
  setMeet,
}: {
  teamId: number;
  me: number;
  canEdit: boolean;
  initial: MeetView;
  setMeet: (s: FormState, f: FormData) => Promise<FormState>;
}) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [mine, setMine] = useState(() => new Set(Object.keys(initial.free).filter((k) => initial.free[k].includes(me))));
  const [saved, setSaved] = useState<"" | "saving" | "saved" | "fail">("");
  const [focus, setFocus] = useState<string | null>(null);
  const [state, act, pending] = useActionState(setMeet, undefined);
  const [pick, setPick] = useState(""); // 고른 "모이기 좋은 때". 목록이 바뀌어 없어지면 맨 위 것
  const now = useRef(mine); // 바로 읽는 내 칸 (state 는 다음 그림에서야 바뀐다)
  const paint = useRef<boolean | null>(null); // 마우스로 끌며 칠하는 중: 켜기/끄기
  const pointer = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dirty = useRef(false);
  const url = `/api/teams/${teamId}/meet`;
  const put = (slots: Set<string>) => fetch(url, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ slots: [...slots] }) });

  // 다른 사람이 칸을 바꾸거나 모임을 정하면 다시 받는다 (내 칸은 내 화면 것이 맞다)
  useEffect(
    () =>
      listen(streamUrl(teamId), (ev) => {
        if (ev.type !== "meet" || (ev.by === me && !ev.set)) return;
        fetch(url)
          .then((r) => (r.ok ? r.json() : null))
          .then((v) => v && setView(v))
          .catch(() => {});
        if (ev.set) router.refresh(); // 위쪽 "정한 모임"
      }),
    [teamId, me, url, router],
  );
  // 저장하기 전에 떠나도 보낸다. 탭을 닫거나 앱을 바꾸면 페이지가 멈추므로 브라우저가 대신 보내게 한다 (sendBeacon)
  useEffect(() => {
    const leave = () => {
      if (!dirty.current) return;
      clearTimeout(timer.current);
      const body = new Blob([JSON.stringify({ slots: [...now.current] })], { type: "text/plain" });
      if (navigator.sendBeacon?.(url, body)) dirty.current = false;
    };
    const hide = () => document.visibilityState === "hidden" && leave();
    const up = () => (paint.current = null);
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pointerup", up);
    return () => {
      // 이 화면만 닫힘 (다른 화면으로 옮김): 페이지는 살아 있으니 그냥 보낸다
      if (dirty.current) {
        clearTimeout(timer.current);
        void send(now.current);
      }
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pointerup", up);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- 읽는 것은 모두 ref

  async function send(slots: Set<string>) {
    try {
      const r = await put(slots);
      if (!r.ok) throw new Error();
      if (slots === now.current) dirty.current = false; // 보내는 사이에 또 바꿨으면 그것도 보내야 한다
      setView(await r.json());
      setSaved("saved");
    } catch {
      setSaved("fail");
    }
  }
  const save = (slots: Set<string>) => {
    dirty.current = true;
    setSaved("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => send(slots), 300);
  };
  const past = (k: string) => k < view.now;
  const apply = (keys: string[], on: boolean) => {
    if (!canEdit) return;
    const next = new Set(now.current);
    for (const k of keys) if (!past(k)) on ? next.add(k) : next.delete(k);
    now.current = next;
    setMine(next);
    save(next);
  };
  // 줄 전체: 다 켜져 있으면 끄고, 아니면 켠다
  const toggle = (keys: string[]) => {
    const open = keys.filter((k) => !past(k));
    apply(open, !open.every((k) => now.current.has(k)));
  };

  const n = view.people.length;
  const others = (k: string) => (view.free[k] ?? []).filter((id) => id !== me);
  const count = (k: string) => others(k).length + (mine.has(k) ? 1 : 0);
  const who = (ids: number[]) => view.people.filter((p) => ids.includes(p.id)).map((p) => p.name);
  const none = view.people.filter((p) => (p.id === me ? !mine.size : !Object.values(view.free).some((ids) => ids.includes(p.id))));

  const cell = (d: string, h: number) => {
    const k = key(d, h);
    const c = count(k);
    return (
      <td key={k}>
        <button
          type="button"
          className="meet-cell"
          aria-pressed={mine.has(k)}
          aria-disabled={!canEdit || undefined}
          disabled={past(k)}
          aria-label={`${dayLabel(d)} ${hourLabel(h)}, ${c}명 돼요`}
          style={{ "--n": n ? c / n : 0 } as CSSProperties}
          onPointerDown={(e: PointerEvent) => {
            pointer.current = e.pointerType;
            if (e.pointerType === "touch" || !canEdit) return; // 폰은 누르기(click)로만: 끌면 화면이 내려가야 한다
            e.preventDefault(); // 끄는 동안 글자가 잡히지 않게
            paint.current = !now.current.has(k);
            apply([k], paint.current);
          }}
          onPointerEnter={(e: PointerEvent) => {
            if (e.pointerType !== "touch") setFocus(k);
            if (paint.current !== null) apply([k], paint.current);
          }}
          onClick={(e: MouseEvent) => {
            setFocus(k);
            if (e.detail && pointer.current && pointer.current !== "touch") return; // 마우스는 누를 때 이미 바꿨다
            apply([k], !now.current.has(k));
          }}
          onFocus={() => setFocus(k)}
        >
          {c || ""}
        </button>
      </td>
    );
  };

  const f = focus && /^(.+)T(\d\d)$/.exec(focus);
  const picks = view.best.map((r) => `${r.day}|${r.from}|${r.to}`);
  const chosen = picks.includes(pick) ? pick : picks[0];
  const fIds = focus ? [...others(focus), ...(mine.has(focus) ? [me] : [])] : [];

  return (
    <>
      <h2>되는 때 고르기</h2>
      <p className="muted">
        {canEdit
          ? "모일 수 있는 때를 누르세요. 다시 누르면 지워져요. 위쪽 날짜나 왼쪽 시간을 누르면 그 줄이 한꺼번에 바뀌어요. 칸의 숫자는 그때 되는 사람 수예요."
          : "모둠원이 고른 되는 때예요. 칸의 숫자는 그때 되는 사람 수예요."}
      </p>
      <div className="meet-wrap">
        <table className="meet-grid">
          <thead>
            <tr>
              <th />
              {view.days.map((d, i) => (
                <th key={d} scope="col">
                  <button type="button" onClick={() => toggle(view.hours.map((h) => key(d, h)))} aria-label={`${dayLabel(d)} 하루 전체`} aria-disabled={!canEdit || undefined}>
                    {i === 0 ? "오늘" : Number(d.slice(8))}
                    <br />
                    {weekday(d)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.hours.map((h) => (
              <tr key={h}>
                <th scope="row">
                  <button type="button" onClick={() => toggle(view.days.map((d) => key(d, h)))} aria-label={`매일 ${h}시`} aria-disabled={!canEdit || undefined}>
                    {h}시
                  </button>
                </th>
                {view.days.map((d) => cell(d, h))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="meet-who" aria-live="polite">
        {f
          ? `${dayLabel(f[1])} ${hourLabel(Number(f[2]))}: ` +
            (fIds.length ? `${who(fIds).join(", ")} 돼요` : "아무도 안 돼요") +
            (fIds.length && fIds.length < n ? ` (안 됨: ${who(view.people.map((p) => p.id).filter((id) => !fIds.includes(id))).join(", ")})` : "")
          : "칸을 누르거나 위에 올리면 누가 되는지 보여요."}
      </p>
      {canEdit && (
        <p className="muted" role="status">
          {saved === "saving" && "저장하는 중…"}
          {saved === "saved" && "저장했어요. 모둠원 화면에도 바로 보여요."}
          {saved === "fail" && (
            <>
              ⚠ 저장하지 못했어요.{" "}
              <button type="button" className="btn btn-sm" onClick={() => save(now.current)}>
                다시 저장
              </button>
            </>
          )}
        </p>
      )}
      {none.length > 0 && <p className="muted">아직 안 고른 사람: {none.map((p) => (p.id === me ? `${p.name}(나)` : p.name)).join(", ")}</p>}

      <h2>모이기 좋은 때</h2>
      {view.best.length ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(() => act(fd));
          }}
        >
          <fieldset className="meet-best">
            <legend className="sr-only">모이기 좋은 때</legend>
            {view.best.map((r, i) => {
              const out = view.people.filter((p) => !r.ids.includes(p.id)).map((p) => p.name);
              return (
                <label key={picks[i]}>
                  <input type="radio" name="pick" value={picks[i]} checked={chosen === picks[i]} onChange={() => setPick(picks[i])} disabled={!canEdit} />
                  <span>
                    {whenLabel(r.day, r.from, r.to)}: {out.length ? `${r.ids.length}명 (${out.join(", ")} 빼고)` : `${r.ids.length}명 다 돼요`}
                  </span>
                </label>
              );
            })}
          </fieldset>
          {canEdit && (
            <>
              <p>
                <label>
                  장소 (안 적어도 돼요)
                  <input name="place" maxLength={40} placeholder="예: 도서관 3층, 온라인" />
                </label>
              </p>
              {state?.error && <p role="alert">⚠ {state.error}</p>}
              {state?.message && <p role="status">{state.message}</p>}
              <button type="submit" disabled={pending}>
                {pending ? "정하는 중…" : "이때 모이기"}
              </button>
            </>
          )}
        </form>
      ) : (
        <p className="muted">{n > 1 ? "두 명 이상 되는 때가 아직 없어요. 모둠원마다 되는 때를 눌러 주세요." : "되는 때를 누르면 여기에 모이기 좋은 때가 나와요."}</p>
      )}
    </>
  );
}
