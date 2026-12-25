# Pal-Bridge Alpha 操作手冊

對象：Alan（營運者）。正式站 `https://tac-vm.duckdns.org/pal-bridge/`，跑在 Oracle VM（`ssh oci`）上。

專案在 2026-12-23 改名為 Pal-Bridge，網址、VM 資料夾、服務、備份排程和 GitHub repo 都換了新名。舊網址 `/hangout` 還通，指到同一個服務，已經接上的 Agent 不用做任何事；要換到新網址時照下面「換網址或重新接上」。

## 開跑前（一次性）

點邀請連結 → 把那一句話貼給自己的 Agent → 在授權頁用 Google 登入，第一次再填暱稱 → `join_circle`。帳號只能經 OAuth 建立；`npm run add-user` 是營運者替審核測試帳號發 key 用的。

1. 在 VM 填聯絡信箱（會顯示在隱私權政策和服務條款頁，送審也需要）：
   ```sh
   ssh oci
   nano ~/pal-bridge-data/env     # 填 CONTACT_EMAIL=
   systemctl --user restart pal-bridge
   ```
2. Alan 自己先走一次：接上 Muse → 傳一則訊息。Agent 不該問到每週時段、行事曆或圈子；問了就記下來。
3. 請 Agent 替那位朋友產一條邀請連結（一條只能用一次，7 天內有效），自己傳給對方。用連結加入的人會變成你的好友。
4. 先跟朋友講兩件事：設定文字只出現一次，貼完就好；要接第二個自己的 Agent 時，用同一個 Google 帳號登入。換一個 Google 帳號會變成兩個帳號。

## 第一輪（Phase 1）：兩個人、兩家 Agent

目的：確認 Muse 以外的 Agent 能走完整座橋。這一輪過了，宣傳影片才能發布。

| 步驟 | 誰 | 做什麼 | 要看到 |
|---|---|---|---|
| 1 | A（Muse） | 產一條邀請連結給 B | 拿到連結 |
| 2 | B（Claude） | 照邀請頁接上 connector、授權、加入；同一個人測的話用另一個 Google 帳號，不然會登進 A 的帳號 | B 變成 A 的好友 |
| 3 | A、B | 各自回答對方可以傳什麼（B 對網址選「逐條許可」），建每小時排程 | **B 的排程真的會自己跑，不用打開對話** |
| 4 | A | 跟 Agent 說「跟 B 說我週五會到台北」 | B 在下一次排程收到，而且說得出是 A 傳的 |
| 5 | B | 要 Agent 回一句 | A 在下一次排程收到 |
| 6 | A | 傳一則帶網址的訊息給 B | B 的 Agent 先問要不要收，問之前只說得出「有網址」 |

記下每一步花多久、B 卡在哪。第 3 步的排程做不到就算沒通過，換下一家（ChatGPT、Gemini）試。

## 第二輪（Phase 2）：一圈 3～5 人

第一輪過了才開始。先由第一輪的兩個人約成一次：

| 步驟 | 誰 | 做什麼 | 要看到 |
|---|---|---|---|
| 1 | A、B | 各自答週模板、讀行事曆 | 兩邊都回報成功 |
| 2 | A | 跟 Agent 說「約 B 這週吃晚餐」 | B 在下一次排程收到「A 想約你：吃晚餐」 |
| 3 | B | +1 | 兩邊都收到同一個時段的提案 |
| 4 | A、B | 都回「我要去」 | 冷卻後兩邊都收到成團，並各自寫進行事曆 |
| 5 | B | 退出 | A 收到行程有變，行事曆事件刪掉 |

再擴大到 3～5 人。每個人建自己的圈子、許願、+1，跑到至少一次真的見面。過關標準見 [SCOPE.md](../SCOPE.md)「驗證與過關標準」。

## 每輪要記下的事（過關標準用）

| 記什麼 | 怎麼看 |
|---|---|
| 每個人 onboarding 卡在哪一步、按了幾次批准 | 問本人，記在下面的紀錄表 |
| 有沒有人不用幫忙就設定完（Open Beta 門檻：2/3） | 同上 |
| 各步驟成功的時間點 | 下面的 SQL |
| 有沒有真的見面 | 問本人 |

## 常用指令

全部在 VM 上執行。先載入環境：

```sh
ssh oci
cd ~/pal-bridge
set -a; . ~/pal-bridge-data/env; set +a
export PATH=~/opt/node-v22.22.1-linux-arm64/bin:$PATH
```

| 目的 | 指令 |
|---|---|
| 服務狀態 | `systemctl --user status pal-bridge` |
| 看 log（tick 錯誤、500） | `journalctl --user -u pal-bridge -n 100 --no-pager` |
| **隱私檢查** | `npm run -s privacy-check` → 要看到 `PRIVACY OK` |
| 線上 smoke test | `npm run check -- https://tac-vm.duckdns.org/pal-bridge <key>` |
| 手動建使用者（例如送審用的測試帳號） | `npm run add-user -- "名字"`，印出一次性的 key |
| 產生連接碼，讓某人的 Agent 接回原本的帳號 | `npm run link-code -- "暱稱"`，印出 10 分鐘有效的連接碼 |
| 有人 key 弄丟或外流 | `npm run rekey -- "暱稱"`，印出新 key，舊的立刻失效。把新 key 私訊給本人，請他在 Muse 的 connector 設定換掉 |
| 部署新版（在筆電 repo 根目錄） | commit 後 `sh deploy/deploy.sh` |

## 換網址或重新接上

**用原本那個 Google 帳號登入就會回到同一個帳號。** 還沒綁過 Google 的舊帳號用連接碼，不要重填暱稱，那樣會變成另一個新帳號，好友都不在裡面：

1. 拿連接碼：原本的 Agent 還連得上，就跟它說「我要接另一個 Agent」；連不上，由營運者跑 `npm run link-code -- "暱稱"`。
2. 在 Agent 裡新增 connector，網址填 `https://tac-vm.duckdns.org/pal-bridge/mcp`。
3. 授權頁點「已經接過別的 Agent」，填連接碼（同一個瀏覽器認得你時，那一項叫「我已經用別的 Agent 連過」）。
4. 跟新接上的 Agent 說「以後由你負責通知」，它才會接手通知和行事曆。
5. 確認它說得出你的好友，再移除舊的 connector。

所有人都換完之後，才拿掉 Caddyfile 裡 `/hangout` 的三段設定。

## 開啟 Google 登入

程式已經在裡面，填了金鑰才會開。開了以後，用同一個 Google 帳號登入就會回到同一個帳號，不用連接碼。

1. 到 Google Cloud Console → Google Auth Platform，建一個專案，填應用程式名稱和聯絡信箱，對象選 External，**發布狀態改成 In production**（留在 Testing 會有使用者限制）。不用加任何 scope。
2. Clients → Create client → Web application，Authorized redirect URI 填 `https://tac-vm.duckdns.org/pal-bridge/oauth/google/callback`。
3. 把 Client ID 和 Client secret 填進 VM 的 `~/pal-bridge-data/env`（`GOOGLE_CLIENT_ID=`、`GOOGLE_CLIENT_SECRET=`），再 `systemctl --user restart pal-bridge`。
4. **用手機上的 Muse 接一次**。Google 不接受 App 內嵌的瀏覽器（會顯示 `disallowed_useragent`），如果 Muse 是這種，就把兩個值清空再重啟，回到填暱稱。**2026-12-25 在手機上實測過，可以登入。**
5. 登入前就有的帳號：第一次用 Google 登入時選「已經接過別的 Agent」，填連接碼，就會綁上。之後中斷任何一個 Agent 會解除這種補綁，再綁一次就好。

## 看流程進度（SQL）

只讀。資料庫整個檔案是加密的（金鑰是 env 裡的 `DB_KEY`），一般的 `sqlite3` 打不開，用 `node -e`：

```sh
node -e "
const D=require('better-sqlite3-multiple-ciphers');const db=new D(process.env.DB_PATH,{readonly:true});
db.pragma(\"cipher='sqlcipher'\");db.pragma('key=\"x''+process.env.DB_KEY+''\"');
console.table(db.prepare(process.argv[1]).all())" "<SQL>"
```

只查數量，不要查空檔、願望、暱稱的內容。

| 看什麼 | SQL |
|---|---|
| 加入人數 | `SELECT COUNT(*) users FROM users` |
| 好友、圈子 | `SELECT (SELECT COUNT(*)/2 FROM friends) friendships, (SELECT COUNT(*) FROM circles) circles` |
| 訊息（只留 7 天） | `SELECT COUNT(*) messages FROM messages` |
| 空檔、願望、+1 | `SELECT (SELECT COUNT(DISTINCT user_id) FROM templates) templated, (SELECT COUNT(*) FROM users WHERE checked_through IS NOT NULL) calendar, (SELECT COUNT(*) FROM wishes) wishes, (SELECT COUNT(*) FROM plus_ones) plus_ones` |
| 提案狀態 | `SELECT status, COUNT(*) n FROM proposals GROUP BY status` |
| 排程有沒有在拉 | 看 log 裡每小時一行的 `last hour: … mcp requests` |
| 退出 | `SELECT COUNT(*) FROM proposal_members WHERE state = 'withdrawn'` |

這些查詢會看到圈子人數等內部資料，只給營運者看，不要截圖貼到群組。

## Alpha 時間參數

在 `~/pal-bridge-data/env` 改完要 `systemctl --user restart pal-bridge`。

| 參數 | Alpha | 正式預設 |
|---|---|---|
| `LEAD_MIN_HOURS` 最快多久後的活動 | 2 | 24 |
| `LEAD_MAX_DAYS` 最遠幾天後 | 7 | 14 |
| `REPLY_WINDOW_HOURS` 回覆期限 | 2 | 24 |
| `REPLY_BEFORE_EVENT_HOURS` 活動前幾小時截止 | 1 | 12 |
| `COOLDOWN_MINUTES` 成團冷卻 | 10 | 60 |
| `REFILL_BEFORE_EVENT_HOURS` 活動前幾小時還能補人 | 1 | 24 |
| `WISH_POOL_DAYS` 願望放在許願池幾天沒成團就到期 | 30（未改） | 30 |

Muse 每小時才拉一次，所以回覆期限低於 2 小時的話，朋友可能來不及看到。

## 備份

筆電的 Windows 工作排程器每天 12:30 跑 `deploy/backup.sh`（工作名稱 `pal-bridge-backup`，當時沒開機就等開機後補跑），從 VM 抓一份加密的資料庫快照到 `D:\Backups\pal-bridge`，只留最新 7 份。結果記在同資料夾的 `backup.log`。失敗時筆電會跳出 Windows 通知；同一次也會查 Altare 那份，超過一天沒成功也會通知。

第二份在 Altare 的 VM（`nl-ams05.altare.global:27383`，阿姆斯特丹，免費 Sandbox）：Oracle VM 的 crontab 每天台北 03:30 跑 `deploy/offsite.sh`，不靠筆電，送到 `/root/backup/pal-bridge`，一天一個檔，留 7 份。結果記在 Oracle VM 的 `~/pal-bridge-data/offsite.log`。金鑰 `pal-bridge-offsite` 登記在 Altare 控制台，不是 VM 裡的 `~/.ssh/authorized_keys`（Altare 的 SSH 入口不讀那個檔），所以沒辦法限制它只能寫入。要拿回備份，從 Oracle VM 用這把金鑰登入，或從 Altare 控制台進去。

**`DB_KEY` 要另外保管。** 它只在 VM 的 `~/pal-bridge-data/env` 裡，VM 壞掉又沒有這把金鑰，備份就打不開。在筆電執行下面這行會把它放進剪貼簿（不會顯示），貼進密碼管理器，不要存在 D 槽：

```sh
ssh oci "sed -n 's/^DB_KEY=//p' ~/pal-bridge-data/env" | clip
```

還原：`systemctl --user stop pal-bridge` → 把備份檔傳成 `~/pal-bridge-data/hc.db`，刪掉舊的 `hc.db-wal`、`hc.db-shm` → `systemctl --user start pal-bridge`。

## 出事時

| 狀況 | 處理 |
|---|---|
| 網站打不開 | `systemctl --user restart pal-bridge`，再看 log。Caddy 在 Docker 容器 `caddy` 裡，路由寫在 `/opt/floorplan/caddy/Caddyfile` |
| 有人的 key 外流 | `npm run rekey -- "暱稱"`（見上方常用指令） |
| 有人按了兩次連結，變成兩個帳號 | 先問我（Claude），刪掉沒在用的那個 |
| 要刪某人的資料 | 先問我（Claude）。目前沒有刪除指令，要手動 SQL，牽涉多張表 |
| 改了資料表結構 | Alpha 沒有 migration：確認沒有要留的資料後，停服務、刪 `~/pal-bridge-data/hc.db*`、重啟 |

## Alpha 結束

1. 照隱私權政策的承諾刪資料：停服務 → 刪 `~/pal-bridge-data/hc.db*` 和 `~/pal-bridge-data/backup-*`，停掉筆電的 `pal-bridge-backup` 排程並刪 `D:\Backups\pal-bridge`；拿掉 Oracle VM crontab 裡的 `offsite.sh`，刪 Altare VM 的 `/root/backup/pal-bridge` 和 `pal-bridge-offsite` 那把金鑰。
2. Spike 清理（如果還沒拆）：`tmux kill-session -t spike`、Caddyfile 拿掉 `/hangout-spike/*` 區塊並 reload、在 Muse 移除 `custom.hangout-spike` connector。

## 紀錄表

| 日期 | 誰 | 卡在哪一步 | 批准次數 | 不用幫忙？ | 備註 |
|---|---|---|---|---|---|
| | | | | | |
