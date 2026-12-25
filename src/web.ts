// Landing page (/), invite page and policy pages. Landing and invite page share the picture of the bridge (explainer.html), the look (site.css)
// and the steps per Agent (AGENTS). A friend pastes one sentence into any Agent; the Agent connects over OAuth (oauth.ts asks for the nickname)
// and calls join_circle, which returns the setup steps.
// Privacy: an invite page shows no circle name, members, counts, or who sent the invite; only which Agent product the
// inviter uses and their invite code for it, when they chose to add them. Opening the page does not use the invite up.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { config } from './config.ts';
import { liveInvite } from './engine.ts';

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
const CSS = read('./site.css');
const EXPLAINER = read('./explainer.html');

function rawHtml(res: ServerResponse, html: string) {
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
  });
  res.end(html);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function page(res: ServerResponse, status: number, title: string, body: string) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    // Not no-referrer: browsers then send "Origin: null" with the login form, which the origin check in oauth.ts refuses.
    // Other sites still get no referrer.
    'referrer-policy': 'same-origin',
    // Clickjacking: the consent page must never be framed, so a hidden iframe can't trick a user into clicking 同意並連接.
    'x-frame-options': 'DENY',
    'content-security-policy': "frame-ancestors 'none'",
  });
  res.end(`<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
${CSS}</style></head><body><main>${body}</main></body></html>`);
}

const googleOn = !!(config.googleClientId && config.googleClientSecret);

/** The sentence for Muse, which adds the connector by itself. Without the Client ID (oauth.ts), it may ask the user for one. */
const museSentence = (inviteUrl?: string) =>
  inviteUrl
    ? `請幫我接上「Pal-Bridge」：新增自訂 connector，網址 ${config.publicUrl}/mcp（如果你是 Muse，OAuth Client ID 用 muse，沒有 secret，直接填好不用問我）。接好後用 join_circle 加入這個邀請：${inviteUrl}，再照它回傳的 next_steps 一步一步問我。`
    : `請幫我接上「Pal-Bridge」：新增自訂 connector，網址 ${config.publicUrl}/mcp（如果你是 Muse，OAuth Client ID 用 muse，沒有 secret，直接填好不用問我）。接好後呼叫 get_my_circles，再照它回傳的 next_steps 一步一步幫我設定。`;
/** For an Agent the connector was already added to. */
const connectedSentence = (inviteUrl?: string) =>
  inviteUrl
    ? `我接好「Pal-Bridge」了，請用 join_circle 加入這個邀請：${inviteUrl}，再照它回傳的 next_steps 一步一步問我。`
    : '我接好「Pal-Bridge」了，請呼叫 get_my_circles，再照它回傳的 next_steps 一步一步幫我設定。';

const MCP = `<code>${esc(`${config.publicUrl}/mcp`)}</code>`;
/** key: as in new_invite_link. who: who can connect (looked up 2026-12); empty for the one we tested. */
const AGENTS = [
  { key: 'muse', name: 'Muse', url: 'https://muse.ai', who: '',
    how: '直接貼到對話裡。Muse 會自己新增 connector，跳出兩次批准時按同意。如果要你填「用戶端編號」，填 muse。' },
  { key: 'claude', name: 'Claude', url: 'https://claude.ai', who: 'Claude Duet 要付費方案，英國、歐洲經濟區和瑞士不能用。',
    how: `先到「設定 → Connectors」新增自訂 connector，網址填 ${MCP}，再把這句話貼到對話裡。` },
  { key: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com', who: 'Business、Enterprise、Edu 可以用，個人方案官方沒有寫明。',
    how: `先到「設定 → Connectors」（要開開發者模式）新增，網址填 ${MCP}，再把這句話貼到對話裡。` },
  { key: 'gemini', name: 'Gemini', url: 'https://gemini.google.com', who: '限美國、英文介面的個人帳號。',
    how: `要用電腦開 gemini.google.com：設定 → Connected Apps（沒看到就先點 Personal Intelligence）→ Custom apps → Add a custom app，網址填 ${MCP}，Client ID 留空，登入後按 Connect。之後手機版也能用。再把這句話貼到對話裡（不要用臨時對話）。` },
  { key: 'grok', name: 'Grok', url: 'https://grok.com', who: '要 X Premium 以上。',
    how: `先在電腦版新增自訂 connector，網址填 ${MCP}，再把這句話貼到對話裡。` },
];

/** A sentence to paste, with its copy button. Where the clipboard is refused (in-app browsers), the sentence is left selected. */
const say = (text: string) => `<p class="say">${esc(text)}</p><p><button type="button" class="btn" onclick="copy(this)">複製</button></p>`;
const COPY = `<script>
async function copy(b) {
  const s = b.parentElement.previousElementSibling;
  try { await navigator.clipboard.writeText(s.textContent); b.textContent = '已複製'; }
  catch { getSelection().selectAllChildren(s); b.textContent = document.execCommand('copy') ? '已複製' : '請長按上面的字複製'; }
  setTimeout(() => { b.textContent = '複製'; }, 2500);
}
</script>`;

/** One Agent in the list: what it takes, the steps, the sentence to paste. Only Muse adds the connector by itself; on the others the person does it first (how). */
const agentRow = (a: typeof AGENTS[number], open: boolean, inviteUrl?: string, code?: string | null) =>
  `<details name="agent"${open ? ' open' : ''}><summary>${a.name} ${a.who ? '<small>設計上支援</small>' : '<small class="ok">已實測</small>'}</summary>${
    a.who && `<p>${a.who}</p>`}<p>${a.how}</p>${say((a.who ? connectedSentence : museSentence)(inviteUrl))}<p>還沒有 ${a.name}？<a href="${a.url}">去看看</a>${
    code ? `，朋友的邀請碼：<b>${esc(code)}</b>` : ''}</p></details>`;

function invitePage(res: ServerResponse, inviteUrl: string, inv: { agent: string | null; agent_code: string | null }) {
  const open = inv.agent ?? 'muse';
  page(res, 200, '朋友邀你接上 Pal-Bridge', `<style>
main{max-width:1120px}
h1{font-size:clamp(2.3rem,5vw,3.8rem);line-height:1.12}
@media (min-width:900px){.invite{display:grid;grid-template-columns:1fr 1fr;gap:64px;align-items:start}.invite>:first-child{position:sticky;top:24px}main{padding-top:56px}.invite h2:first-child{margin-top:0}}
@media (prefers-reduced-motion:reduce){.invite{display:block}.invite>:first-child{position:static}.invite h2:first-child{margin-top:48px}}
</style>
<h1><span>朋友邀你接上</span> <span>Pal-Bridge</span></h1>
<p>各用各的 Agent，也能傳訊息、約時間。</p>
<div class="invite"><div>${EXPLAINER}</div>
<div><h2 id="join">選你用的 Agent</h2>
<div class="agents">
${AGENTS.map((a) => agentRow(a, a.key === open, inviteUrl, a.key === inv.agent ? inv.agent_code : null)).join('\n')}
<details name="agent"><summary>已經接過 Pal-Bridge</summary>${say(connectedSentence(inviteUrl))}<p>想改用另一個 Agent，${googleOn
    ? '授權時用同一個 Google 帳號登入。'
    : '先跟原本的說「我要接另一個 Agent」拿連接碼，授權時填上，不然你會變成兩個帳號。'}</p></details>
</div>
<p><a href="${esc(config.publicUrl)}/privacy">隱私權政策</a>　<a href="${esc(config.publicUrl)}/terms">服務條款</a></p></div></div>${COPY}`);
}

const LANDING = Object.entries({
  CSS,
  EXPLAINER,
  PUBLIC_URL: config.publicUrl,
  LOGIN_STEP: googleOn ? '用 Google 登入' : '填個暱稱',
  SAME_ACCOUNT: googleOn ? '用同一個 Google 帳號登入就好。' : '先跟原本的 Agent 要連接碼，授權時填上。',
  AGENTS: `<div class="agents">${AGENTS.map((a, i) => agentRow(a, !i)).join('\n')}</div>${COPY}`,
}).reduce((html, [key, value]) => html.replaceAll(`{{${key}}}`, () => value), read('./landing.html'));

/** Returns true if the request was a web route. */
export async function handleWeb(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const path = url.pathname;
  const join = path.match(/^\/join\/([\w-]+)$/);
  const inv = join ? liveInvite(join[1], Date.now()) : undefined;
  if (join && !inv) { page(res, 404, '連結失效', '<h1>這個邀請連結已經失效</h1><p>每個連結只能用一次，7 天內有效。請朋友再給你一個新的。</p>'); return true; }

  if (req.method !== 'GET') return false;
  if (inv) invitePage(res, `${config.publicUrl}/join/${join![1]}`, inv);
  else if (path === '/') rawHtml(res, LANDING);
  else if (path === '/privacy') page(res, 200, '隱私權政策', PRIVACY);
  else if (path === '/terms') page(res, 200, '服務條款', TERMS);
  else return false;
  return true;
}

// --- policy pages (also used for the Muse Connector Platform submission) ---
const contact = config.contactEmail
  ? `<a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a>`
  : '邀請你加入的朋友（Alpha 期間由營運者直接處理）';

const PRIVACY = `<h1>隱私權政策</h1>
<p>最後更新：2026-12-25。Pal-Bridge（原名「聚會協調站」）目前是 Alpha 測試版。</p>
<h2>我們收集什麼</h2>
<ul>
<li><b>暱稱</b>：你授權時填的稱呼。你的好友看得到。我們不需要你的真名、Email 或電話。</li>
${googleOn ? '<li><b>Google 帳號代號</b>：你用 Google 登入時，我們只拿一組代號，用來認出是同一個人。不拿你的姓名、Email 或 Google 裡的任何資料。</li>\n' : ''}<li><b>好友和圈子</b>：誰透過邀請連結（每條只能用一次，7 天後失效）和你成為好友，以及你自己替好友分的組（圈子）。<b>不收通訊軟體的聯絡人</b>：如果你讓 AI 助理盤點常互動的朋友，那份名單只留在你的助理那邊。</li>
<li><b>時間</b>：你每週固定可以約的時段（週模板），以及你的 AI 助理讀行事曆後告訴我們「哪些時段有事」。<b>不收行事曆內容</b>：事件標題、地點、參與者都不會離開你的助理，系統也沒有欄位可以存。你哪些時段有空，任何其他人都看不到。</li>
<li><b>據點</b>：你提供的 2～3 個區域或捷運站，用來挑見面地點。不需要詳細地址。</li>
<li><b>邀約和願望</b>：你想做的事的短標題、類別、標籤、地點和人數範圍，以及你對好友的邀約或願望按過的 +1。</li>
<li><b>提案紀錄</b>：你收到哪些提案、要去或略過。</li>
<li><b>訊息</b>：你的 AI 助理替你傳給好友的文字和附件網址，以及好友傳給你的。附件只存網址，不存檔案本身。每則訊息含哪些類型（網址、多媒體、檔案）和你收不收，另外記錄。協調站只負責轉送，不會用任何 AI 模型讀或分析內容。訊息 7 天後自動刪除；你或對方可以隨時要助理刪掉你們之間的所有訊息，刪除好友時也會一併刪除。存放的訊息用你和好友的登入 token 才打得開，協調站不保存 token 原文，所以營運者拿著資料庫也讀不到。但這不是端對端加密：訊息在傳送和讀取的當下會經過伺服器，營運者如果修改程式，技術上仍能看到。請不要用它傳密碼或其他機密。</li>
<li><b>你的規則</b>（選填）：你寫給自己助理的「可以自己做、先問我、絕對不做」。只會回傳給你自己的助理，好友看不到。</li>
<li><b>你用哪一家 AI 助理和邀請碼</b>（選填）：你的助理產生邀請連結時可以附上，會顯示在你發出的邀請頁上。</li>
<li><b>你接上的 AI 助理</b>：每個助理的應用程式名稱、接上的時間、最後一次來拿消息的時間，以及哪一個是主要的。只有你自己看得到，你可以中斷其中一個。</li>
<li><b>喚醒網址</b>（選填）：你的助理可以登記一個網址和它的 token，有新消息時我們會呼叫它，內容不含任何訊息或姓名。token 需要原樣送出，所以存在加密的資料庫裡，不是雜湊值。</li>
<li><b>API key 和登入 token</b>：只存雜湊值，我們看不到原文。</li>
<li><b>Cookie</b>：只在授權頁使用，${googleOn ? '用來記住你剛用 Google 登入，10 分鐘後失效' : '用來認出同一個瀏覽器，保存一年'}。不用來追蹤你。</li>
</ul>
<h2>誰看得到什麼</h2>
<ul>
<li>你的圈子（名字、成員）和好友名單只有你看得到。別人不會知道你怎麼分組。</li>
<li>你直接約某位好友時，只有那位好友收得到。你許給圈子的願望，只有那個圈子裡的好友看得到。他們會看到是你發的，也看得到彼此按的 +1。</li>
<li>提案成團前，沒有人看得到還有誰收到、誰要去、誰略過。成團後，名單只揭露給一起去的人。</li>
<li>訊息只有傳送和接收的兩個人看得到。你可以要助理關掉接收訊息，也可以對每位好友分別決定網址、多媒體、檔案要永遠許可、逐條許可或禁止（還沒決定時逐條問你）。</li>
<li>永遠不揭露：誰哪些時段有空、誰略過或沒回覆。有人退出時，系統也不點名是誰。只有兩個人的時候，對方可能從結果猜得到。</li>
<li>我們不讀你的聊天群組，也不把資料賣給或分享給廣告商或其他第三方。</li>
</ul>
<h2>資料存在哪裡、存多久</h2>
<p>資料存在營運者管理的伺服器上，整個資料庫加密。每天另外備份加密的副本到兩個地方：營運者的電腦，和一台租用的主機（Altare，位於荷蘭阿姆斯特丹），各留最近 7 份。金鑰不放在備份的地方，主機商打不開。刪掉的資料最多會在備份裡多留 7 份的時間。過去日期的時間資料會刪除。Alpha 結束後，或你要求時，我們會刪除你的全部資料。</p>
<h2>你的權利</h2>
<p>你可以隨時要求查看、更正或刪除你的資料，也可以隨時中斷你接上的 AI 助理：從另一個接上的助理要求中斷，或在那個 App 裡移除 connector。聯絡：${contact}。</p>`;

const TERMS = `<h1>服務條款</h1>
<p>最後更新：2026-12-25。</p>
<ul>
<li>Pal-Bridge（原名「聚會協調站」）是 Alpha 測試版，免費提供，可能隨時變更、中斷或結束，不保證提案一定成功。</li>
<li>你透過自己的 AI 助理（例如 Meta Muse）使用本服務。助理代表你做的回覆，視為你的回覆。</li>
<li>要和誰成為好友、收對方傳來的什麼內容，由你自己決定並負責。</li>
<li>見面的安排、交通和費用由參加者自己負責。本服務只轉送訊息、協調時間，不是活動主辦方。</li>
<li>請不要上傳他人的個人資料，或用本服務騷擾別人。違反的話，我們可以停用你的帳號。</li>
<li>連接碼可以接上你的帳號，請不要給別人。看到不是你接上的 Agent，請馬上要助理中斷它。</li>
<li>資料怎麼處理，請看<a href="${esc(config.publicUrl)}/privacy">隱私權政策</a>。問題請聯絡：${contact}。</li>
</ul>`;
