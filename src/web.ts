// Onboarding & Landing Page (One-Pager).
// Hybrid Manifesto Hero + Top CTA -> Old vs New + Data Customs + Playable Dual-View Drama -> Bottom CTA.
// Privacy: invite pages are identical for every circle: no circle name, members, counts, or who sent the invite.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { config } from './config.ts';
import { db } from './db.ts';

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
    'referrer-policy': 'no-referrer',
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

const validToken = (token: string) => !!db.prepare('SELECT 1 FROM circles WHERE invite_token = ?').get(token);

/** The one sentence a friend pastes into their own Agent. */
const inviteSentence = (inviteUrl?: string) =>
  inviteUrl
    ? `請幫我接上「聚會協調站」：新增自訂 connector，網址 ${config.publicUrl}/mcp。接好後用 join_circle 加入這個邀請：${inviteUrl}，再照它回傳的 next_steps 一步一步問我。`
    : `請幫我接上「聚會協調站」：新增自訂 connector，網址 ${config.publicUrl}/mcp。接好後呼叫 get_my_circles，再照它回傳的 next_steps 一步一步幫我設定。`;

function ctaCard(idPrefix: string, title: string, sentence: string, mcpUrl: string): string {
  const escMcp = esc(mcpUrl);
  return `<div class="lp-cta" data-cta="${idPrefix}">
  <div class="lp-cta-top">
    <p class="lp-cta-title">${esc(title)}</p>
    <div class="lp-tabs" role="tablist" aria-label="選擇你的 Personal Agent">
      <button type="button" class="lp-tab" role="tab" aria-selected="true" data-agent="muse">Muse（實測）</button>
      <button type="button" class="lp-tab" role="tab" aria-selected="false" data-agent="claude">Claude</button>
      <button type="button" class="lp-tab" role="tab" aria-selected="false" data-agent="chatgpt">ChatGPT</button>
      <button type="button" class="lp-tab" role="tab" aria-selected="false" data-agent="gemini">Gemini</button>
      <button type="button" class="lp-tab" role="tab" aria-selected="false" data-agent="grok">Grok</button>
    </div>
  </div>
  <p class="lp-step-tip" data-tip="muse">直接貼進 Muse 對話，會自動新增 connector；跳出兩次批准時按同意即可。</p>
  <p class="lp-step-tip" data-tip="claude" hidden>1. 到「設定 → Connectors」新增自訂 connector，網址填 <code>${escMcp}</code>。<br>2. 回到對話貼上下方這句話。</p>
  <p class="lp-step-tip" data-tip="chatgpt" hidden>1. 到「設定 → Connectors」（開啟開發者模式）新增，網址填 <code>${escMcp}</code>。<br>2. 回到對話貼上下方這句話。</p>
  <p class="lp-step-tip" data-tip="gemini" hidden>1. 用電腦開 gemini.google.com：設定 → Connected Apps（沒看到就先點 Personal Intelligence）→ Custom apps → Add a custom app，網址填 <code>${escMcp}</code>，Client ID 留空。之後手機版也能用。<br>2. 回到對話（不要用臨時對話）貼上下方這句話。</p>
  <p class="lp-step-tip" data-tip="grok" hidden>1. 新增自訂 connector，網址填 <code>${escMcp}</code>。<br>2. 回到對話貼上下方這句話。</p>
  <textarea class="lp-prompt" id="${idPrefix}-prompt" readonly aria-label="貼給 Personal Agent 的指令">${esc(sentence)}</textarea>
  <div class="lp-actions">
    <button type="button" class="btn" data-copy-target="${idPrefix}-prompt">複製指令貼給 Agent</button>
    <button type="button" class="btn btn-ghost" data-copy-text="${escMcp}">複製 MCP 網址</button>
  </div>
</div>`;
}

const CTA_SCRIPT = `<script>
(() => {
  const copy = async (text, btn, doneLabel) => {
    const orig = btn.dataset.orig || (btn.dataset.orig = btn.textContent);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    btn.textContent = doneLabel;
    setTimeout(() => { btn.textContent = orig; }, 2200);
  };
  document.querySelectorAll('[data-cta]').forEach((card) => {
    const tabs = card.querySelectorAll('[role="tab"]');
    const tips = card.querySelectorAll('[data-tip]');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const a = tab.dataset.agent;
        tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.agent === a)));
        tips.forEach((p) => { p.hidden = p.dataset.tip !== a; });
      });
    });
    card.querySelectorAll('[data-copy-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = document.getElementById(btn.dataset.copyTarget);
        if (el) copy(el.value, btn, '已複製，去貼給 Agent ✓');
      });
    });
    card.querySelectorAll('[data-copy-text]').forEach((btn) => {
      btn.addEventListener('click', () => copy(btn.dataset.copyText, btn, '已複製 MCP 網址 ✓'));
    });
  });
})();
</script>`;

function landingPage(res: ServerResponse, inviteUrl?: string) {
  const mcpUrl = `${config.publicUrl}/mcp`;
  const sentence = inviteSentence(inviteUrl);
  const kicker = inviteUrl ? '好友邀請你加入 · 聚會協調站' : 'MANIFESTO · 聚會協調站';
  const topCtaTitle = inviteUrl ? '1 分鐘把 MCP 接上 Agent 加入邀請' : '1 分鐘把 MCP 接上你的 Personal Agent';

  page(res, 200, '聚會協調站', `
<header class="lp-hero">
  <span class="lp-kicker">${kicker}</span>
  <h1>我們有 40 個群組，<br>卻越來越難<em>見一面</em>。</h1>
  <p class="lp-hero-sub">把想做的事放進許願池，時間交給各自的 Personal Agent 私下對好。不開投票、不攤開行事曆、按略過也沒人知道。</p>
  ${ctaCard('top', topCtaTitle, sentence, mcpUrl)}
  <a class="lp-jump" href="#how-it-works">↓ 往下看：怎麼保護隱私？一場週六約局怎麼發生？</a>
</header>

${EXPLAINER}

<section id="get-started" class="lp-close" aria-labelledby="lp-bottom-cta">
  <h2 id="lp-bottom-cta">把時間還給見面，不要花在喬時間。</h2>
  <p>授權只填暱稱、不用帳號密碼，也不用碰 API key。</p>
  ${ctaCard('bot', '複製這句話貼給你的 Personal Agent', sentence, mcpUrl)}
  <div class="lp-no-agent">
    <h2>還沒有 Personal Agent？</h2>
    <p>支援自訂 MCP 的 Personal Agent（Muse、Claude、ChatGPT、Gemini、Grok）都可以用，好友之間也能混用不同廠牌。Alpha 期間實測過的是 Muse，其他家邊做邊改。</p>
  </div>
</section>

<footer class="lp-foot">
  <span>聚會協調站 · Alpha</span>
  <span><a href="${esc(config.publicUrl)}/privacy">隱私權政策</a> · <a href="${esc(config.publicUrl)}/terms">服務條款</a></span>
</footer>
${CTA_SCRIPT}`);
}

/** Returns true if the request was a web route. */
export async function handleWeb(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const path = url.pathname;
  const join = path.match(/^\/join\/([\w-]+)$/);
  const circle = join && validToken(join[1]) ? join[1] : undefined;
  if (join && !circle) { page(res, 404, '連結失效', '<h1>這個邀請連結已經失效</h1>'); return true; }

  if (req.method !== 'GET') return false;
  if (circle) landingPage(res, `${config.publicUrl}/join/${circle}`);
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
