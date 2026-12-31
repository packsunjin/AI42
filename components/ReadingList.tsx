"use client";

import { useState } from "react";
import Link from "next/link";
import CopyButton from "./CopyButton";
import { toast } from "./Toast";
import { isDemoReply } from "./Demo";
import { followUp, recordLine, type Book, type BookRole } from "@/lib/readingText";
import { deleteReading, saveReading } from "@/app/reading/actions";

type Doc = { id: number; title: string; team: string };
type Form = { id: number; title: string; author: string; quote: string; question: string; doc_id: number; role: BookRole; read_on: string };

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const blank = (doc = 0): Form => ({ id: 0, title: "", author: "", quote: "", question: "", doc_id: doc, role: doc ? "동기" : "", read_on: today() });

/** 독서 기록: 위는 적는 칸, 아래는 읽은 책 목록 */
export default function ReadingList({ books: first, docs, career, doc = 0 }: { books: Book[]; docs: Doc[]; career: string; doc?: number }) {
  const [books, setBooks] = useState(first);
  const [f, setF] = useState<Form>(() => blank(doc));
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Form, v: string | number) => setF((x) => ({ ...x, [k]: v }));
  const docTitle = (id: number) => docs.find((d) => d.id === id)?.title ?? "";
  const next = followUp(f.question, docTitle(f.doc_id), career);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.title.trim()) return toast("책 제목을 적어 주세요", "error");
    setBusy(true);
    const r = await saveReading({ ...f }).catch(() => null);
    setBusy(false);
    if (isDemoReply(r)) return;
    if (!r) return toast("저장하지 못했어요", "error");
    setBooks(r.books);
    toast(f.id ? "고쳤어요" : "저장했어요");
    setF(blank(doc));
  }
  async function remove(b: Book) {
    if (!confirm(`『${b.title}』 기록을 지울까요?`)) return;
    const r = await deleteReading(b.id).catch(() => null);
    if (isDemoReply(r)) return;
    if (!r) return toast("지우지 못했어요", "error");
    setBooks(r);
    if (f.id === b.id) setF(blank(doc));
    toast("지웠어요");
  }
  function edit(b: Book) {
    setF({ id: b.id, title: b.title, author: b.author, quote: b.quote, question: b.question, doc_id: b.doc_id ?? 0, role: b.role, read_on: b.read_on });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      <form className="ui-sheet rd-form" onSubmit={save} aria-label="책 적기">
        <label>
          책 제목
          <input value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} required placeholder="이기적 유전자" />
        </label>
        <label>
          지은이
          <input value={f.author} onChange={(e) => set("author", e.target.value)} maxLength={60} placeholder="리처드 도킨스" />
        </label>
        <label className="rd-wide">
          핵심 문장
          <textarea value={f.quote} onChange={(e) => set("quote", e.target.value)} maxLength={400} rows={2} placeholder="마음에 남은 한 문장" />
        </label>
        <label className="rd-wide">
          생긴 질문
          <input value={f.question} onChange={(e) => set("question", e.target.value)} maxLength={200} placeholder="왜 온도가 높으면 효소가 잘 일할까?" />
          {next && (
            <p className="rd-hint" aria-live="polite">
              <b>후속 탐구</b> {next}
            </p>
          )}
        </label>
        <label>
          이어진 보고서
          <select value={f.doc_id} onChange={(e) => setF((x) => ({ ...x, doc_id: Number(e.target.value), role: Number(e.target.value) ? x.role || "동기" : "" }))}>
            <option value={0}>없음</option>
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} ({d.team})
              </option>
            ))}
          </select>
        </label>
        <div>
          <label htmlFor="rd-day">읽은 날</label>
          <input id="rd-day" type="date" value={f.read_on} onChange={(e) => set("read_on", e.target.value)} />
        </div>
        {f.doc_id > 0 && (
          <div className="rd-wide">
            <span className="rd-label">이 책은 보고서의</span>
            <span className="rd-role" role="group" aria-label="책의 쓰임">
              {(["동기", "근거"] as const).map((r) => (
                <button key={r} type="button" className="btn-sm" aria-pressed={f.role === r} onClick={() => set("role", r)}>
                  {r}
                </button>
              ))}
            </span>
          </div>
        )}
        <div className="rd-end">
          <button type="submit" disabled={busy}>
            {f.id ? "고친 것 저장" : "저장"}
          </button>
          {f.id > 0 && (
            <button type="button" onClick={() => setF(blank(doc))}>
              그만 고치기
            </button>
          )}
        </div>
      </form>

      {books.length === 0 ? (
        <p className="ui-sheet ui-empty">아직 적은 책이 없어요</p>
      ) : (
        <section className="ui-sheet">
          <h2 className="rd-count">
            읽은 책 <span className="ui-num">{books.length}</span>
          </h2>
          <ol className="rd-list">
            {books.map((b) => {
              const line = recordLine(b, career);
              const fu = followUp(b.question, b.doc_title, career);
              return (
                <li key={b.id} className="rd-book" data-id={b.id}>
                  <p className="ui-meta">
                    {b.read_on}
                    {b.author && ` ${b.author}`}
                  </p>
                  <h2>{b.title}</h2>
                  {b.quote && <blockquote>{b.quote}</blockquote>}
                  {b.question && (
                    <p>
                      <span className="rd-label">생긴 질문</span>
                      {b.question}
                    </p>
                  )}
                  {b.doc_id && (
                    <p>
                      <span className="rd-label">{b.role}</span>
                      <Link href={`/docs/${b.doc_id}`}>{b.doc_title}</Link>
                    </p>
                  )}
                  {fu && (
                    <p className="rd-next">
                      <span className="rd-label">후속 탐구</span>
                      {fu}
                    </p>
                  )}
                  <p className="rd-line">
                    <span className="rd-label">생기부 문장</span>
                    {line}
                  </p>
                  <div className="rd-acts">
                    <CopyButton text={line} label="생기부 문장 복사" />
                    {fu && <CopyButton text={fu} label="후속 탐구 복사" />}
                    <button type="button" className="btn-sm" onClick={() => edit(b)}>
                      고치기
                    </button>
                    <button type="button" className="btn-sm btn-danger" onClick={() => remove(b)}>
                      지우기
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </>
  );
}
