# Spike：Muse 實測步驟

部署在 Oracle VM：tmux session `spike`，port 3480，Caddy 在 tac-vm.duckdns.org 底下的路徑路由 `@id: hangout-spike-path`（Muse 不接受 sslip.io）。`<KEY>` 存在 VM 的 `~/hangout-spike/.key`，不放進 repo。

拆除：`ssh oci "tmux kill-session -t spike; curl -X DELETE localhost:2019/id/hangout-spike-path"`

## 貼給 Muse 的文字

```
請幫我做三件事：

1. 新增一個自訂 connector
   - 名稱：聚會協調站（測試）
   - 網址：https://tac-vm.duckdns.org/hangout-spike/mcp
   - 驗證方式：API key，值是 <KEY>
   如果設定畫面只能填網址、沒有地方填 API key，改用這個網址：
   https://tac-vm.duckdns.org/hangout-spike/mcp?key=<KEY>

2. 接好之後馬上呼叫一次 get_pending_proposals，把結果原文給我看。

3. 建立一個每小時執行一次的排程任務，內容是：
   呼叫「聚會協調站（測試）」的 get_pending_proposals。
   如果回傳的提案裡有你之前沒通知過我的 proposal_id，就推播通知我，
   寫出活動、時段、地點，並問我「要去」還是「略過」。
   如果沒有新的 proposal_id，就不要通知我。
```

假提案的 proposal_id 每小時（台北時間）換一次，所以排程正常的話，**每小時都會收到一則推播**。

## 要記錄的結果

| 項目 | 怎麼看 |
|---|---|
| connector 設定畫面有哪些欄位（URL／API key／header 名稱） | 截圖 |
| 設定過程按了幾次批准 | 自己數 |
| Muse 用哪種方式帶 key（bearer／x-api-key／query） | `/calls` 的 `auth` 欄位 |
| Muse 要求的 MCP 協定版本（送審規範要求 2025-06-18） | `/calls` 裡 initialize 那筆的 `protocol` 欄位 |
| 排程有沒有記得「通知過的 proposal_id」、不重複推播 | 同一小時內手動再叫一次排程，看會不會重推 |
| 排程是否每小時都有呼叫、會不會漏、會不會延遲 | `/calls` 的時間戳，跑滿 24 小時 |
| 每次呼叫後有沒有真的推播到手機 | 自己對照 `/calls` 的時間 |
| 被拒絕的請求（key 帶錯） | VM 上 `~/hangout-spike/server.log` 裡 `REJECTED` 的那幾行 |

查呼叫紀錄：瀏覽器開 `https://tac-vm.duckdns.org/hangout-spike/calls?key=<KEY>`（重新部署會清空）。

## 本機測試

```
API_KEY=test node server.mjs
node check.mjs http://localhost:3000 test
node check.mjs https://tac-vm.duckdns.org/hangout-spike <KEY>   # 部署後對線上跑
```
