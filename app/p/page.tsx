import { CodeForm } from "@/components/Room";
import OutputBar from "@/components/OutputBar";

export const metadata = { title: "교실 화면에 띄우기 | 글자리" };

export default function RoomPage() {
  return (
    <main data-full className="out-page">
      <OutputBar title="교실 화면에 띄우기" />
      <div className="ui-page is-narrow room-page">
        <CodeForm />
      </div>
    </main>
  );
}
