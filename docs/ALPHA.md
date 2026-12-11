# Alpha 操作手冊

對象：Alan（營運者）。正式站 `https://tac-vm.duckdns.org/hangout/`，跑在 Oracle VM（`ssh oci`）上。

## 開跑前（一次性）

1. **Google OAuth client**：Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID → Web application。
   - Authorized redirect URI：`https://tac-vm.duckdns.org/hangout/auth/callback`
   - OAuth consent screen 選 External，狀態維持 Testing，把 Alpha 朋友的 Gmail 加進 Test users（最多 100 人，不用送 Google 審核）。
2. 把設定寫進 VM（key 不要貼進聊天或 repo）：
   ```sh
   ssh oci
   nano ~/hangout-data/env     # 填 GOOGLE_CLIENT_ID、GOOGLE_CLIENT_SECRET、CONTACT_EMAIL
   systemctl --user restart hangout
   ```
   `CONTACT_EMAIL` 會顯示在隱私權政策和服務條款頁，送審也需要。
3. Alan 自己先走一次：開 `https://tac-vm.duckdns.org/hangout/` → Google 登入 → 把設定文字貼給 Muse → 跟 Muse 說「建一個 OO 的圈子」→ 拿到邀請連結。
4. 把邀請連結貼到朋友群組。圈子滿 3 人才開始配對。

## 每輪要記下的事（過關標準用）

| 記什麼 | 怎麼看 |
|---|---|
| 每個人 onboarding 卡在哪一步、按了幾次批准 | 問本人，記在下面的紀錄表 |
| 有沒有人不用幫忙就設定完（Open Beta 門檻：2/3） | 同上 |
| 流程 1～6 各自成功的時間點 | 下面的 SQL |
| 有沒有真的見面 | 問本人 |

## 常用指令

全部在 VM 上執行。先載入環境：

```sh
ssh oci
cd ~/hangout-coordinator
set -a; . ~/hangout-data/env; set +a
export PATH=~/opt/node-v22.22.1-linux-arm64/bin:$PATH
```

| 目的 | 指令 |
|---|---|
| 服務狀態 | `systemctl --user status hangout` |
| 看 log（tick 錯誤、500） | `journalctl --user -u hangout -n 100 --no-pager` |
| **隱私檢查（流程 6）** | `npm run -s privacy-check` → 要看到 `PRIVACY OK` |
| 線上 smoke test | `npm run check -- https://tac-vm.duckdns.org/hangout <key>` |
| 手動建使用者（不經 Google，例如送審用的測試帳號） | `npm run add-user -- "名字"`，印出一次性的 key |
| 部署新版（在筆電 repo 根目錄） | commit 後 `sh deploy/deploy.sh` |

## 看流程進度（SQL）

只讀。`sqlite3` 沒裝的話用 `node -e`：

```sh
node --disable-warning=ExperimentalWarning -e "
const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(process.env.DB_PATH,{readOnly:true});
console.table(db.prepare(process.argv[1]).all())" "<SQL>"
```

| 流程 | SQL |
|---|---|
| 1 加入 | `SELECT COUNT(*) users FROM users` |
| 2 空檔、願望 | `SELECT (SELECT COUNT(DISTINCT user_id) FROM availability) uploaded, (SELECT COUNT(*) FROM wishes) wishes` |
| 3～5 提案狀態 | `SELECT status, COUNT(*) n FROM proposals GROUP BY status` |
| 3 排程有沒有在拉 | 看 log 裡的 `/mcp` 請求時間（目前沒記 access log，要的話在 Caddy 開） |
| 5 退出 | `SELECT COUNT(*) FROM proposal_members WHERE state = 'withdrawn'` |

這些查詢會看到圈子人數等內部資料，只給營運者看，不要截圖貼到群組。

## Alpha 時間參數

在 `~/hangout-data/env` 改完要 `systemctl --user restart hangout`。

| 參數 | Alpha | 正式預設 |
|---|---|---|
| `LEAD_MIN_HOURS` 最快多久後的活動 | 2 | 24 |
| `LEAD_MAX_DAYS` 最遠幾天後 | 7 | 14 |
| `REPLY_WINDOW_HOURS` 回覆期限 | 2 | 24 |
| `REPLY_BEFORE_EVENT_HOURS` 活動前幾小時截止 | 1 | 12 |
| `COOLDOWN_MINUTES` 成團冷卻 | 10 | 60 |
| `REFILL_BEFORE_EVENT_HOURS` 活動前幾小時還能補人 | 1 | 24 |
| `WEEKLY_PUSH_CAP` 每人每週推播上限 | 2（未改） | 2 |
| `MIN_CIRCLE_SIZE` 幾人開始配對 | 3（未改） | 3 |

Muse 每小時才拉一次，所以回覆期限低於 2 小時的話，朋友可能來不及看到。

## 出事時

| 狀況 | 處理 |
|---|---|
| 網站打不開 | `systemctl --user restart hangout`，再看 log。Caddy 在 Docker 容器 `caddy` 裡，路由寫在 `/opt/floorplan/caddy/Caddyfile` |
| 有人的 key 外流 | 本人到首頁重新登入，點「重新產生設定文字」，舊 key 立刻失效 |
| 要刪某人的資料 | 先問我（Claude）。目前沒有刪除指令，要手動 SQL，牽涉多張表 |
| 改了資料表結構 | Alpha 沒有 migration：確認沒有要留的資料後，停服務、刪 `~/hangout-data/hc.db*`、重啟 |

## Alpha 結束

1. 照隱私權政策的承諾刪資料：停服務 → 刪 `~/hangout-data/hc.db*`。
2. Spike 清理（如果還沒拆）：`tmux kill-session -t spike`、Caddyfile 拿掉 `/hangout-spike/*` 區塊並 reload、在 Muse 移除 `custom.hangout-spike` connector。

## 紀錄表

| 日期 | 誰 | 卡在哪一步 | 批准次數 | 不用幫忙？ | 備註 |
|---|---|---|---|---|---|
| | | | | | |
