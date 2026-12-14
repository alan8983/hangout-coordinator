// Onboarding. The invite page shows the explainer animation, then one sentence to paste into any Agent; the Agent
// connects over OAuth (oauth.ts asks for the nickname) and calls join_circle, which returns the setup steps.
// ponytail: the nickname -> API key form (POST) stays for Agents without OAuth and for the tests; drop it once unused.
// Privacy: invite pages are the same for every circle: no circle name, members, counts, or who sent the invite.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { config } from './config.ts';
import { db } from './db.ts';
import { createUser, issueKey, shortText } from './auth.ts';
import { joinCircle } from './engine.ts';

// Inline SVG + CSS + JS, no external requests.
const EXPLAINER = readFileSync(new URL('./explainer.html', import.meta.url), 'utf8');

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function page(res: ServerResponse, status: number, title: string, body: string) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
  });
  res.end(`<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
:root{color-scheme:light dark;--fg:#1c1c1e;--bg:#fafaf7;--muted:#6b6b70;--accent:#1f6f5c;--box:#fff;--line:#ddd}
@media (prefers-color-scheme:dark){:root{--fg:#ececee;--bg:#161618;--muted:#9a9aa0;--accent:#5cc3a6;--box:#202023;--line:#333}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,"Noto Sans TC",sans-serif}
main{max-width:560px;margin:0 auto;padding:48px 16px}
h1{font-size:1.5rem;margin:0 0 16px}
p{color:var(--muted)}
.btn{display:inline-block;background:var(--accent);color:#fff;border:0;border-radius:8px;padding:12px 20px;font:inherit;text-decoration:none;cursor:pointer}
textarea{width:100%;box-sizing:border-box;height:340px;background:var(--box);color:var(--fg);border:1px solid var(--line);border-radius:8px;padding:12px;font:14px/1.5 ui-monospace,monospace}
</style></head><body><main>${body}</main></body></html>`);
}

const validToken = (token: string) => !!db.prepare('SELECT 1 FROM circles WHERE invite_token = ?').get(token);

export function setupText(key: string): string {
  return `請幫我接上「聚會協調站」：

1. 新增自訂 connector
   - 名稱：聚會協調站
   - 網址：${config.publicUrl}/mcp
   - API key：${key}

2. 接好後呼叫 get_my_circles，照它回傳的 next_steps 一步一步問我。`;
}

/** The one sentence a friend pastes into their own Agent. */
const inviteSentence = (inviteUrl: string) =>
  `請幫我接上「聚會協調站」：新增自訂 connector，網址 ${config.publicUrl}/mcp。接好後用 join_circle 加入這個邀請：${inviteUrl}，再照它回傳的 next_steps 一步一步問我。`;

function invitePage(res: ServerResponse, inviteUrl: string) {
  const mcp = esc(`${config.publicUrl}/mcp`);
  page(res, 200, '聚會協調站', `${EXPLAINER}
<h1>聚會協調站</h1>
<p>把這句話貼給你的 Personal Agent：</p>
<textarea id="t" readonly style="height:120px">${esc(inviteSentence(inviteUrl))}</textarea>
<p><button class="btn" onclick="navigator.clipboard.writeText(document.getElementById('t').value).then(()=>this.textContent='已複製')">複製</button></p>
<details name="agent" open><summary>Muse</summary><p>直接貼到對話裡。Muse 會自己新增 connector，跳出兩次批准時按同意。</p></details>
<details name="agent"><summary>Claude</summary><p>先到「設定 → Connectors」新增自訂 connector，網址填 ${mcp}，再把這句話貼到對話裡。</p></details>
<details name="agent"><summary>ChatGPT</summary><p>先到「設定 → Connectors」（要開開發者模式）新增，網址填 ${mcp}，再把這句話貼到對話裡。</p></details>
<details name="agent"><summary>Grok</summary><p>新增自訂 connector，網址填 ${mcp}，再把這句話貼到對話裡。</p></details>
<h2>還沒有 Personal Agent？</h2>
<p>Muse、Claude、ChatGPT、Grok 都可以用。Alpha 期間實測過的是 Muse，其他家邊做邊改。</p>
<p><a href="${esc(config.publicUrl)}/privacy">隱私權政策</a> · <a href="${esc(config.publicUrl)}/terms">服務條款</a></p>`);
}

// GET only shows a form: chat apps fetch links for previews, and that must not create anyone.
function joinForm(res: ServerResponse, heading: string, action: string) {
  page(res, 200, '聚會協調站', `<h1>${heading}</h1>
<form method="post" action="${esc(action)}">
<p><input name="name" required maxlength="20" placeholder="朋友怎麼叫你" autocomplete="nickname"
 style="font:inherit;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--box);color:var(--fg)"></p>
<p><button class="btn">取得設定文字</button></p>
</form>
<p><a href="${esc(config.publicUrl)}/privacy">隱私權政策</a> · <a href="${esc(config.publicUrl)}/terms">服務條款</a></p>`);
}

async function formBody(req: IncomingMessage): Promise<URLSearchParams> {
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 10_000) break; }
  return new URLSearchParams(raw);
}

/** Returns true if the request was a web route. */
export async function handleWeb(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const path = url.pathname;
  const join = path.match(/^\/join\/([\w-]+)$/);
  const circle = join && validToken(join[1]) ? join[1] : undefined;
  if (join && !circle) { page(res, 404, '連結失效', '<h1>這個邀請連結已經失效</h1>'); return true; }

  if (req.method === 'GET') {
    if (path === '/') joinForm(res, '聚會協調站', `${config.publicUrl}/`);
    else if (circle) invitePage(res, `${config.publicUrl}/join/${circle}`);
    else if (path === '/privacy') page(res, 200, '隱私權政策', PRIVACY);
    else if (path === '/terms') page(res, 200, '服務條款', TERMS);
    else return false;
    return true;
  }

  if (req.method === 'POST' && (path === '/' || circle)) {
    const name = shortText((await formBody(req)).get('name') ?? '');
    if (!name) { page(res, 400, '錯誤', '<h1>請填一個暱稱</h1><p>20 字以內，不要放網址。</p>'); return true; }
    // ponytail: no login, so opening the link twice makes a second account. Alpha friends get told; OAuth fixes it.
    const user = createUser(name);
    const joined = circle ? joinCircle(user.id, circle, Date.now()) : null;
    page(res, 200, '聚會協調站', `<h1>${joined && typeof joined !== 'string' ? `你和 ${esc(joined.inviter)} 成為好友` : '帳號已建立'}</h1>
<p>把下面整段複製，貼給你的 AI 助理。這段文字只會出現這一次，不要分享給別人。</p>
<textarea id="t" readonly>${esc(setupText(issueKey(user.id)))}</textarea>
<p><button class="btn" onclick="navigator.clipboard.writeText(document.getElementById('t').value).then(()=>this.textContent='已複製')">複製</button></p>`);
    return true;
  }
  return false;
}

// --- policy pages (also used for the Muse Connector Platform submission) ---
const contact = config.contactEmail
  ? `<a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a>`
  : '邀請你加入的朋友（Alpha 期間由營運者直接處理）';

const PRIVACY = `<h1>隱私權政策</h1>
<p>最後更新：2026-12-15。聚會協調站目前是 Alpha 測試版，只開放受邀的朋友使用。</p>
<h2>我們收集什麼</h2>
<ul>
<li><b>暱稱</b>：你授權時填的稱呼。你的好友看得到。我們不需要你的真名、Email 或電話。</li>
<li><b>好友和圈子</b>：誰透過邀請連結和你成為好友，以及你自己替好友分的組（圈子）。<b>不收通訊軟體的聯絡人</b>：如果你讓 AI 助理盤點常互動的朋友，那份名單只留在你的助理那邊。</li>
<li><b>時間</b>：你每週固定可以約的時段（週模板），以及你的 AI 助理讀行事曆後告訴我們「哪些時段有事」。<b>不收行事曆內容</b>：事件標題、地點、參與者都不會離開你的助理，系統也沒有欄位可以存。你哪些時段有空，任何其他人都看不到。</li>
<li><b>據點</b>：你提供的 2～3 個區域或捷運站，用來挑見面地點。不需要詳細地址。</li>
<li><b>願望和 +1</b>：你想做的事的短標題、類別、地點和人數範圍，以及你對好友的願望按過的 +1。</li>
<li><b>提案紀錄</b>：你收到哪些提案、要去或略過。</li>
<li><b>API key 和登入 token</b>：只存雜湊值，我們看不到原文。</li>
</ul>
<h2>誰看得到什麼</h2>
<ul>
<li>你的圈子（名字、成員）和好友名單只有你看得到。別人不會知道你怎麼分組。</li>
<li>你許的願望，只有你選的圈子裡的好友看得到，他們會看到是你許的。收到同一個願望的人看得到彼此按的 +1。</li>
<li>提案成團前，沒有人看得到還有誰收到、誰要去、誰略過。成團後，名單只揭露給一起去的人。</li>
<li>永遠不揭露：誰哪些時段有空、誰略過或沒回覆。有人退出時，系統也不點名是誰。</li>
<li>我們不讀你的聊天群組，也不把資料賣給或分享給廣告商或其他第三方。</li>
</ul>
<h2>資料存在哪裡、存多久</h2>
<p>資料存在營運者管理的伺服器上，整個資料庫加密。過去日期的時間資料會刪除。Alpha 結束後，或你要求時，我們會刪除你的全部資料。</p>
<h2>你的權利</h2>
<p>你可以隨時要求查看、更正或刪除你的資料，或停用你的 API key。聯絡：${contact}。</p>`;

const TERMS = `<h1>服務條款</h1>
<p>最後更新：2026-12-15。</p>
<ul>
<li>聚會協調站是 Alpha 測試版，免費提供，可能隨時變更、中斷或結束，不保證提案一定成功。</li>
<li>你透過自己的 AI 助理（例如 Meta Muse）使用本服務。助理代表你做的回覆，視為你的回覆。</li>
<li>見面的安排、交通和費用由參加者自己負責。本服務只協調時間和活動，不是活動主辦方。</li>
<li>請不要上傳他人的個人資料，或用本服務騷擾別人。違反的話，我們可以停用你的帳號。</li>
<li>你的 API key 等同你的帳號，請不要外流。外流時請重新產生，舊的會立即失效。</li>
<li>資料怎麼處理，請看<a href="${esc(config.publicUrl)}/privacy">隱私權政策</a>。問題請聯絡：${contact}。</li>
</ul>`;
