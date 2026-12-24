// Landing page (/), setup and pool pages, and onboarding. The invite page shows the explainer animation, then one sentence to paste into any Agent; the Agent
// connects over OAuth (oauth.ts asks for the nickname) and calls join_circle, which returns the setup steps.
// Privacy: an invite page shows no circle name, members, counts, or who sent the invite; only which Agent product the
// inviter uses and their invite code for it, when they chose to add them. Opening the page does not use the invite up.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { config } from './config.ts';
import { liveInvite } from './engine.ts';

// Inline HTML + CSS + JS, no external requests (invite page).
const EXPLAINER = readFileSync(new URL('./explainer.html', import.meta.url), 'utf8');
const LANDING_HTML = readFileSync(new URL('./landing.html', import.meta.url), 'utf8');
const ONBOARDING_HTML = readFileSync(new URL('./onboarding.html', import.meta.url), 'utf8');
const POOL_MAP_HTML = readFileSync(new URL('./pool-map.html', import.meta.url), 'utf8');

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
:root{color-scheme:light dark;--fg:#151514;--bg:#faf9f5;--muted:#5e5d58;--accent:#1f6f5c;--accent-h:#18594a;--accent-soft:rgba(31,111,92,.11);--coral:#e05638;--coral-h:#c44529;--coral-soft:rgba(224,86,56,.11);--box:#fff;--soft:#f2f0ea;--line:#e2dfd6}
@media (prefers-color-scheme:dark){:root{--fg:#f0efe9;--bg:#141413;--muted:#9e9c95;--accent:#5cc3a6;--accent-h:#74d4b9;--accent-soft:rgba(92,195,166,.16);--coral:#f2775b;--coral-h:#ff8d73;--coral-soft:rgba(242,119,91,.16);--box:#1c1b1a;--soft:#252422;--line:#34322e}}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,-apple-system,"Noto Sans TC",sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:660px;margin:0 auto;padding:28px 16px 64px}
h1{font-size:1.95rem;line-height:1.2;letter-spacing:-.03em;font-weight:900;margin:0 0 10px}
h1 em{font-style:normal;color:var(--coral)}
h2{font-size:1.35rem;line-height:1.3;margin:28px 0 10px}
p{color:var(--muted);margin:0 0 12px}
a{color:var(--accent);text-underline-offset:3px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;background:var(--coral);color:#fff;border:0;border-radius:10px;padding:11px 18px;font:700 14.5px/1.2 inherit;text-decoration:none;cursor:pointer;transition:background .15s}
.btn:hover{background:var(--coral-h)}
.btn-ghost{background:transparent;color:var(--fg);border:1.5px solid var(--line)}
.btn-ghost:hover{background:var(--soft)}
@media (prefers-color-scheme:dark){.btn{color:#1a0c08}.btn-ghost{color:var(--fg)}}
textarea{width:100%;box-sizing:border-box;height:340px;background:var(--soft);color:var(--fg);border:1px solid var(--line);border-radius:10px;padding:11px;font:13.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}

/* Manifesto Hero & Launch Bar CTA */
.lp-hero{padding-bottom:26px;border-bottom:1px solid var(--line)}
.lp-kicker{display:block;font-size:12px;font-weight:800;letter-spacing:.1em;color:var(--coral);margin-bottom:8px}
.lp-hero-sub{font-size:.98rem;color:var(--muted);margin:0 0 18px}
.lp-cta{background:var(--box);border:1.5px solid var(--fg);border-radius:14px;padding:16px}
.lp-cta-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
.lp-cta-title{font-size:.92rem;font-weight:800;margin:0;color:var(--fg)}
.lp-tabs{display:flex;flex-wrap:wrap;gap:5px}
.lp-tab{appearance:none;border:1px solid var(--line);background:var(--soft);color:var(--muted);border-radius:999px;padding:4px 10px;font:700 12px/1.2 inherit;cursor:pointer}
.lp-tab[aria-selected="true"]{background:var(--fg);color:var(--bg);border-color:var(--fg)}
.lp-step-tip{font-size:.84rem;color:var(--muted);margin:0 0 9px;line-height:1.5}
.lp-step-tip code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.8rem;color:var(--fg);word-break:break-all}
.lp-prompt{height:122px;resize:none;margin-bottom:9px;font-size:13px}
@media (min-width:520px){.lp-prompt{height:92px}}
.lp-actions{display:flex;flex-wrap:wrap;gap:8px}
.lp-actions .btn{flex:1 1 160px}
.lp-actions .btn-ghost{flex:0 1 auto}
.lp-jump{display:inline-flex;align-items:center;gap:6px;margin-top:14px;font-size:.88rem;font-weight:700;text-decoration:none}

/* Bottom Close */
.lp-close{padding-top:28px}
.lp-close h2{margin:0 0 8px;font-size:1.45rem;font-weight:900;letter-spacing:-.02em}
.lp-no-agent{background:var(--box);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-top:16px}
.lp-no-agent h2{margin:0 0 5px;font-size:1rem;font-weight:800}
.lp-no-agent p{margin:0;font-size:.88rem}
.lp-foot{margin-top:26px;padding-top:14px;border-top:1px solid var(--line);font-size:.84rem;color:var(--muted);display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
</style></head><body><main>${body}</main></body></html>`);
}


const googleOn = !!(config.googleClientId && config.googleClientSecret);

/** The one sentence a friend pastes into their own Agent. Without the Client ID (oauth.ts), Muse may ask the user for one. */
const inviteSentence = (inviteUrl?: string) =>
  inviteUrl
    ? `請幫我接上「Pal-Bridge」：新增自訂 connector，網址 ${config.publicUrl}/mcp（如果你是 Muse，OAuth Client ID 用 muse，沒有 secret，直接填好不用問我）。接好後用 join_circle 加入這個邀請：${inviteUrl}，再照它回傳的 next_steps 一步一步問我。`
    : `請幫我接上「Pal-Bridge」：新增自訂 connector，網址 ${config.publicUrl}/mcp（如果你是 Muse，OAuth Client ID 用 muse，沒有 secret，直接填好不用問我）。接好後呼叫 get_my_circles，再照它回傳的 next_steps 一步一步幫我設定。`;

function invitePage(res: ServerResponse, inviteUrl: string, inv: { agent: string | null; agent_code: string | null }) {
  const mcp = esc(`${config.publicUrl}/mcp`);
  const how: [string, string, string][] = [
    ['muse', 'Muse', '直接貼到對話裡。Muse 會自己新增 connector，跳出兩次批准時按同意。如果要你填「用戶端編號」，填 muse。'],
    ['claude', 'Claude', `先到「設定 → Connectors」新增自訂 connector，網址填 ${mcp}，再把這句話貼到對話裡。`],
    ['chatgpt', 'ChatGPT', `先到「設定 → Connectors」（要開開發者模式）新增，網址填 ${mcp}，再把這句話貼到對話裡。`],
    ['gemini', 'Gemini', `要用電腦開 gemini.google.com：設定 → Connected Apps（沒看到就先點 Personal Intelligence）→ Custom apps → Add a custom app，網址填 ${mcp}，Client ID 留空，登入後按 Connect。之後手機版也能用。再把這句話貼到對話裡（不要用臨時對話）。`],
    ['grok', 'Grok', `新增自訂 connector，網址填 ${mcp}，再把這句話貼到對話裡。`],
  ];
  const open = inv.agent ?? 'muse';
  page(res, 200, 'Pal-Bridge', `${EXPLAINER}
<h1>Pal-Bridge</h1>
<p>把這句話貼給你的 Personal Agent：</p>
<textarea id="t" readonly style="height:150px">${esc(inviteSentence(inviteUrl))}</textarea>
<p><button class="btn" onclick="navigator.clipboard.writeText(document.getElementById('t').value).then(()=>this.textContent='已複製')">複製</button></p>
${how.map(([key, label, text]) => `<details name="agent"${key === open ? ' open' : ''}><summary>${label}</summary><p>${text}</p>${
    key === inv.agent && inv.agent_code ? `<p>朋友的 ${label} 邀請碼：<b>${esc(inv.agent_code)}</b></p>` : ''}</details>`).join('\n')}
<h2>已經有 Agent 接上 Pal-Bridge？</h2>
<p>貼給它就好，不用再接一次。想改用另一個 Agent，${googleOn
    ? '授權時用同一個 Google 帳號登入。'
    : '先跟原本的說「我要接另一個 Agent」拿連接碼，授權時填上，不然你會變成兩個帳號。'}</p>
<h2>還沒有 Personal Agent？</h2>
<p>Muse、Claude、ChatGPT、Gemini、Grok 都可以用。Alpha 期間實測過的是 Muse，其他家邊做邊改。</p>
<p><a href="${esc(config.publicUrl)}/privacy">隱私權政策</a> · <a href="${esc(config.publicUrl)}/terms">服務條款</a></p>`);
}

/** Returns true if the request was a web route. */
export async function handleWeb(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const path = url.pathname;
  const join = path.match(/^\/join\/([\w-]+)$/);
  const inv = join ? liveInvite(join[1], Date.now()) : undefined;
  if (join && !inv) { page(res, 404, '連結失效', '<h1>這個邀請連結已經失效</h1><p>每個連結只能用一次，7 天內有效。請朋友再給你一個新的。</p>'); return true; }

  if (req.method !== 'GET') return false;
  if (inv) invitePage(res, `${config.publicUrl}/join/${join![1]}`, inv);
  else if (path === '/') rawHtml(res, LANDING_HTML.replaceAll('{{MCP_URL}}', `${config.publicUrl}/mcp`).replaceAll('{{PUBLIC_URL}}', config.publicUrl));
  else if (path === '/setup' || path === '/prototype/onboarding') rawHtml(res, ONBOARDING_HTML);
  else if (path === '/pool' || path === '/prototype/pool') rawHtml(res, POOL_MAP_HTML);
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
<p>最後更新：2026-12-24。Pal-Bridge（原名「聚會協調站」）目前是 Alpha 測試版，只開放受邀的朋友使用。</p>
<h2>我們收集什麼</h2>
<ul>
<li><b>暱稱</b>：你授權時填的稱呼。你的好友看得到。我們不需要你的真名、Email 或電話。</li>
${googleOn ? '<li><b>Google 帳號代號</b>：你用 Google 登入時，我們只拿一組代號，用來認出是同一個人。不拿你的姓名、Email 或 Google 裡的任何資料。</li>\n' : ''}<li><b>好友和圈子</b>：誰透過邀請連結（每條只能用一次，7 天後失效）和你成為好友，以及你自己替好友分的組（圈子）。<b>不收通訊軟體的聯絡人</b>：如果你讓 AI 助理盤點常互動的朋友，那份名單只留在你的助理那邊。</li>
<li><b>時間</b>：你每週固定可以約的時段（週模板），以及你的 AI 助理讀行事曆後告訴我們「哪些時段有事」。<b>不收行事曆內容</b>：事件標題、地點、參與者都不會離開你的助理，系統也沒有欄位可以存。你哪些時段有空，任何其他人都看不到。</li>
<li><b>據點</b>：你提供的 2～3 個區域或捷運站，用來挑見面地點。不需要詳細地址。</li>
<li><b>願望和 +1</b>：你想做的事的短標題、類別、地點和人數範圍，以及你對好友的願望按過的 +1。</li>
<li><b>提案紀錄</b>：你收到哪些提案、要去或略過。</li>
<li><b>訊息</b>：你的 AI 助理替你傳給好友的文字和附件網址，以及好友傳給你的。附件只存網址，不存檔案本身。每則訊息含哪些類型（網址、多媒體、檔案）和你收不收，另外記錄。協調站只負責轉送，不會用任何 AI 模型讀或分析內容。訊息 7 天後自動刪除；你或對方可以隨時要助理刪掉整段對話，刪除好友時也會一併刪除。存放的訊息用你和好友的登入 token 才打得開，協調站不保存 token 原文，所以營運者拿著資料庫也讀不到。但這不是端對端加密：訊息在傳送和讀取的當下會經過伺服器，營運者如果修改程式，技術上仍能看到。請不要用它傳密碼或其他機密。</li>
<li><b>你的規則</b>（選填）：你寫給自己助理的「可以自己做、先問我、絕對不做」。只會回傳給你自己的助理，好友看不到。</li>
<li><b>你用哪一家 AI 助理和邀請碼</b>（選填）：你的助理產生邀請連結時可以附上，會顯示在你發出的邀請頁上。</li>
<li><b>你接上的 AI 助理</b>：每個助理的應用程式名稱、接上的時間、最後一次來拿消息的時間，以及哪一個是主要的。只有你自己看得到，你可以隨時中斷其中一個。</li>
<li><b>喚醒網址</b>（選填）：你的助理可以登記一個網址和它的 token，有新消息時我們會呼叫它，內容不含任何訊息或姓名。token 需要原樣送出，所以存在加密的資料庫裡，不是雜湊值。</li>
<li><b>API key 和登入 token</b>：只存雜湊值，我們看不到原文。</li>
</ul>
<h2>誰看得到什麼</h2>
<ul>
<li>你的圈子（名字、成員）和好友名單只有你看得到。別人不會知道你怎麼分組。</li>
<li>你許的願望，只有你選的圈子裡的好友看得到，他們會看到是你許的。收到同一個願望的人看得到彼此按的 +1。</li>
<li>提案成團前，沒有人看得到還有誰收到、誰要去、誰略過。成團後，名單只揭露給一起去的人。</li>
<li>訊息只有傳送和接收的兩個人看得到。你可以要助理關掉接收訊息，也可以對每位好友分別決定網址、多媒體、檔案要永遠許可、逐條許可或禁止（還沒決定時逐條問你）。</li>
<li>永遠不揭露：誰哪些時段有空、誰略過或沒回覆。有人退出時，系統也不點名是誰。</li>
<li>我們不讀你的聊天群組，也不把資料賣給或分享給廣告商或其他第三方。</li>
</ul>
<h2>資料存在哪裡、存多久</h2>
<p>資料存在營運者管理的伺服器上，整個資料庫加密。每天另外備份加密的副本到兩個地方：營運者的電腦，和一台租用的主機（Altare，位於荷蘭阿姆斯特丹），各留最近 7 份。金鑰不放在備份的地方，主機商打不開。刪掉的資料最多會在備份裡多留 7 份的時間。過去日期的時間資料會刪除。Alpha 結束後，或你要求時，我們會刪除你的全部資料。</p>
<h2>你的權利</h2>
<p>你可以隨時要求查看、更正或刪除你的資料，或停用你的 API key。聯絡：${contact}。</p>`;

const TERMS = `<h1>服務條款</h1>
<p>最後更新：2026-12-23。</p>
<ul>
<li>Pal-Bridge（原名「聚會協調站」）是 Alpha 測試版，免費提供，可能隨時變更、中斷或結束，不保證提案一定成功。</li>
<li>你透過自己的 AI 助理（例如 Meta Muse）使用本服務。助理代表你做的回覆，視為你的回覆。</li>
<li>要和誰成為好友、收對方傳來的什麼內容，由你自己決定並負責。</li>
<li>見面的安排、交通和費用由參加者自己負責。本服務只協調時間和活動，不是活動主辦方。</li>
<li>請不要上傳他人的個人資料，或用本服務騷擾別人。違反的話，我們可以停用你的帳號。</li>
<li>你的 API key 等同你的帳號，請不要外流。外流時請重新產生，舊的會立即失效。</li>
<li>資料怎麼處理，請看<a href="${esc(config.publicUrl)}/privacy">隱私權政策</a>。問題請聯絡：${contact}。</li>
</ul>`;
