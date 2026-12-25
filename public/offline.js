// 인터넷이 끊겼을 때 보이는 화면(app/offline/page.tsx): 이 기기에 남은 문서를 늘어놓는다.
// 화면 코드(React)를 못 받아도 돌게 따로 둔다. public/sw.js 가 이 파일도 남겨 둔다.
(function () {
  async function show() {
    const box = document.getElementById("offline-docs");
    document.getElementById("offline-retry").onclick = () => location.reload();
    let html = "<p>이 기기에 남은 문서가 없어요. 인터넷이 될 때 문서를 한 번 열어 두면, 끊겼을 때도 열 수 있어요.</p>";
    try {
      const c = await caches.open("geuljari-pages");
      const ks = (await c.keys()).filter((k) => /^\/docs\/\d+$/.test(new URL(k.url).pathname)).reverse();
      const ul = document.createElement("ul");
      ul.className = "list";
      for (const k of ks) {
        const page = await (await c.match(k)).text();
        const tag = (page.match(/<title>[^<]*<\/title>/) || [""])[0];
        const a = document.createElement("a");
        a.href = new URL(k.url).pathname;
        a.textContent = new DOMParser().parseFromString(tag, "text/html").title.replace(/ — 글자리$/, "") || "문서";
        ul.appendChild(document.createElement("li")).appendChild(a);
      }
      if (ks.length) html = ul.outerHTML;
    } catch (e) {}
    box.innerHTML = html;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show);
  else show();
})();
