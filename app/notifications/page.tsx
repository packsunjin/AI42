import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listNotices, NOTICE_LABEL } from "@/lib/notify";
import { readAllNotices, renewCal } from "@/app/actions";
import { calToken } from "@/lib/cal";
import CalLink from "@/components/CalLink";
import ConfirmSubmit from "@/components/ConfirmSubmit";
import Time from "@/components/Time";
import PushSwitch from "@/components/PushSwitch";

export const dynamic = "force-dynamic";
export const metadata = { title: "알림 — 글자리" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = listNotices(user.id);
  const unread = items.filter((n) => !n.read_at).length;
  return (
    <main className="narrow">
      <div className="page-head">
        <div>
          <h1>알림</h1>
          <p>{unread ? `안 읽은 알림 ${unread}개` : "새 알림이 없어요"}</p>
        </div>
        {unread > 0 && (
          <form action={readAllNotices}>
            <button type="submit" className="btn-sm">
              모두 읽음
            </button>
          </form>
        )}
      </div>
      <PushSwitch />
      <section className="card cal-card" id="cal">
        <h2>폰 달력에 넣기</h2>
        <p className="muted">
          모둠 문서의 내는 날, 내가 맡은 할 일 마감, 정한 모임이 폰 달력에 들어가고, 바뀌면 달력도 따라 바뀌어요. 마감은 전날 오전 9시, 모임은 한 시간 전에 달력 앱이 알려 줘요(달력 앱 설정에 따라 다를 수 있어요).
        </p>
        <CalLink token={calToken(user.id)} />
        <p className="muted">
          안드로이드는 구글 캘린더에 넣기를 누르세요. 폰에서 안 되면 컴퓨터에서 누르면 폰에도 같이 들어가요. 구글 캘린더는 바뀐 것을 몇 시간 늦게 받아요.
        </p>
        <p className="muted">
          이 주소를 아는 사람은 내 일정을 볼 수 있어요. 남에게 보냈다면 주소를 바꾸세요. 바꾸면 예전 주소로 넣은 달력은 더 안 바뀌니 달력 앱에서 지우고 다시 넣어 주세요.
        </p>
        <form action={renewCal}>
          <ConfirmSubmit label="주소 바꾸기" question="달력 주소를 바꿀까요? 예전 주소로 넣은 달력은 더 안 바뀌어요." className="btn-sm" />
        </form>
      </section>
      {items.length === 0 ? (
        <section className="card empty-state">
          <h2>아직 알림이 없어요</h2>
          <p className="muted">
            이럴 때 알려 드려요: 채팅이나 댓글에서 누가 <b>@내이름</b>으로 불렀을 때, 선생님이 피드백을 남겼을 때, 내 문서에
            댓글이 달렸을 때, 할 일을 맡았을 때, 맡은 할 일의 마감이 내일·오늘이거나 지났을 때.
          </p>
          <Link href="/teams" className="btn">
            내 모둠으로 가기
          </Link>
        </section>
      ) : (
        <ul className="card notice-list">
          {items.map((n) => (
            <li key={n.id} className={n.read_at ? "" : "unread"}>
              <a href={`/notifications/${n.id}`}>
                <span className={`notice-kind k-${n.kind}`}>{NOTICE_LABEL[n.kind] ?? "알림"}</span>
                <span className="notice-body">{n.body}</span>
                <small>
                  {n.team_name && <>{n.team_name}, </>}
                  <Time value={n.created_at} />
                </small>
              </a>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
