// Onboarding: the only web page. Google login -> (join circle) -> API key -> text to paste into Muse.
// Privacy: pages show the circle name only. Never members, counts, or who sent the invite.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomBytes } from 'node:crypto';
import { config } from './config.ts';
import { db } from './db.ts';
import { createUser, issueKey } from './auth.ts';

type Profile = { sub: string; name: string; email: string | null };
type Circle = { id: string; name: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const secure = config.publicUrl.startsWith('https://');

function page(res: ServerResponse, status: number, title: string, body: string) {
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

const circleByToken = (token: string) =>
  db.prepare('SELECT id, name FROM circles WHERE invite_token = ?').get(token) as Circle | undefined;

function cookie(req: IncomingMessage, name: string): string | undefined {
  return req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(name + '='))?.slice(name.length + 1);
}

function redirect(res: ServerResponse, location: string, setCookie?: string) {
  res.writeHead(302, { location, ...(setCookie ? { 'set-cookie': setCookie } : {}) });
  res.end();
}

export function setupText(key: string): string {
  return `請幫我接上「聚會協調站」，照順序做：

1. 新增自訂 connector
   - 名稱：聚會協調站
   - 網址：${config.publicUrl}/mcp
   - API key：${key}

2. 建立一個每小時執行一次的排程任務，名稱「聚會協調站：檢查新消息」，內容是：
   a. 呼叫聚會協調站的 get_updates。回傳的每一筆都有 id。有你之前沒通知過我的 id，就推播給我，照它的 message 寫；如果是提案，問我「要去」還是「略過」。成團了就在我的行事曆寫一筆私人事件，不要加來賓；訊息說要刪掉事件的，就把那筆刪掉。沒有新的就不要通知我。
   b. 如果距離上次上傳空檔已經超過 6 小時，讀我從今天起未來 ${config.leadMaxDays} 天的行事曆，換算成時段後呼叫 upload_availability。只傳有空的時段，不要傳任何事件的標題、地點或參與者。

3. 問我 2～3 個據點：家、公司，還有一個常去的地方（選填）。寫到區或捷運站就好，呼叫 set_anchors 存起來。

4. 之後我說想做什麼（例如「想看沙丘 3」），就用 add_wish 幫我登記，人數上下限你先推斷，再跟我確認。我說某個時段很閒，就把那個時段改成 active 重新上傳。

5. 我說某個行程去不了（例如「週五去不了」），用 list_my_plans 找出是哪一個，跟我確認後呼叫 withdraw_from_plan，再刪掉行事曆上那筆事件。不用幫我跟朋友解釋。`;
}

// Creates or finds the user, joins the circle, and shows the right page.
function finish(res: ServerResponse, profile: Profile, inviteToken: string, rekey: boolean) {
  const circle = inviteToken ? circleByToken(inviteToken) : undefined;
  if (inviteToken && !circle) return page(res, 404, '連結失效', '<h1>這個邀請連結已經失效</h1>');

  let user = db.prepare('SELECT id, display_name, api_key_hash FROM users WHERE google_sub = ?').get(profile.sub) as
    | { id: string; display_name: string; api_key_hash: string | null }
    | undefined;
  if (!user) user = { ...createUser(profile.name, profile.sub, profile.email), api_key_hash: null };
  if (circle) db.prepare('INSERT OR IGNORE INTO memberships (circle_id, user_id) VALUES (?, ?)').run(circle.id, user.id);

  const heading = circle ? `已加入「${esc(circle.name)}」` : '帳號已建立';
  if (user.api_key_hash && !rekey) {
    const again = `${config.publicUrl}/auth/start?rekey=1`;
    return page(res, 200, '聚會協調站', `<h1>${heading}</h1>
<p>你的 Muse 已經接好了，新的圈子會自動出現。</p>
<p><a href="${esc(again)}">重新產生設定文字</a>（舊的 key 會失效，要重新貼給 Muse）</p>`);
  }
  const key = issueKey(user.id);
  return page(res, 200, '聚會協調站', `<h1>${heading}</h1>
<p>把下面整段複製，貼給你的 Muse。這段文字只會出現這一次。</p>
<textarea id="t" readonly>${esc(setupText(key))}</textarea>
<p><button class="btn" onclick="navigator.clipboard.writeText(document.getElementById('t').value).then(()=>this.textContent='已複製')">複製</button></p>`);
}

async function googleProfile(code: string): Promise<Profile> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.googleClientId,
      client_secret: config.googleClientSecret,
      redirect_uri: `${config.publicUrl}/auth/callback`,
      grant_type: 'authorization_code',
    }),
  });
  if (!r.ok) throw new Error(`google token exchange failed: ${r.status}`);
  const { id_token } = (await r.json()) as { id_token: string };
  // The id_token came straight from Google's token endpoint over TLS, so the signature check can be skipped
  // (per Google's OpenID Connect docs). Still check who it was issued for.
  const claims = JSON.parse(Buffer.from(id_token.split('.')[1], 'base64url').toString());
  if (claims.aud !== config.googleClientId) throw new Error('id_token audience mismatch');
  return { sub: `google:${claims.sub}`, name: claims.name ?? claims.email ?? '朋友', email: claims.email ?? null };
}

/** Returns true if the request was a web route. */
export async function handleWeb(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const path = url.pathname;
  if (req.method !== 'GET') return false;

  if (path === '/') {
    page(res, 200, '聚會協調站', `<h1>聚會協調站</h1>
<p>把「跟朋友約時間」交給你的 AI 助理。它會幫你配出「什麼時候、跟誰、做什麼」，你只要決定要不要去。</p>
<p><a class="btn" href="${esc(config.publicUrl)}/auth/start">用 Google 帳號開始</a></p>
<p><a href="${esc(config.publicUrl)}/privacy">隱私權政策</a> · <a href="${esc(config.publicUrl)}/terms">服務條款</a></p>`);
    return true;
  }

  if (path === '/privacy') { page(res, 200, '隱私權政策', PRIVACY); return true; }
  if (path === '/terms') { page(res, 200, '服務條款', TERMS); return true; }

  const join = path.match(/^\/join\/([\w-]+)$/);
  if (join) {
    const circle = circleByToken(join[1]);
    if (!circle) page(res, 404, '連結失效', '<h1>這個邀請連結已經失效</h1>');
    else page(res, 200, circle.name, `<h1>加入「${esc(circle.name)}」</h1>
<p><a class="btn" href="${esc(config.publicUrl)}/auth/start?invite=${esc(join[1])}">用 Google 帳號加入</a></p>`);
    return true;
  }

  if (path === '/auth/start') {
    const invite = url.searchParams.get('invite') ?? '';
    if (!/^[\w-]*$/.test(invite)) { page(res, 400, '錯誤', '<h1>連結格式不對</h1>'); return true; }
    // state = nonce.invite.rekey, mirrored in an HttpOnly cookie to block login CSRF.
    const state = `${randomBytes(16).toString('base64url')}.${invite}.${url.searchParams.get('rekey') === '1' ? 1 : 0}`;
    const setCookie = `oauth_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${secure ? '; Secure' : ''}`;
    const google = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    google.search = new URLSearchParams({
      client_id: config.googleClientId,
      redirect_uri: `${config.publicUrl}/auth/callback`,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    }).toString();
    redirect(res, google.toString(), setCookie);
    return true;
  }

  if (path === '/auth/callback') {
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    if (!state || !code || state !== cookie(req, 'oauth_state')) {
      page(res, 400, '登入失敗', '<h1>登入失敗，請重新點一次邀請連結</h1>');
      return true;
    }
    const [, invite, rekey] = state.split('.');
    const profile = await googleProfile(code);
    res.setHeader('set-cookie', `oauth_state=; Path=/; Max-Age=0${secure ? '; Secure' : ''}`);
    finish(res, profile, invite, rekey === '1');
    return true;
  }

  if (path === '/auth/dev' && config.devLogin) {
    const name = url.searchParams.get('name') ?? 'dev';
    finish(res, { sub: `dev:${name}`, name, email: null }, url.searchParams.get('invite') ?? '', url.searchParams.get('rekey') === '1');
    return true;
  }

  return false;
}

// --- policy pages (also used for the Muse Connector Platform submission) ---
const contact = config.contactEmail
  ? `<a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a>`
  : '邀請你加入的朋友（Alpha 期間由營運者直接處理）';

const PRIVACY = `<h1>隱私權政策</h1>
<p>最後更新：2026-12-11。聚會協調站目前是 Alpha 測試版，只開放受邀的朋友圈使用。</p>
<h2>我們收集什麼</h2>
<ul>
<li><b>帳號</b>：Google 帳號的識別碼、名字、Email。名字只會在成團後，讓一起去的人看到。</li>
<li><b>空檔</b>：你的 AI 助理換算後的粗時段（例如「12/20 晚餐有空」）。<b>不收行事曆內容</b>：事件標題、地點、參與者都不會離開你的助理，系統也沒有欄位可以存。</li>
<li><b>據點</b>：你提供的 2～3 個區域或捷運站，用來挑見面地點。不需要詳細地址。</li>
<li><b>願望</b>：你想做的事和人數範圍。</li>
<li><b>提案紀錄</b>：你收到哪些提案、要去或略過。</li>
<li><b>API key</b>：只存雜湊值，我們看不到原文。</li>
</ul>
<h2>誰看得到什麼</h2>
<ul>
<li>圈子成員名單不公開，連人數都不顯示。</li>
<li>提案成團前，沒有人看得到誰收到、誰要去、誰略過。成團後，名單只揭露給一起去的人。</li>
<li>永遠不揭露：誰發起的、誰略過或沒回覆。有人退出時，系統也不點名是誰。</li>
<li>我們不讀你的聊天群組，也不把資料賣給或分享給廣告商或其他第三方。</li>
</ul>
<h2>資料存在哪裡、存多久</h2>
<p>資料存在營運者管理的伺服器上。空檔只保留未來幾天，過期的不再使用。Alpha 結束後，或你要求時，我們會刪除你的全部資料。</p>
<h2>你的權利</h2>
<p>你可以隨時要求查看、更正或刪除你的資料，或停用你的 API key。聯絡：${contact}。</p>`;

const TERMS = `<h1>服務條款</h1>
<p>最後更新：2026-12-11。</p>
<ul>
<li>聚會協調站是 Alpha 測試版，免費提供，可能隨時變更、中斷或結束，不保證提案一定成功。</li>
<li>你透過自己的 AI 助理（例如 Meta Muse）使用本服務。助理代表你做的回覆，視為你的回覆。</li>
<li>見面的安排、交通和費用由參加者自己負責。本服務只協調時間和活動，不是活動主辦方。</li>
<li>請不要上傳他人的個人資料，或用本服務騷擾別人。違反的話，我們可以停用你的帳號。</li>
<li>你的 API key 等同你的帳號，請不要外流。外流時請重新產生，舊的會立即失效。</li>
<li>資料怎麼處理，請看<a href="${esc(config.publicUrl)}/privacy">隱私權政策</a>。問題請聯絡：${contact}。</li>
</ul>`;
