# Pal-Bridge：Muse Connector Platform 送審資料（草稿）

> 2026-12-23 改名並照 SCOPE v4 更新：主打 Phase 1（兩個人的橋）；2026-12-26 約時間移到 Phase 2。平台規則那張表還是 2026-12-12 讀到的內容，送審前要重讀。

依據：2026-12-12 讀過的 [Connector Guidelines](https://platform.muse.ai/docs)、[Policies](https://platform.muse.ai/policies)、[Terms](https://platform.muse.ai/terms)，三頁都不用登入。送審表單本身（platform.muse.ai 首頁）要登入才看得到，還沒看過。表單要英文的話，再照這份翻。

## 文件明寫的規則（跟我們有關的）

| 規則 | 出處 | 對我們的影響 |
|---|---|---|
| 驗證可以用 OAuth 或 API key（送審時提供「OAuth client credentials or an API key」） | Guidelines 5.4 | 已經是 OAuth，我們自己當發證方 |
| 用 OAuth 時，盡量提供「只讀」權限選項 | 3.1 | 做 OAuth 時要有 read-only scope |
| 工具分 Read／Write／Sensitive write；讀寫混在一起的工具算 Write；不能把傳送、分享、發布藏在讀取工具裡 | 3.2 | `get_updates` 已經是純讀取 |
| Read 和一般 Write：第一次使用時問，使用者可以選「永遠允許」 | 3.3 | |
| Sensitive write（不可逆或有後果，例如付款、寄信）：**每次都要批准**，不能設永遠允許；端到端 QA 會檢查 | 3.3、6.3 | 會通知到別人的工具要報這類，見下方工具清單 |
| 登入、付款驗證、身分確認可以要使用者介入，但要保留進度 | 1.1 | |
| 使用前要揭露帳號、方案、地區等使用限制 | 4.3 | 要寫明「需要朋友也有支援自訂 MCP 的 Agent（不限 Muse）、需要邀請連結」 |
| 憑證只能透過安全的流程收集和傳送 | 4.4 | 一般使用者走 OAuth，不碰 key |
| 商業驗證：商業資訊和證明、客服和資安聯絡人、負責維護的開發者 | 5.2 | **Alan 要準備**。個人能不能送審，文件沒寫 |
| 資料問卷：存取哪些資料、為什麼、怎麼保護、跟誰分享、存多久、怎麼刪 | 5.3 | 見下方草稿 |
| 工具文件：端點、驗證方式、scopes、憑證、測試或正式環境、**rate limit** | 5.4 | 每個帳號每分鐘 60 次 |
| 測試帳號：要能用到每個工具；不能依賴簡訊或 Email 驗證碼、magic link、互動式多因素驗證或開發者介入；整個審查期間和上架期間都要能用 | 5.5 | 預先發一把 key＋示範圈子 |
| 隱私權政策要放在公開、沒有地區封鎖的網址，填在送審表單，並保持更新 | Terms 2.6(c) | 已有 `/privacy` |
| 審查分三段：風險評估 → 工具審查 → 端到端 QA（含人工） | 6 | |

文件**沒寫**的：Muse 呼叫時會不會帶使用者身分、OAuth 的流程細節、網域要求、MCP 的傳輸方式和協定版本、排程輪詢和推播的規定。

## 基本資料

| 欄位 | 內容 |
|---|---|
| 名稱 | Pal-Bridge |
| 一句話 | 你用你的 AI 助理，朋友用別家的，Pal-Bridge 是中間那座橋：互相傳訊息。每位好友可以傳什麼給你，由你決定。 |
| 使用限制（要揭露） | 要有一位好友（邀請連結或自己邀請）才用得到；朋友要有支援自訂 MCP＋OAuth 的 Personal Agent（不限 Muse）；Agent 依排程來拿消息，訊息和邀約可能要一小時以上才送到 |
| MCP 端點 | `https://tac-vm.duckdns.org/pal-bridge/mcp`（Streamable HTTP，stateless，JSON 回應） |
| 協定版本 | 2025-06-18、2025-11-25 都支援（SDK 1.32） |
| 驗證（目前） | OAuth（MCP 標準），使用者用 Google 登入，只存帳號代號；審核測試帳號用 `npm run add-user` 發的 key，只收 `Authorization: Bearer`，伺服器只存 SHA-256 |
| 網站 | `https://tac-vm.duckdns.org/pal-bridge/` |
| 隱私權政策 | `https://tac-vm.duckdns.org/pal-bridge/privacy` |
| 服務條款 | `https://tac-vm.duckdns.org/pal-bridge/terms` |
| 聯絡信箱 | VM 環境變數 `CONTACT_EMAIL`（2026-12-12 時還沒填，送審前確認） |

## 工具清單

所有工具都只用呼叫者自己的身分。看得到別人資料的只有好友之間的那幾種（暱稱、訊息、邀約、誰 +1）；沒有任何工具會回傳別人的空檔、圈子、誰略過，或別人用哪一家 Agent。

標註以 `src/tools.ts` 為準（2026-12-23，共 34 個）。「建議申報」是照平台的分類擬的，還沒跟審查方確認。

**Phase 1：兩個人的橋**

| 工具 | 建議申報 | `destructiveHint` | `openWorldHint` | 作用 |
|---|---|---|---|---|
| `get_updates` | Read |  |  | 排程每小時呼叫：新好友、訊息、邀約、提案、成團、行程變動。每筆有固定 `update_id` |
| `join_circle` | Write |  |  | 用朋友給的一次性連結成為好友 |
| `new_invite_link` | Write |  |  | 產生一次性、7 天有效的邀請連結 |
| `remove_friend` | Sensitive write | 是 |  | 刪除好友，兩人的訊息一併刪除 |
| `send_message` | Sensitive write |  | 是 | 傳短文字給一位好友的 Agent，可以附 https 網址。**會送到別人那邊** |
| `answer_waiting_message` | Write | 是 |  | 決定收不收一則等待中的訊息；不收就不會送到，7 天後刪除 |
| `get_messages` | Read |  |  | 和一位好友的訊息紀錄（7 天內） |
| `delete_messages` | Sensitive write | 是 |  | 刪除和一位好友的所有訊息 |
| `set_message_settings` | Write | 是 |  | 整個開關接收訊息 |
| `set_friend_permissions` | Write | 是 |  | 每位好友可以傳什麼：網址、多媒體、檔案 |
| `set_my_rules` | Write | 是 |  | 寫給自己 Agent 的規則，取代原本的清單 |
| `add_wish` | Write |  | 是 | 直接約指定的好友，或許給圈子（Phase 2）。**好友會看到短標題** |
| `plus_one` | Write |  |  | 對收到的邀約或願望表示有興趣 |
| `respond_to_proposal` | Write（待定） |  |  | 回覆「要去」或「略過」。按「要去」可能讓提案成團、通知同行的人 |
| `withdraw_from_plan` | Sensitive write | 是 |  | 退出已成團的行程，**會通知同行的人行程有變** |
| `list_my_plans` | Read |  |  | 我接下來確定要去的行程 |
| `report_calendar` | Write |  |  | 上傳「有事」的粗時段和檢查到哪一天。只收 `{date, slot}`，多一個欄位就拒收 |
| `set_weekly_pattern` | Write |  |  | 存每週固定可以約的時段 |
| `set_anchors` | Write |  |  | 存 2～3 個據點（區或捷運站） |
| `get_my_settings` | Read |  |  | 自己的週模板、據點、訊息設定、規則 |
| `set_wake_webhook` | Write |  | 是 | 登記一個網址，有新消息時呼叫它（不含內容） |
| `connect_another_agent` | Write | 是 |  | 產生 10 分鐘有效的連接碼，讓自己的另一個 Agent 接到同一個帳號 |
| `list_my_agents` | Read |  |  | 自己接上的 Agent |
| `set_primary_agent` | Write | 是 |  | 改由呼叫的這個 Agent 負責通知和排程 |
| `disconnect_agent` | Sensitive write | 是 |  | 中斷自己的某個 Agent |
| `get_my_circles` | Read |  |  | 自己的圈子、好友，以及每位好友的權限。只有自己看得到 |
| `list_my_wishes` | Read |  |  | 自己的願望和邀約 |
| `remove_wish` | Write | 是 |  | 刪除願望 |

**Phase 2：一圈朋友**

| 工具 | 建議申報 | `destructiveHint` | `openWorldHint` | 作用 |
|---|---|---|---|---|
| `create_circle` | Write |  |  | 建立自己的圈子 |
| `set_circle_people` | Write |  |  | 調整圈子裡有誰 |
| `set_default_circles` | Write |  |  | 設定各類活動預設許給哪個圈子 |
| `get_wish_pool` | Read |  |  | 好友許給自己的願望，以及誰 +1 |
| `renew_wish` | Write |  |  | 到期的願望再放一次 |
| `answer_friend_suggestion` | Write |  |  | 一起成團過後，要不要加為好友 |

`respond_to_proposal` 要不要報 Sensitive 是取捨。報了，每次回覆提案都要多按一張批准卡；不報，審查可能認為「要去」會觸發通知別人。建議報 Write，並在文件說明：回覆本身只記錄使用者自己的意願，成團通知是協調站依規則發出的。

## Rate limit 與錯誤處理

- 預期用量：每位使用者每小時 1 次排程（initialize＋`get_updates`，每天 1～2 次 `report_calendar`），加上對話中的零星呼叫。
- 每個帳號每分鐘 60 次，超過回 HTTP 429。訊息每人每小時 30 則。請求內容上限 1MB，超過回 413。
- key 錯誤或缺少：HTTP 401 `{"error":"unauthorized"}`。
- 參數錯誤或業務錯誤（例如提案已截止）：MCP 標準回應 `isError: true`，`content` 是給 AI 看的英文說明，例如 `this proposal is closed`、`unknown circle_id; use get_my_circles`。
- 伺服器錯誤：HTTP 500，不回傳內部細節。

## 測試帳號

我們用 API key，不需要簡訊或 Email 驗證碼，符合 5.5。在 VM 上預先發一把：

```sh
npm run add-user -- "Muse Reviewer"   # 印出一次性 key
```

**還沒做**：要讓審查員用到每個工具，需要一位會自動回訊息、有空檔的示範好友（Phase 1），以及一個至少 3 人的示範圈子（Phase 2），而且要在整個審查期間一直有效（空檔會過期）。送審前補一個建立和定期更新的腳本。

## 資料處理問卷（草稿答案）

| 問題 | 答案 |
|---|---|
| 存取哪些資料、為什麼 | 使用者填的暱稱；Google 帳號代號（開啟 Google 登入後），用來認出同一個人，不拿姓名和 Email；使用者要傳給好友的訊息和附件網址，用來轉送；使用者提供的據點（區域等級），用來挑見面地點；換算後的粗時段空閒狀態和願望文字，用來配對；提案的回覆紀錄，用來決定是否成團 |
| 是否存取行事曆內容 | **否**。只收「哪天哪個時段有事」。事件標題、地點、參與者不會離開使用者的 Agent，資料表也沒有可存放的欄位 |
| 怎麼保護 | 全程 HTTPS；整個資料庫加密；登入 token 和 API key 只存雜湊；存放的訊息要用雙方的登入 token 才打得開（不是端對端加密，傳送和讀取的當下會經過伺服器）；成團前不揭露任何人的回覆或名單 |
| 跟誰分享 | 不分享、不販售給第三方。訊息只有收發雙方看得到；成團後，一起去的人互相看到暱稱 |
| 存多久 | 訊息 7 天；過去日期的時間資料會刪除；加密備份放在營運者的電腦和一台租用的主機（Altare，荷蘭），各留最近 7 份；Alpha 結束後全部刪除 |
| 怎麼刪除 | 寫信到聯絡信箱，營運者手動刪除 |
| 是否用於訓練 AI 模型 | 否 |

## 送審前待辦

- [ ] Alan：設 `CONTACT_EMAIL`；準備商業驗證資料
- [ ] Alan：登入 platform.muse.ai 看送審表單，確認驗證方式有沒有 OAuth 選項、網域有沒有要求
- [ ] 決定 `respond_to_proposal` 報 Write 還是 Sensitive write
- [ ] 確認 `send_message` 報 Sensitive write 時（每次都要批准），「我的規則」裡允許自己回的訊息在 Muse 上還能不能自動送出
- [x] rate limit（每個帳號每分鐘 60 次）
- [ ] 示範好友和示範圈子腳本＋審查員測試 key
- [ ] 表單如果要英文版的隱私權政策和服務條款，補英文頁
- [x] OAuth connector
- [x] 真正的登入：Google（2026-12-25 上線）
- [ ] 重讀平台規則，確認改名後的名稱可用
