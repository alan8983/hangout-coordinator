# Pal-Bridge 技術選型與實作計畫

> **2026-12-23：現行的階段和待辦以 [SCOPE.md](SCOPE.md)「分階段實行」為準。** 下面是專案還叫「聚會協調站」時的 v2 計畫（2026-12-13），資料模型、tools、配對規則都是當時的紀錄，現況看程式碼。可調參數的現行版本見 `docs/ALPHA.md`。

## 接下來的實作順序（2026-12-23）

| 順序 | 內容 | 階段 | 驗收 |
|---|---|---|---|
| 1 | 兩個人、兩家 Agent 實測 | Phase 1 | `docs/ALPHA.md` 第一輪全部走完 |
| 2 | （2026-12-26 完成）新手引導只問 Phase 1 需要的事：`nextSteps`（`src/tools.ts`）不問週模板、行事曆、據點，也不引導建圈子、盤點 30 個帳號 | Phase 1 | `npm test`；新使用者接上後只被問要邀哪位朋友、好友權限 |
| 3 | 註冊次數限制、暱稱相同時提醒、登入 token 到期 | Phase 1，開放給陌生人之前 | `npm test` |
| 4 | 真正的登入：Google 登入程式已完成（2026-12-24），剩建金鑰和實測，步驟見 `docs/ALPHA.md`「開啟 Google 登入」 | Phase 1，開放給陌生人之前 | 換瀏覽器也能登回同一個帳號 |
| 5 | 主要 Agent 超過 3 小時沒動靜，自動由別的 Agent 接手 | Phase 1，開放給陌生人之前 | `npm test` |
| 6 | 一圈 3～5 人實測；交通時間過濾；合併多個 Agent 的行事曆 | Phase 2 | SCOPE.md 的 Phase 2 過關條件 |

以下是 v2 的紀錄。

範圍以當時 SCOPE.md「Alpha」的 6 個流程步驟為準。

## 技術選型

| 項目 | 選擇 | 理由 |
|---|---|---|
| 語言 | TypeScript，Node 22 直接跑 `.ts`（內建 type stripping，不用 build） | 官方 MCP SDK 是 TS 最完整；免編譯步驟 |
| MCP | `@modelcontextprotocol/sdk` 1.32，streamable HTTP，**stateless**（每個請求新建 server） | 跟 spike 同一套；不用管 session |
| 資料庫 | SQLite，用 Node 內建 `node:sqlite`，放 Railway volume | 3～5 人、單一程序，零依賴。`ponytail:` 要多台機器時換 Postgres |
| 部署 | Alpha：Oracle VM，單一常駐程序，Caddy 掛在 `tac-vm.duckdns.org/hangout/` 底下（Muse 已確認接受這個網域）。Open Beta 前再評估搬到 Railway | 常駐程序可以用 `setInterval` 每分鐘跑一次「tick」（冷卻結束、期限到期、補人）。Vercel Hobby 的 cron 一天只能跑一次，還要另外接資料庫 |
| 登入 | **Alpha 不登入**（2026-12-12 決定）：點邀請連結、填暱稱、發 key。key 就是身分，Muse 呼叫時也不帶其他身分。正式上架改用官方 connector 的 OAuth，登入方式（傾向 Meta 帳號）到時再定 | Muse 使用者不一定有 Google 帳號；Google 的 Testing 模式還要逐一加測試使用者 |
| 協調站內的 AI | **不用 LLM**。自然語言（「想看沙丘 3」、推斷人數上下限）全交給 Muse，協調站只收結構化資料 | 少一個依賴和成本；配對規則是確定性的，好測 |
| 外部依賴總數 | `@modelcontextprotocol/sdk`、`zod` | |

## 隱私規則落在哪裡（設計階段就做）

1. **行事曆**：`report_calendar` 只收 `{date, slot}` 的「有事」標記和「檢查到哪一天」，zod `strict()` 拒絕多餘欄位。有沒有空由協調站用週模板減掉有事的時段算出來，不存、也不回傳給任何人。過去日期的有事和很閒標記每分鐘刪除。
2. **名單**：沒有任何 tool 回傳圈子成員或人數。`get_my_circles` 只回圈子名稱和「已開始配對／還在等人加入」。
3. **提案輸出只有一個出口**：所有提案都經過 `viewFor(userId, proposal)` 轉成給該使用者看的樣子。這個函式只輸出：活動、時段、地點、自己的回覆狀態；成團後才加上「確定要去的人的顯示名稱」。`is_seed`、別人的回覆狀態、人數、配對分數永遠不輸出。
4. **略過＝沒回覆**：資料上兩者同一個狀態（`invited`），只另外記「這個人不想再看到這個提案」，配對和補人邏輯都不看它。
5. **訊息文案固定**：沒成團、被刷掉都回「這次時間沒對上」；取消回「這次行程有變，下次再約」；退出只說「人數有變動，現在是你和 B」。文案集中在一個常數表。
6. **API key** 只存 sha256 雜湊。
7. **一支隱私檢查腳本**（流程 6）：模擬 4 人跑完整輪，斷言每個 tool 的回傳裡找不到別人的 user id、`seed`、`skip`、成員人數等字樣。

## 資料模型（SQLite）

```
users(id, google_sub, display_name, email, api_key_hash, created_at)
circles(id, name, invite_token, created_at)
memberships(circle_id, user_id)                       -- 永不對外輸出
anchors(user_id, kind[home|work|other], label)        -- 據點，Alpha 先存文字
templates(user_id, weekday, slot)                     -- 週模板：每週固定可以約的格子
busy(user_id, date, slot)                             -- 行事曆上有事的格子，過去的刪除
very_free(user_id, date, slot)                        -- 主人說特別想找人的格子（種子），過去的刪除
interests(user_id, category, level[like|no]), tags(user_id, tag)
wishes(id, user_id, circle_id NULL=全部圈子, text, place NULL, min, max, level, active)
proposals(id, circle_id, wish_id, date, slot, place, min, max,
          status[open|cooling|confirmed|expired|cancelled],
          deadline_at, cooling_until, created_at)
proposal_members(proposal_id, user_id, is_seed, state[invited|accepted|withdrawn|cut],
                 hidden, score, pushed_at)            -- 永不整列對外輸出
events(id, user_id, proposal_id, kind, created_at)    -- 給使用者的通知事件，id 穩定不變
```

**`get_updates` 必須是純讀取。** Muse 規範：同時讀和寫的 tool 一律算 Write，而 Write 在無人值守的排程裡可能要批准。所以 `get_updates` 不在伺服器端標「已送出」，只回傳最近 N 小時的事件，每筆有穩定的 id，由 Muse 記住哪些通知過（spike 會驗證 Muse 做不做得到）。Email 兜底需要的「已讀」訊號，Open Beta 再用回覆動作推斷。

## MCP tools（Alpha）

| tool | 用途 | 對應流程 |
|---|---|---|
| `create_circle(name)` | 回傳邀請連結 | 1 |
| `get_my_circles()` | 名稱＋是否已開始配對 | 1 |
| `set_anchors(...)` | 2～3 個據點 | 1 |
| `set_weekly_pattern` / `report_calendar` / `set_very_free` / `set_interests` / `get_my_settings` | 週模板、行事曆有事標記、很閒、興趣 | 2 |
| `add_wish` / `list_my_wishes` / `remove_wish` | 願望 | 2 |
| `get_updates()` | **排程每小時呼叫**：新提案、成團名單、人數變動、沒對上 | 3、4、5 |
| `respond_to_proposal(id, join\|skip)` | 回覆 | 4 |
| `withdraw(id)` | 退出 | 5 |

讀寫分類（送審要附）：見 `docs/SUBMISSION.md`。會通知到別人的 `withdraw_from_plan` 應報 Sensitive write（每次都要批准，不能設 Always allow）。

加入圈子不是 tool，是 onboarding 頁：`/join/:token` 顯示暱稱表單（GET 不建任何東西，避免聊天軟體的連結預覽建出帳號）→ 送出後建帳號、加入圈子、發 key → 顯示貼給 Muse 的設定文字。
成團時 `get_updates` 回傳活動資訊，並附指示請 Muse 寫一筆**私人事件、不加來賓**；退出或取消時請 Muse 刪掉。

## 配對規則 v0（每次 tick 跑）

1. 只看人數 ≥ `MIN_CIRCLE_SIZE` 的圈子。
2. **種子願望**：願望主人有空的時段裡，找同圈子也有空的人；人數（含主人）≥ 願望下限就開提案，挑「主動等級的人最多、最早」的那個時段。一個願望同時只有一個進行中的提案。
3. **種子空檔**（很閒但沒指定活動）：從同圈子其他人的願望裡挑一個，條件是願望主人那個時段也有空。
4. **只有被動**：不提案，留空。2026-12-13 拿掉 `browse_options`／`start_option`：反覆查就能拼出朋友哪些時段有空（SCOPE v2 核心原則 4）。
5. 限制：每人每週推播上限（自己是種子不算）、同一人同一時段只有一個待回覆提案（種子優先）、提前量在設定範圍內。
6. 結案：接受人數到下限 → 進冷卻 → 冷卻結束成團；超過上限依分數取前幾名，其餘標 `cut`；期限到了沒成團 → `expired`。
7. 退出：活動前 `REFILL_BEFORE_EVENT_HOURS` 以上 → 從同提案 `invited` 的人裡補（補進來的人收到的是一般提案）→ 補不到就從圈子願望裡找適合剩下人數的改提案 → 再不行就取消。

## 可調參數（環境變數，括號內是 Alpha 建議值）

| 參數 | 正式值 | Alpha |
|---|---|---|
| `LEAD_MIN_HOURS` 最早提前多久推 | 24 | 2 |
| `LEAD_MAX_DAYS` 最晚提前多久推 | 14 | 7 |
| `REPLY_WINDOW_HOURS` 推出後回覆期限 | 24 | 2 |
| `REPLY_BEFORE_EVENT_HOURS` 活動前截止 | 12 | 1 |
| `COOLDOWN_MINUTES` 成團冷卻 | 60 | 10 |
| `REFILL_BEFORE_EVENT_HOURS` 補人截止 | 24 | 1 |
| `WISH_POOL_DAYS` 願望到期天數（v3） | 30 | 30 |
| `TICK_SECONDS` | 60 | 60 |

時段對應時間（台北時區）：早餐 07、上午 09、午餐 12、下午 14、晚餐 18、夜間 21、凌晨 00 點開始。
注意：Muse 每小時才拉一次，回覆期限最少要留 1 小時以上。

## 實作切分（每段結束都有一支可跑的檢查）

| 段 | 內容 | 驗收 |
|---|---|---|
| S1 | 骨架：config、SQLite schema、API key 驗證、MCP server、部署 Railway | `check` 腳本對線上跑通 |
| S2 | 建圈、onboarding 頁（暱稱、發 key、設定文字）、據點 | 流程 1 |
| S3 | 空檔上傳、願望 CRUD | 流程 2 |
| S4 | 配對、`get_updates`、回覆、tick（冷卻／成團／過期）、`viewFor` | 流程 3、4 |
| S5 | 退出 → 補人／改提案／取消 | 流程 5 |
| S6 | 隱私檢查腳本、Alpha 操作手冊、Connector Platform 送審資料（隱私權政策頁、服務條款頁、產品網站都掛在 onboarding 站上；tool 文件含讀寫分類、rate limit、錯誤處理；資料處理問卷草稿） | 流程 6 |

預估 S1～S6 共 4～5 個工作天，留 1～2 天給真實圈子跑。

## 流量與擴充路線

**流量估算**：每人的 Muse 每小時拉一次，stateless 模式下一次拉約 4 個 HTTP 請求（initialize、initialized、tools/list、tools/call），加上對話中的呼叫，每人每天約 100 個請求。

| 使用者數 | 平均 | 如果 Muse 全部在整點同一分鐘觸發 |
|---|---|---|
| 1,000 | ~1 req/s | ~70 req/s |
| 10,000 | ~12 req/s | ~670 req/s |
| 100,000 | ~120 req/s | ~6,700 req/s |

**真正的壓力是整點尖峰，不是平均量。** Muse 的排程是對齊整點，還是對齊每個人建立排程的時間，目前不知道；spike 的 `/calls` 時間戳可以看出來。

**設計上已經避開的瓶頸**：
- 請求路徑只做便宜的讀取（`get_updates` 是一個「user_id＋時間」的索引查詢），而且 stateless，任何一台都能接任何請求。
- 重的工作（配對）在背景 tick 裡跑，以圈子為單位（每圈 3～30 人），跟請求量無關，可以平行。

**升級路線（照實際量觸發，不預先做）**：

| 觸發條件 | 動作 |
|---|---|
| 約 5,000 人，或整點 p95 > 300ms | SQLite 換 Postgres；API 開多台 replica；tick 改成只在一台跑（環境變數開關） |
| 約 50,000 人 | `get_updates` 的結果預先算好放快取，請求只讀快取 |
| 整點尖峰打不住 | API 層搬到 Cloudflare Workers 這類按請求計費、沒有冷啟動的平台 |

**即時性**：使用者看到提案的延遲由 Muse 每小時拉一次決定（最多約 60 分鐘），伺服器 50ms 或 300ms 都不影響體感。所以 Alpha 不需要為延遲優化。

**成本（概估，以官方最新報價為準）**：運算很便宜，Alpha 每月約 5 美元，1 萬人等級每月數十美元。會變貴的是 **Google Maps 交通 API**：按次計費，每個提案要算每個人的交通時間，量大時會是最大開銷，SCOPE 已經寫好到時改用站點時間矩陣快取。

## Alpha 刻意不做

- **Email 兜底**：不在 Alpha 6 步驟裡；Open Beta 前補（需要寄件網域）。
- **交通時間過濾（Google Maps Routes API）**：Alpha 對象是 3～5 個熟朋友，先不過濾；地點用願望自帶的地點，沒有就用「最遠那人」的直覺挑法交給 Muse 建議。要在 Alpha 就驗 Maps 再說，約多半天。
- 多機部署、rate limit、管理後台。

## 需要 Alan 準備的

1. 在 VM 的 `~/hangout-data/env` 填 `CONTACT_EMAIL`，再執行 `systemctl --user restart hangout`。（原本的 Google OAuth client 不需要了，2026-12-12）
2. （已決定：Alpha 放 Oracle VM，2026-12-11）
3. Alpha 一開始送審 Muse Connector Platform。送審要求整理在 `docs/SUBMISSION.md`（2026-12-12 讀過 platform.muse.ai 的 /docs、/policies、/terms）。你要準備商業驗證資料（商業資訊、客服和資安聯絡人、維護的開發者）。

## Spike 發現（持續更新）

- 2026-12-11：Muse 的 connector 註冊拒絕 sslip.io 網域（說它「不是公開 DNS 主機名」），duckdns.org 可以。正式站要用一般網域，Railway 的 `*.up.railway.app` 或自有網域，註冊前先試。
- 2026-12-11：Muse 測試呼叫時用 `?key=` 帶 key，協定版本 `2025-06-18`，User-Agent 是 `Python-urllib/3.12`，沒有開 GET 的 SSE 串流。
- 2026-12-11：改用 duckdns 網址後 connector 註冊成功。註冊畫面只要求 API key 一個欄位，Muse 自動設成 query 參數 `key`。Alan 只按了 **1 次批准**：在 Muse 的安全頁面輸入 key 送出，對話裡沒有其他批准卡。
- 2026-12-11：每小時排程建好了。執行時間**不是整點**，由 Muse 的 runtime 自己挑（第一次 14:50 CST），之後每小時一次。可見排程分散在各個分鐘，整點尖峰的風險比預估低，但只有一個樣本。
- 2026-12-11：Muse 用自己的檔案 `seen_proposals.json` 記住通知過的 proposal_id 來去重複，所以 `get_updates` 做成純讀取＋穩定 id 是可行的。
- 2026-12-11：協定版本不固定。註冊時用 `2025-11-25`，前一次測試用 `2025-06-18`。SDK 兩種都支援。
- 2026-12-11：伺服器紀錄證實第一次排程呼叫在 14:50:29 CST（分鐘 :50）。排程執行只送 initialize → get_pending_proposals，不呼叫 tools/list。截至 15:02 只有這 1 次排程呼叫，準時率和漏掉的小時還要等之後幾次才看得出來。
- 2026-12-11：第 2 次排程呼叫在 15:50:31 CST。目前排程分鐘數：:50、:50（間隔 60 分 02 秒），沒有漏掉的小時。假提案的 id 每小時換一個（`spike-YYYYMMDDHH`），所以 15:50 那次拿到的 `spike-2026121115` 應該觸發推播；伺服器端看不到 Muse 有沒有推，要請 Alan 確認有沒有收到、有沒有重複。
- 2026-12-11：推播確認收到。Muse 回報（inbox 任務 71d8f1902630）Alan 在 16:32 CST 對 `spike-2026121115` 回覆「要去」，離 15:50 那次排程約 42 分鐘。spike 沒有回覆工具，Muse 改用 inbox 回報回覆，正式版的 `respond_to_proposal` 必須有。Muse 沒提到重複推播。截至 16:32 排程分鐘數仍是 :50、:50，下一次應在 16:50。
- 2026-12-11：第 3 次排程呼叫在 16:50:29 CST。排程分鐘數 :50、:50、:50（間隔 60 分 02 秒、59 分 56 秒），沒有漏掉的小時。Muse 回報（inbox 任務 cf0ff95b80fc）Alan 在 16:56 對 `spike-2026121116` 回覆「略過」，離排程呼叫約 6 分鐘，表示 16:50 那次也有推播。Muse 這次沒寫推播時間，也沒說有沒有重複推播。
- 2026-12-11：Alan 決定在 17:38:49 CST 停掉每小時排程（Muse 回報，inbox 任務 2935f971bf9a），因為兩條回覆路徑（要去、略過）都驗證過了，再跑只會每小時推一樣的假提案。connector `custom.hangout-spike` 仍保留註冊。伺服器紀錄最後一次排程呼叫是 16:50:29，之後沒有 Muse 的呼叫。
- 2026-12-11：spike 結論。排程共跑 3 次，分鐘數 :50、:50、:50，間隔都在 60 分 ±4 秒，沒有漏掉的小時，也沒有集中在整點。每小時的新 proposal_id 都有推播，Alan 回了 2 次。Muse 沒回報過重複推播，但也一直沒明確說「沒有重複」。沒有跑滿 24 小時，所以長時間的準時率和漏跑率還沒驗證，正式版上線初期要從伺服器紀錄繼續觀察。

- 2026-12-12：**Muse 的自訂 connector 支援 MCP 標準 OAuth。** Alan 只填網址、API key 留空，Muse 自己完成整個流程：先用 curl 探索授權伺服器資訊（根目錄和 /hangout 底下的 .well-known 都試了）→ 動態註冊 client（User-Agent `Muse/1.0`，名稱 Muse，redirect URI `https://agent.meta.ai/api/hatch/oauth/callback`）→ 在 Alan 的瀏覽器開授權頁（帶 `resource`、`state`、PKCE S256）→ 填暱稱同意 → Muse 用 code 換 token → 呼叫 `get_my_circles` 正常。結論：**使用者不需要碰 API key**，onboarding 改走 OAuth。之前「Muse 只支援 API key」是 spike 伺服器沒提供 OAuth 造成的誤判。
- 2026-12-25：Muse 有時不自己註冊，改跳出「用戶端編號」（Client ID）要使用者填，空白不能按新增；原因 Meta 沒有寫。所以內建一組固定的 Client ID `muse`（只送回 Muse 的 callback），寫進貼給 Muse 的那句話。

## 進度

| 段 | 狀態 |
|---|---|
| S1 骨架 | 完成 |
| S2 建圈、onboarding、據點 | 完成。2026-12-12 拿掉 Google 登入，改填暱稱 |
| S3 空檔、願望 | 完成 |
| S4 配對、提案、回覆、冷卻、成團 | 完成 |
| S5 退出、補人、改提案、取消 | 完成。新增 `list_my_plans`、`withdraw_from_plan` |
| S6 隱私檢查、操作手冊、送審資料 | 完成：`npm run privacy-check`、`docs/ALPHA.md`、`docs/SUBMISSION.md`、`/privacy`、`/terms`。送審用的示範圈子腳本還沒做 |

- 正式站（Alpha）：`https://tac-vm.duckdns.org/pal-bridge/`。VM 上用 systemd 使用者服務 `pal-bridge` 跑，開機自動啟動、當掉自動重啟。Caddy 路由寫在 `/opt/floorplan/caddy/Caddyfile`，改之前的備份是 `Caddyfile.bak-before-hangout`。2026-12-12 加了 `/hangout` → `/hangout/` 轉址，以及 OAuth 探索用的根目錄路徑（`/.well-known/oauth-*/hangout*`、`/.well-known/openid-configuration/hangout*`），備份在 VM 家目錄 `Caddyfile.bak-before-hangout-redir`、`Caddyfile.bak-before-hangout-oauth`。
- 部署：commit 後執行 `sh deploy/deploy.sh`。設定只放在 VM 的 `~/pal-bridge-data/env`，不進 repo。
- 測試：`npm test` 在暫存資料庫上跑流程 1～5，加上隱私掃描。`npm run check -- <網址> <key>` 是線上 smoke test。
