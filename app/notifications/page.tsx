import "next/link"; // 속도: 이 화면 묶음에 Link를 넣는다 (없으면 Next.js가 위쪽 화면의 JS를 같이 실어 보낸다)
import { requireUser } from "@/lib/auth";
import { listNotices, NOTICE_LABEL } from "@/lib/notify";
import { readAllNotices, renewCal } from "@/app/actions";
import { calToken } from "@/lib/cal";
import CalLink from "@/components/CalLink";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import Time from "@/components/Time";
import PushSwitch from "@/components/PushSwitch";

export const dynamic = "force-dynamic";
export const metadata = { title: "알림 | 글자리" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = listNotices(user.id);
  const unread = items.filter((n) => !n.read_at).length;
  return (
    <main className="ui-page is-narrow">
      <div className="ui-head acc-head">
        <h1>
          알림{unread > 0 && <span className="ui-num">{unread}</span>}
        </h1>
        {unread > 0 && (
          <form action={readAllNotices} className="ui-actions">
            <button type="submit" className="btn-sm btn-quiet">
              모두 읽음
            </button>
          </form>
        )}
      </div>

      <section className="ui-sheet notice-sheet">
        {items.length === 0 ? (
          <p className="ui-empty">알림이 없어요</p>
        ) : (
          <ul className="ui-list notice-list">
            {items.map((n) => (
              <li key={n.id} className={n.read_at ? "" : "unread"}>
                <a href={`/notifications/${n.id}`} className="ui-row">
                  {/* 안 읽은 것만 점 */}
                  <span className="acc-dot" aria-label={n.read_at ? undefined : "안 읽음"} />
                  <span className="ui-row-main">
                    <span className="ui-row-title">{n.body}</span>
                    <span className="ui-row-meta">
                      {NOTICE_LABEL[n.kind] ?? "알림"}
                      {n.team_name && <>, {n.team_name}</>}, <Time value={n.created_at} />
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="ui-sheet" id="settings">
        <div className="ui-sheet-head">
          <h2>알림 받기</h2>
        </div>
        <ul className="ui-list">
          <PushSwitch />
          <li id="cal">
            <div className="ui-row acc-wrap">
              <span className="ui-row-main">
                <span className="ui-row-title">폰 달력</span>
                <span className="ui-row-meta">마감, 할 일, 모임</span>
              </span>
              <CalLink token={calToken(user.id)} />
            </div>
          </li>
          <li className="ui-row">
            <span className="ui-row-main">
              <span className="ui-row-title">달력 주소 바꾸기</span>
              <span className="ui-row-meta">주소를 아는 사람은 내 일정을 볼 수 있어요</span>
            </span>
            <form action={renewCal}>
              <ConfirmSubmit label="바꾸기" question="달력 주소를 바꿀까요? 예전 주소로 넣은 달력은 더 안 바뀌어요." className="btn-sm btn-quiet" />
            </form>
          </li>
        </ul>
      </section>
    </main>
  );
}
