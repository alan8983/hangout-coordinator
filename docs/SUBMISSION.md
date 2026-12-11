# Muse Connector Platform 送審資料（草稿）

送審表單要登入 platform.muse.ai 才看得到，下面依已知的要求整理（MCP 2025-06-18＋tool calling、工具分 Read／Write／Sensitive write、測試帳號、資料處理問卷、三階段審查）。表單要英文的話，再照這份翻。

## 基本資料

| 欄位 | 內容 |
|---|---|
| 名稱 | 聚會協調站（英文暫定 Hangout Coordinator） |
| 一句話 | 讓你的 AI 助理幫你跟朋友圈配出「什麼時候、做什麼」，成團才揭露名單，沒有人會被看到被拒絕。 |
| MCP 端點 | `https://tac-vm.duckdns.org/hangout/mcp`（Streamable HTTP，stateless，JSON 回應） |
| 協定版本 | 2025-06-18、2025-11-25 都支援（SDK 1.32） |
| 驗證 | 每人一把 API key，Muse 註冊時填一個欄位，以 `?key=` 帶入。也接受 `Authorization: Bearer`。key 只存 SHA-256 |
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
| `browse_options` | Read | 「最近有什麼可以約」，最多 5 個選項，不會通知任何人 |
| `create_circle` | Write | 建圈子，回傳邀請連結 |
| `set_anchors` | Write | 存 2～3 個據點（區或捷運站） |
| `upload_availability` | Write | 上傳粗時段空檔。schema 嚴格限制只有 `{date, slot, level}`，多一個欄位就拒收 |
| `add_wish` / `remove_wish` | Write | 登記或刪除願望 |
| `respond_to_proposal` | Write | 回覆「要去」或「略過」 |
| `start_option` | Write（建議改報 Sensitive） | 把選項變成提案，**會通知圈子裡其他人** |
| `withdraw_from_plan` | Write（建議改報 Sensitive） | 退出已成團的行程，**會通知同行的人人數變動** |

`start_option` 和 `withdraw_from_plan` 會讓其他人收到通知，所以建議報 Sensitive write，讓 Muse 執行前先跟使用者確認。代價是多一張批准卡。

## Rate limit 與錯誤處理

- 預期用量：每位使用者每小時 1 次排程（initialize＋`get_updates`，偶爾加 `upload_availability`），加上對話中的零星呼叫。
- Alpha 沒有做 rate limit。請求內容上限 1MB，超過回 413。量變大時，先在反向代理層加每把 key 的限流。
- key 錯誤或缺少：HTTP 401 `{"error":"unauthorized"}`。
- 參數錯誤或業務錯誤（例如提案已截止）：MCP 標準回應，`isError: true`，`content` 是給 AI 看的英文說明，例如 `this proposal is closed`、`unknown circle_id; use get_my_circles`。
- 伺服器錯誤：HTTP 500，不回傳內部細節。

## 測試帳號

審查要求一組不需要簡訊或 email 驗證碼的帳號。我們本來就用 API key，直接給審查員一把：

```sh
npm run add-user -- "Muse Reviewer"   # 在 VM 上執行，印出一次性 key
```

**還沒做**：要讓審查員看得到提案，需要一個有 3 人以上、已經有空檔和願望的示範圈子。送審前我再補一個建立示範圈子的腳本（約半小時）。

## 資料處理問卷（草稿答案）

| 問題（預期） | 答案 |
|---|---|
| 收集哪些個人資料 | Google 帳號識別碼、名字、Email；使用者自己提供的據點（區域等級）；換算後的粗時段空閒狀態；願望文字；提案的回覆紀錄 |
| 是否收集行事曆內容 | **否**。只收「哪天哪個時段有空」。事件標題、地點、參與者不會離開使用者的 Muse，資料表也沒有可存放的欄位 |
| 用途 | 只用於在同一個朋友圈內配對時間和活動 |
| 誰看得到 | 成團前沒有人看得到別人的任何資料。成團後，一起去的人互相看到名字。圈子成員名單和人數永不公開 |
| 是否分享或販售給第三方 | 否 |
| 保存期限 | Alpha 結束後全部刪除；使用者要求時隨時刪除 |
| 儲存位置與安全 | 營運者管理的伺服器（Oracle Cloud），全程 HTTPS；API key 只存雜湊；Google 登入有 state＋cookie 防 CSRF |
| 使用者如何刪除資料 | 寫信到聯絡信箱。Alpha 期間由營運者手動處理 |
| 是否用於訓練 AI 模型 | 否 |

## 送審前待辦

- [ ] Alan：建 Google OAuth client，設 `CONTACT_EMAIL`
- [ ] 決定 `start_option`、`withdraw_from_plan` 要報 Write 還是 Sensitive write
- [ ] 示範圈子腳本＋審查員測試 key
- [ ] 表單如果要英文版的隱私權政策和服務條款，再補英文頁
- [ ] 確認網域：目前用 duckdns.org 子網域，審查可能要求正式網域
