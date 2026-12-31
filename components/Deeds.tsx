import Avatar, { memberColor } from "./Avatar";

const paint = (style: Record<string, string | number>) => style as React.CSSProperties;

/** 누가 무엇을 했나. 많이 했을수록 별이 크다 (기여도 보고서, 소개 화면) */
export default function Deeds({ people, rows }: { people: string[]; rows: { name: string; cells: { n: number; say: string }[] }[] }) {
  return (
    <div className="deeds-wrap">
      <table>
        <thead>
          <tr>
            <td />
            {people.map((name, i) => (
              <th key={i} scope="col">
                <Avatar name={name} /> {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const max = Math.max(1, ...r.cells.map((c) => c.n));
            return (
              <tr key={r.name}>
                <th scope="row">{r.name}</th>
                {r.cells.map((c, i) => (
                  <td key={i} className={c.n ? undefined : "none"}>
                    <svg viewBox="-16 -16 32 32" aria-hidden style={paint({ "--c": memberColor(people[i]), "--k": 0.45 + 0.55 * Math.sqrt(c.n / max) })}>
                      {c.n ? <path d="M0-15 1.8-1.8 15 0 1.8 1.8 0 15-1.8 1.8-15 0-1.8-1.8Z" /> : <circle r="2" />}
                    </svg>
                    <span>{c.n ? c.say : <i className="sr-only">없음</i>}</span>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
