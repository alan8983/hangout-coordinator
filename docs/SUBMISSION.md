# Muse Connector Platform 送審資料（草稿）

依據：2026-12-12 讀過的 [Connector Guidelines](https://platform.muse.ai/docs)、[Policies](https://platform.muse.ai/policies)、[Terms](https://platform.muse.ai/terms)，三頁都不用登入。送審表單本身（platform.muse.ai 首頁）要登入才看得到，還沒看過。表單要英文的話，再照這份翻。

## 文件明寫的規則（跟我們有關的）

| 規則 | 出處 | 對我們的影響 |
|---|---|---|
| 驗證可以用 OAuth 或 API key（送審時提供「OAuth client credentials or an API key」） | Guidelines 5.4 | 正式上架可以改 OAuth，朋友在 Muse 的 Settings > Connectors 連接，不用貼 key。我們要自己當 OAuth 發證方 |
| 用 OAuth 時，盡量提供「只讀」權限選項 | 3.1 | 做 OAuth 時要有 read-only scope |
| 工具分 Read／Write／Sensitive write；讀寫混在一起的工具算 Write；不能把傳送、分享、發布藏在讀取工具裡 | 3.2 | `get_updates` 已經是純讀取 |
| Read 和一般 Write：第一次使用時問，使用者可以選「永遠允許」 | 3.3 | |
| Sensitive write（不可逆或有後果，例如付款、寄信）：**每次都要批准**，不能設永遠允許；端到端 QA 會檢查 | 3.3、6.3 | 會通知到別人的工具要報這類，見下方工具清單 |
| 登入、付款驗證、身分確認可以要使用者介入，但要保留進度 | 1.1 | |
| 使用前要揭露帳號、方案、地區等使用限制 | 4.3 | 要寫明「需要朋友也有支援自訂 MCP 的 Agent（不限 Muse）、需要邀請連結」 |
| 憑證只能透過安全的流程收集和傳送 | 4.4 | Alpha 的 key 只顯示一次，Muse 端在安全頁面輸入 |
| 商業驗證：商業資訊和證明、客服和資安聯絡人、負責維護的開發者 | 5.2 | **Alan 要準備**。個人能不能送審，文件沒寫 |
| 資料問卷：存取哪些資料、為什麼、怎麼保護、跟誰分享、存多久、怎麼刪 | 5.3 | 見下方草稿 |
| 工具文件：端點、驗證方式、scopes、憑證、測試或正式環境、**rate limit** | 5.4 | rate limit 要補 |
| 測試帳號：要能用到每個工具；不能依賴簡訊或 Email 驗證碼、magic link、互動式多因素驗證或開發者介入；整個審查期間和上架期間都要能用 | 5.5 | 預先發一把 key＋示範圈子 |
| 隱私權政策要放在公開、沒有地區封鎖的網址，填在送審表單，並保持更新 | Terms 2.6(c) | 已有 `/privacy` |
| 審查分三段：風險評估 → 工具審查 → 端到端 QA（含人工） | 6 | |

文件**沒寫**的：Muse 呼叫時會不會帶使用者身分、OAuth 的流程細節、網域要求、MCP 的傳輸方式和協定版本、排程輪詢和推播的規定。

## 基本資料

| 欄位 | 內容 |
|---|---|
| 名稱 | 聚會協調站（英文暫定 Hangout Coordinator） |
| 一句話 | 讓你的 AI 助理幫你跟朋友圈配出「什麼時候、做什麼」，成團才揭露名單，沒有人會被看到被拒絕。 |
| 使用限制（要揭露） | 需要被朋友用邀請連結邀請；朋友要有支援自訂 MCP 的 Personal Agent（不限 Muse）；+1 的人數達到願望的人數下限才會開始配對 |
| MCP 端點 | `https://tac-vm.duckdns.org/hangout/mcp`（Streamable HTTP，stateless，JSON 回應） |
| 協定版本 | 2025-06-18、2025-11-25 都支援（SDK 1.32） |
| 驗證（目前） | OAuth（MCP 標準）；審核測試帳號用 `npm run add-user` 發的 key，只收 `Authorization: Bearer`，伺服器只存 SHA-256 |
| 網站 | `https://tac-vm.duckdns.org/hangout/` |
| 隱私權政策 | `https://tac-vm.duckdns.org/hangout/privacy` |
| 服務條款 | `https://tac-vm.duckdns.org/hangout/terms` |
| 聯絡信箱 | VM 環境變數 `CONTACT_EMAIL`（**Alan 待填**） |

## 工具清單

所有工具都只作用在呼叫者自己的資料上。沒有任何工具會回傳圈子成員、人數，或別人的回覆。

| 工具 | 分類 | 作用 |
|---|---|---|
| `get_updates` | Read | 排程每小時呼叫：新提案、成團、行程變動。純讀取，每筆有固定 `update_id` |
| `get_my_circles` | Read | 我的圈子，以及是否已開始配對（只有布林值，不給人數） |
| `list_my_wishes` | Read | 我的願望 |
| `list_my_plans` | Read | 我接下來確定要去的行程 |
| `create_circle` | Write | 建圈子，回傳邀請連結 |
| `set_anchors` | Write | 存 2～3 個據點（區或捷運站） |
| `set_weekly_pattern` | Write | 存每週固定可以約的時段 |
| `report_calendar` | Write | 上傳行事曆上「有事」的粗時段和檢查到哪一天。schema 嚴格限制只有 `{date, slot}`，多一個欄位就拒收 |
| `set_very_free` | Write | 標記特別想找人的時段 |
| `set_interests` | Write | 存各類活動的喜好和自訂標籤 |
| `get_my_settings` | Read | 自己的週模板、很閒、興趣、據點 |
| `add_wish` / `remove_wish` | Write | 登記或刪除願望；可以許給圈子，或直接約指定的好友 |
| `respond_to_proposal` | Write（待定） | 回覆「要去」或「略過」。按「要去」可能讓提案成團、通知同行的人 |
| `withdraw_from_plan` | Sensitive write | 退出已成團的行程，**會通知同行的人人數變動** |

`respond_to_proposal` 要不要報 Sensitive 是取捨。報了，每次回覆提案都要多按一張批准卡；不報，審查可能認為「要去」會觸發通知別人。建議報 Write，並在文件說明：回覆本身只記錄使用者自己的意願，成團通知是協調站依規則發出的。

## Rate limit 與錯誤處理

- 預期用量：每位使用者每小時 1 次排程（initialize＋`get_updates`，每天 1～2 次 `report_calendar`），加上對話中的零星呼叫。
- **還沒做 rate limit。** 送審前要補：每把 key 每分鐘 60 次，超過回 HTTP 429。請求內容上限 1MB，超過回 413。
- key 錯誤或缺少：HTTP 401 `{"error":"unauthorized"}`。
- 參數錯誤或業務錯誤（例如提案已截止）：MCP 標準回應 `isError: true`，`content` 是給 AI 看的英文說明，例如 `this proposal is closed`、`unknown circle_id; use get_my_circles`。
- 伺服器錯誤：HTTP 500，不回傳內部細節。

## 測試帳號

我們用 API key，不需要簡訊或 Email 驗證碼，符合 5.5。在 VM 上預先發一把：

```sh
npm run add-user -- "Muse Reviewer"   # 印出一次性 key
```

**還沒做**：要讓審查員用到每個工具，需要一個至少 3 人、已經有空檔和願望的示範圈子，而且要在整個審查期間一直有效（空檔會過期）。送審前補一個建立和定期更新示範圈子的腳本。

## 資料處理問卷（草稿答案）

| 問題 | 答案 |
|---|---|
| 存取哪些資料、為什麼 | 使用者填的暱稱；使用者提供的據點（區域等級），用來挑見面地點；換算後的粗時段空閒狀態和願望文字，用來配對；提案的回覆紀錄，用來決定是否成團 |
| 是否存取行事曆內容 | **否**。只收「哪天哪個時段有空」。事件標題、地點、參與者不會離開使用者的 Muse，資料表也沒有可存放的欄位 |
| 怎麼保護 | 全程 HTTPS；API key 只存雜湊；任何工具都只回傳呼叫者自己的資料；成團前不揭露任何人的回覆或名單 |
| 跟誰分享 | 不分享、不販售給第三方。成團後，一起去的人互相看到暱稱 |
| 存多久 | Alpha 結束後全部刪除；空檔過期就不再使用 |
| 怎麼刪除 | 寫信到聯絡信箱，營運者手動刪除 |
| 是否用於訓練 AI 模型 | 否 |

## 送審前待辦

- [ ] Alan：設 `CONTACT_EMAIL`；準備商業驗證資料
- [ ] Alan：登入 platform.muse.ai 看送審表單，確認驗證方式有沒有 OAuth 選項、網域有沒有要求
- [ ] 決定 `respond_to_proposal` 報 Write 還是 Sensitive write
- [ ] rate limit（每把 key 每分鐘 60 次）
- [ ] 示範圈子腳本＋審查員測試 key
- [ ] 表單如果要英文版的隱私權政策和服務條款，補英文頁
- [ ] 正式上架前：改 OAuth connector，決定登入方式（傾向 Meta 帳號）
