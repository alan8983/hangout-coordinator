# Pal-Bridge Alpha 操作手冊

對象：Alan（營運者）。正式站 `https://tac-vm.duckdns.org/hangout/`，跑在 Oracle VM（`ssh oci`）上。

專案在 2026-12-23 改名為 Pal-Bridge。網址路徑 `/hangout`、VM 上的 `~/hangout-coordinator` 和 `~/hangout-data`、服務名稱 `hangout`、排程 `hangout-backup`、備份資料夾都沿用舊名：改了會讓已經接上的 Agent 和備份斷掉。

## 開跑前（一次性）

Alpha 不用帳號密碼：點邀請連結 → 把那一句話貼給自己的 Agent → OAuth 授權頁填暱稱 → `join_circle`。帳號只能經 OAuth 建立；`npm run add-user` 是營運者替審核測試帳號發 key 用的。

1. 在 VM 填聯絡信箱（會顯示在隱私權政策和服務條款頁，送審也需要）：
   ```sh
   ssh oci
   nano ~/hangout-data/env     # 填 CONTACT_EMAIL=
   systemctl --user restart hangout
   ```
2. Alan 自己先走一次：接上 Muse → 答週模板、據點、讀行事曆。Agent 現在還會問要不要建圈子、盤點常互動的朋友，第一輪可以先說不用。
3. 請 Agent 替那位朋友產一條邀請連結（一條只能用一次，7 天內有效），自己傳給對方。用連結加入的人會變成你的好友。
4. 先跟朋友講兩件事：設定文字只出現一次，貼完就好；要接第二個自己的 Agent 時，先跟原本的 Agent 說「我要接另一個 Agent」拿連接碼，不要再填一次暱稱，那樣會變成兩個帳號。

## 第一輪（Phase 1）：兩個人、兩家 Agent

目的：確認 Muse 以外的 Agent 能走完整座橋。這一輪過了，宣傳影片才能發布。

| 步驟 | 誰 | 做什麼 | 要看到 |
|---|---|---|---|
| 1 | A（Muse） | 產一條邀請連結給 B | 拿到連結 |
| 2 | B（Claude） | 照邀請頁接上 connector、授權、加入；同一個人測的話用另一個瀏覽器，不然會沿用 A 的帳號 | B 變成 A 的好友 |
| 3 | A、B | 各自回答對方可以傳什麼（B 對網址選「逐條許可」），建每小時排程 | **B 的排程真的會自己跑，不用打開對話** |
| 4 | A | 跟 Agent 說「跟 B 說我週五會到台北」 | B 在下一次排程收到，而且說得出是 A 傳的 |
| 5 | B | 要 Agent 回一句 | A 在下一次排程收到 |
| 6 | A | 傳一則帶網址的訊息給 B | B 的 Agent 先問要不要收，問之前只說得出「有網址」 |
| 7 | A、B | 各自答週模板、讀行事曆 | 兩邊都回報成功 |
| 8 | A | 跟 Agent 說「約 B 這週吃晚餐」 | B 在下一次排程收到「A 想約你：吃晚餐」 |
| 9 | B | +1 | 兩邊都收到同一個時段的提案 |
| 10 | A、B | 都回「我要去」 | 冷卻後兩邊都收到成團，並各自寫進行事曆 |
| 11 | B | 退出 | A 收到行程有變，行事曆事件刪掉 |

記下每一步花多久、B 卡在哪。第 3 步的排程做不到就算沒通過，換下一家（ChatGPT、Gemini）試。

## 第二輪（Phase 2）：一圈 3～5 人

第一輪過了才開始。每個人建自己的圈子、許願、+1，跑到至少一次真的見面。過關標準見 [SCOPE.md](../SCOPE.md)「驗證與過關標準」。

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
cd ~/hangout-coordinator
set -a; . ~/hangout-data/env; set +a
export PATH=~/opt/node-v22.22.1-linux-arm64/bin:$PATH
```

| 目的 | 指令 |
|---|---|
| 服務狀態 | `systemctl --user status hangout` |
| 看 log（tick 錯誤、500） | `journalctl --user -u hangout -n 100 --no-pager` |
| **隱私檢查** | `npm run -s privacy-check` → 要看到 `PRIVACY OK` |
| 線上 smoke test | `npm run check -- https://tac-vm.duckdns.org/hangout <key>` |
| 手動建使用者（例如送審用的測試帳號） | `npm run add-user -- "名字"`，印出一次性的 key |
| 有人 key 弄丟或外流 | `npm run rekey -- "暱稱"`，印出新 key，舊的立刻失效。把新 key 私訊給本人，請他在 Muse 的 connector 設定換掉 |
| 部署新版（在筆電 repo 根目錄） | commit 後 `sh deploy/deploy.sh` |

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

在 `~/hangout-data/env` 改完要 `systemctl --user restart hangout`。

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

筆電的 Windows 工作排程器每天 12:30 跑 `deploy/backup.sh`（工作名稱 `hangout-backup`，當時沒開機就等開機後補跑），從 VM 抓一份加密的資料庫快照到 `D:\Backups\hangout-coordinator`，只留最新 7 份。結果記在同資料夾的 `backup.log`。

**`DB_KEY` 要另外保管。** 它只在 VM 的 `~/hangout-data/env` 裡，VM 壞掉又沒有這把金鑰，備份就打不開。在筆電執行下面這行會把它放進剪貼簿（不會顯示），貼進密碼管理器，不要存在 D 槽：

```sh
ssh oci "sed -n 's/^DB_KEY=//p' ~/hangout-data/env" | clip
```

還原：`systemctl --user stop hangout` → 把備份檔傳成 `~/hangout-data/hc.db`，刪掉舊的 `hc.db-wal`、`hc.db-shm` → `systemctl --user start hangout`。

## 出事時

| 狀況 | 處理 |
|---|---|
| 網站打不開 | `systemctl --user restart hangout`，再看 log。Caddy 在 Docker 容器 `caddy` 裡，路由寫在 `/opt/floorplan/caddy/Caddyfile` |
| 有人的 key 外流 | `npm run rekey -- "暱稱"`（見上方常用指令） |
| 有人按了兩次連結，變成兩個帳號 | 先問我（Claude），刪掉沒在用的那個 |
| 要刪某人的資料 | 先問我（Claude）。目前沒有刪除指令，要手動 SQL，牽涉多張表 |
| 改了資料表結構 | Alpha 沒有 migration：確認沒有要留的資料後，停服務、刪 `~/hangout-data/hc.db*`、重啟 |

## Alpha 結束

1. 照隱私權政策的承諾刪資料：停服務 → 刪 `~/hangout-data/hc.db*` 和 `~/hangout-data/backup-*`，停掉筆電的 `hangout-backup` 排程並刪 `D:\Backups\hangout-coordinator`。
2. Spike 清理（如果還沒拆）：`tmux kill-session -t spike`、Caddyfile 拿掉 `/hangout-spike/*` 區塊並 reload、在 Muse 移除 `custom.hangout-spike` connector。

## 紀錄表

| 日期 | 誰 | 卡在哪一步 | 批准次數 | 不用幫忙？ | 備註 |
|---|---|---|---|---|---|
| | | | | | |
