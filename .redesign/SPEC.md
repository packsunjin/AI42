# 글자리 개편 — swarm spec (lead: main session)

## What the user asked (verbatim, Korean)
1. "채팅에 “내가 금요일까지 결론 쓸게”… 같은 필요 없는 설명 다 빼봐"
2. "실제 상용화 가능하게 AI티 나는 형식이거든 지금? 그거 없애봐" + "swarm it"
3. "지금 앱 구조 완전 뒤엎어도 돼"
4. Merit (우리만의 메리트, also "swarm it", in parallel, not later):
   M1 근거: sentences proven to come from what the team really did
   M2 생기부 전용 검사 (2026 기재요령)
   M3 평가요소 AI: "최첨단 AI는 입학사정관들이 좋아하는 그 포커스에 맞춰야" — judge reports by the published
      학생부종합전형 공통 평가요소 and fill weak spots with questions only the student can answer.

Goal: every screen must look and work like a real Korean commercial app (Toss, KakaoTalk, Naver Band, Notion,
Google Docs) — not an AI-generated page. All features keep working. Keep our identity: the 글자리 logo (4 stars
forming ㄱ), the keyword universe (night-sky panels), member colors (cherry/sun/mint/sky), the light theme,
navy ink + blue star accents, Pretendard. Do not invent new brand art.

## Shell (owner: SHELL agent) — signed-in pages
- Desktop ≥1024px: left sidebar (~232px, white, hairline right border). Top: logo. Items (lucide icon + label):
  홈 (/teams), 찾기 (/search), 알림 (/notifications, unread count), 수업 (/classes). Then the user's 모둠 list
  (member-color dot + name, current one highlighted) and "새 모둠". Bottom: AI 연결 (/settings), avatar+name (/me).
  Logout moves into /me.
- <1024px: no global top bar. Bottom tab bar (홈, 찾기, 알림 with count, 나=/me), fixed, 56px + safe area.
  Pages draw their own `.ui-head`. 수업 and AI 연결 are reachable from /me (and 수업 from 홈 if the user has classes).
- Signed-in background: `var(--app-bg)` (#f2f4f7) behind white `.ui-sheet`s. Guest pages stay as they are (white,
  existing `.topbar` + GuestNav).
- Immersive pages (doc editor, every /docs/[docId]/* page, /p/*, /share/*, the deck/slide show): the page puts
  `data-full` on its `<main>`; the shell hides sidebar + tab bar with CSS `body:has(main[data-full])` (no JS).
  Those pages draw `.ui-appbar` (back, title, actions).
- CSS vars the shell sets: `--top` = 0px on signed-in pages (60px on guest pages), `--bottom` = tab bar height when
  the tab bar shows, else 0px. Every sticky element anywhere uses `top: calc(var(--top) + Npx)` and leaves room for
  `--bottom` at the bottom (old code has hard-coded 56/61/64/76px offsets for the old top bar — fix the ones in
  your area).
- Page metadata title in layout.tsx: no spaced em dash ("글자리 — …").

## Primitives — app/styles/app.css (owner: lead; read it, use it, don't edit it; ask in your report)
`.ui-page` (.is-wide/.is-narrow) · `.ui-head` + h1 + `.ui-actions` + `.ui-back` · `.ui-appbar` + `.ui-appbar-title` ·
`.ui-sheet` + `.ui-sheet-head` (h2 + right link) + `.ui-num` · `.ui-grid` · `.ui-list` > li > `.ui-row`
(`.ui-row-main` > `.ui-row-title` + `.ui-row-meta`, `.ui-row-end`) · `.ui-tabs` (links with aria-current="page")
· `.ui-empty` · `.ui-pill` (.is-red/.is-ok/.is-ai/.is-hl) · `.ui-bar > i` (progress) · `.ui-banner` · `.ui-meta`.
Buttons: keep the existing ones (`components/ui/button.tsx` Button variants, `.btn`, `.btn-primary`, `.btn-sm`,
`.btn-quiet`, `.icon-btn`). One primary button per screen.

## Copy rules (설명 빼기)
Remove:
- Sentences that explain how a feature works or what will happen ("~하면 ~돼요", "~해 주세요", "여기에 ~가
  들어와요", "~할 수 있어요"), coaching ("~해 보세요"), and usage examples in quotes.
- Subtitle/lede paragraphs under page and section titles. Gray helper lines under inputs.
- Counts written as sentences ("칸 8개 가운데 1개 채움, 빈 곳 7개" → "1/8칸" + a bar, "빈 곳 7").
- Repeated reassurance ("글은 이 기기 밖으로 나가지 않아요"): keep it once, at the moment of the decision
  (e.g. before the 1.1GB download), nowhere else.
- Empty states longer than one short line.
Keep (short): labels, button text, input placeholders (≤ ~20 chars), errors (what's wrong + what to do, one line),
destructive-action confirms, prices/limits on the pass page, the test-payment notice, legal page text (untouched),
the per-section writing guide inside empty report sections (the user asked for "뭘 쓰면 되는지와 예시" there —
keep it, make it short).
Tone: plain nouns/verbs like real apps ("새 보고서", "초대", "나가기", "할 일이 없어요"). No exclamation marks.

## Format rules (AI티 없애기)
- Never: spaced middle-dot strings "A · B · C" (use commas or separate elements), "WORD — fragment" labels,
  "→" appended to buttons/links (keep only in before→after edit displays), emoji, eyebrow/kicker labels above
  titles, gradient/glow decoration, decorative constellations or floating dots in ordinary screens (identity stays in
  the logo, the keyword universe, the landing hero/promo), dashed "+ 추가" boxes, nested cards, giant headings
  inside the app (page title 24px, section 17px).
- Group related things in one `.ui-sheet` on the gray background; lists are `.ui-row`s with hairline dividers;
  not every block is a card.
- One primary action per screen; secondary actions are quiet buttons, text links, or a ⋯ `components/Menu.tsx`.
- Icons: lucide only, 18–20px, only where they help scanning (nav, tools, icon buttons with aria-label).
- Status as one short `.ui-pill` or `.ui-meta`, not sentences.
- Look at real apps for structure: Band (group tabs), KakaoTalk (lists, chat), Toss (gray bg + white sheets, big
  clear numbers), Google Docs/Notion (editor with a top bar and a side panel).

## Engineering rules (everyone)
- Edit only files you own (table below). Need a change in someone else's file? Write it in your report.
- CSS: put new styles in your own `app/styles/<yours>.css` (already imported by app/layout.tsx after globals.css,
  unlayered, so equal-specificity rules win). You may delete or change rules in `app/globals.css` that belong only
  to your own components — with the Edit tool, small unique replacements only. Never Write/rewrite/reformat
  globals.css (other agents edit it at the same time).
- Never use the Write tool on an existing file someone else might touch. No prettier, no reformatting.
- No new npm dependencies. lucide-react icons only.
- Do not run: `npm run build`, `next start`, `next dev`, the e2e tests, git commit/checkout/stash/reset/push.
  The lead builds, tests, commits. You may run `npx tsc --noEmit -p . 2>&1 | grep -E '<your paths>'` at most twice,
  near the end (others are editing; ignore errors outside your files).
- Keep: server actions, form field names, API shapes, data flow, aria-labels on controls (reword if needed),
  keyboard access, visible focus, reduced motion, contrast ≥ 4.5:1, no horizontal scroll at 360px.
- Comments: short Korean, say why. No model names in comments or UI. Keep code short and readable.
- Privacy: no real people, schools or student data anywhere (invented names only, e.g. 김민수, 이서연).
- Before screenshots: /tmp/claude-0/s/446377878927/scratchpad/tour-before/*.png (1366×768 desktop, 360×740 phone).
- Tests live in /tmp/claude-0/s/446377878927/scratchpad/*.js. Don't run or edit them. Your report must list every
  change a test may notice: routes moved/added, visible texts removed or changed (old → new), ids/classes removed
  or renamed, aria-label changes, controls moved behind a menu or tab.
- Report (final message, ≤ 60 lines): files changed + what changed, the test-impact list, needs from others.

## Areas and file ownership
SHELL: app/layout.tsx, new components/AppNav.tsx (or similar), components/Bell.tsx, components/Menu.tsx,
  app/teams/page.tsx (홈), components/Now.tsx, components/Carry.tsx, components/InstallApp.tsx, components/Dday.tsx,
  lib/next.ts (user-facing strings), app/styles/shell.css.
  홈: `.ui-head` "내 모둠" + actions (새 모둠, 코드로 들어가기). Sheets: 이어서 하기 (one row + one button, no hero art),
  내 할 일 (rows), 모둠 (rows: member avatars, name, one meta line). New-team and join forms stay (same field
  names) but compact (sheet at the bottom or a dialog). InstallApp/Carry as `.ui-banner`.
ACCOUNT: app/me/page.tsx, app/me/record/page.tsx, components/MyNumber.tsx, app/settings/page.tsx,
  app/notifications/page.tsx, components/PushSwitch.tsx, components/CalLink.tsx, app/search/page.tsx,
  app/classes/page.tsx, app/classes/[id]/page.tsx, components/AutoRefresh.tsx, app/offline/page.tsx, app/error.tsx,
  app/global-error.tsx, app/not-found.tsx, app/styles/account.css. /me becomes a settings-style list (account rows,
  내 활동 모음, AI 연결, 알림, 수업, 로그아웃 = form action `logout` from app/actions.ts, 탈퇴).
TEAM: app/teams/[id]/** (page, layout, contrib, manage, map, meet, pass; you may add routes such as tasks, files),
  components/Chat.tsx, ChatDock.tsx, FilePanel.tsx, MeetGrid.tsx, TeamSpace.tsx, InviteLink.tsx, PokeButton.tsx,
  PeerForm.tsx, Presence.tsx, Avatar.tsx, TeamColors.tsx, Stars.tsx, Deeds.tsx, PrintButton.tsx, PayButton.tsx,
  RefundButton.tsx, AutoReload.tsx, lib/chatTask.ts (strings), app/styles/team.css.
  Team space like Band: shared layout with a header (team name, member avatars, 초대, ⋯ = 모둠 관리, 모둠 패스, 나가기)
  and `.ui-tabs`: 보고서 | 할 일 | 자료 | 우주 | 기여도 | 모일 시간 (+ 모둠원 if needed). Chat stays beside the content on
  desktop (all team tabs) and as the floating 채팅 button on phones. No explanation under 할 일.
EDITOR: app/docs/[docId]/page.tsx, app/docs/[docId]/layout.tsx, components/DocEditor.tsx, GapPanel.tsx,
  AiPanel.tsx, OtherAi.tsx, OneByOne.tsx, Spell.tsx, Rubric.tsx, Comments.tsx, Suggestions.tsx, SourceCheck.tsx,
  PhotoDialog.tsx, TableDialog.tsx, ChartCanvas.tsx, Sheet.tsx, Fold.tsx, Later.tsx, HeadSky.tsx, AskSky.tsx,
  KeywordMap.tsx, Prefetch.tsx, lib/gaps.ts + lib/docView.ts + lib/templates.ts (strings only), app/styles/editor.css.
  Immersive (`data-full`): `.ui-appbar` (back to the team, title, save state, people, 완성본, 발표, 질문 연습, ⋯).
  Writing area first. Desktop side panel = one panel with tabs (빈 곳 | 댓글 | 우주 …) instead of stacked sections;
  phone = bottom sheets. Keep the floating 채팅 (ChatDock) button.
OUTPUTS: app/docs/[docId]/{paper,slides,slides/remote,practice,history,ai-log}/**, app/share/[token]/**,
  app/p/**, components/PaperView.tsx, A4.tsx, DeckView.tsx, SlideView.tsx, Show.tsx, Remote.tsx, Room.tsx,
  RoomCode.tsx, Practice.tsx, Galaxy.tsx, SpaceView.tsx, Cosmos.tsx, ShareGalaxy.tsx, ZoomButtons.tsx,
  app/styles/outputs.css. All immersive with the same `.ui-appbar`. Keyword-universe components: the user likes
  them — copy cleanup only, no redesign.
PUBLIC: app/page.tsx, components/landing/**, app/login/**, app/signup/**, components/SignupForm.tsx,
  components/AuthShell.tsx, OpenOutside.tsx, DropCopies.tsx, app/j/[code]/**, app/pay/**, components/Footer.tsx,
  GuestNav.tsx, Wongoji.tsx, app/styles/public.css. Do not touch app/privacy, app/terms, app/refund contents.
  Landing: keep the hero (film + promo video) and the interactive demos; cut copy; remove SaaS-template sections or
  patterns (feature-card grids, ✓/✗ comparison look, kicker+h2+lede on every section). Price stays 4,900원.
M1 근거 (ORIGIN): new files only in phase 1 — lib/origin.ts, components/Origin*.tsx, app/docs/[docId]/origin/**
  (new page, immersive `.ui-appbar`), app/styles/origin.css. Builds on lib/aiLog.ts (answersOf/saveAnswer),
  lib/contrib.ts, lib/added.ts, chat/tasks/files data (read-only use).
M2 생기부 검사 (RECORD): lib/neis.ts (owner), new lib/record*.ts, components/Record*.tsx, app/styles/record.css.
M3 평가요소 AI (CRITERIA): new lib/criteria*.ts, components/Criteria*.tsx, ai/criteria/** (data, training,
  eval, README), public/ai/criteria-*.bin (only if a model beats the rules), app/styles/learn.css.
Lead only: app/styles/app.css, app/globals.css @theme/:root tokens, components/ui/*, Logo.tsx, ActionForm.tsx,
  ConfirmSubmit.tsx, CopyButton.tsx, Time.tsx, lib/plan.ts, app/actions.ts, lib/db.ts, package.json.

## Merit features (M1–M3): phase 1 = build your own new files only; write
## /tmp/claude-0/s/446377878927/scratchpad/redesign/<M1|M2|M3>-integration.md with exact mount points
## (file, component, props, where in the UI). In phase 2 you will be resumed to integrate into the redesigned
## screens yourself. Add your own unit checks (node scripts in the scratchpad that import your lib via tsx or plain
## JS logic) — no servers.
M1 근거: for each sentence of a report, show where it came from: whose answer to which question
  (aiLog answers), who typed/edited it (contrib), whether AI drafted it, which chat message/task/file/data it
  rests on. Surfaces: a 근거 page per doc (teacher-friendly list: sentence → sources), and a small component the
  editor can open for the selected sentence. It is proof for "이거 네가 한 거 맞아?". Read-only, no new tracking of
  people beyond what is already stored (the user removed surveillance-like activity logs — respect that).
M2 생기부 검사: research the current 학교생활기록부 기재요령 (2026학년도; use WebSearch, official/credible sources
  only; encode only rules you can verify; phrase each rule in one short line). Expand lib/neis.ts checkRecord
  (keep its signature and Flag shape working for existing callers), add per-area byte limits (NEIS bytes: 한글 3,
  영문·숫자·공백 1, 줄바꿈 2) and style checks (명사형 종결 ~함/~임 consistency etc.) where verified. Add unit cases.
M3 평가요소 AI: research the published 학생부종합전형 공통 평가요소 (학업역량, 진로역량, 공동체역량 and their
  items) with WebSearch; build a browser-only analyzer (no server, no key) that maps report sentences to those
  items, finds the weak/missing ones, flags generic AI-sounding sentences ("~의 중요성을 깨달음",
  "깊은 이해를 바탕으로", abstract claims without actions/numbers) and produces short questions only the student
  can answer (what they did, numbers, what failed and what they changed, their role, link to their career path).
  Rules first. Train a small model (ai/criteria/, python, CPU, ≤ 2 threads, model ≤ 1 MB) only if it beats the
  rules on a held-out labeled set you build; otherwise ship rules. Never claim to know what a specific admissions
  officer likes; label it by the published criteria. Output shape should plug into the existing question flow
  (see components/GapPanel.tsx + lib/gaps.ts Gap type) — describe the mapping in your integration note.

## DATA 학습 고리 (added later; owner: DATA agent)
The user: "그렇게 하면 기술력이 계속 성장이 되는게 맞아?" → only if (1) real data keeps coming in, (2) labels are
trustworthy, (3) every new model is scored on a fixed test set and ships only when the score goes up.
DATA owns: new lib/learn*.ts, app/api/learn/**, components/Learn*.tsx, app/styles/consent.css (import it from your
own component; do not edit app/layout.tsx), ai/learn/**, app/privacy/page.tsx (add the data section only; keep the
rest), small unique Edits in lib/db.ts (new tables) and lib/leave.ts (erase on 탈퇴). Others: don't touch these.
Opt-in only, off by default, revocable (revoke = delete that person's samples now), anonymized on the device and
again on the server, minimal (short answer pairs, never the whole report), no user/team/doc ids in the export.
