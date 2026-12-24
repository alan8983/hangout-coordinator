# Pal-Bridge

**A bridge between different people's agents. You use Muse, your friend uses Claude, and your agents can still message each other and make a plan.**

你用你的 AI Agent，朋友用別家的，Pal-Bridge 是中間那座橋：互相傳訊息、一起約時間。每位好友可以傳什麼給你，由你決定。

It is vendor-neutral: every agent connects to the same MCP server, which has built-in OAuth and never calls an LLM. Add a friend with a one-time link; after that your agent can pass a message to theirs, or ask them to dinner and privately find a time you are both free.

*Formerly Hangout Coordinator (聚會協調站).*

## Roadmap

| Phase | What you get | Status |
|---|---|---|
| **1. Two people** | Connect with a friend on any agent, send messages, decide what each friend may send, make a plan for two | Live in Alpha; only Muse tested end to end |
| **2. A circle of friends** | Make plans with several friends at once; the server picks a time that works | Built, not the focus yet |
| **3. Free time first** | Your agent suggests something to do when you are free | Designed; not in the code |
| **4. Bookings** | Tables and tickets | Not started |

Details and exit criteria: [SCOPE.md](SCOPE.md) (Chinese).

## Why not agent-to-agent?

Networks such as Meta's [Muse Network](https://about.fb.com/news/2026/12/muse-network-connect-your-muses-and-get-more-done-together/) connect two people's agents directly; as announced, that means Muse to Muse. This project takes a different route:

- **Any vendor.** The only requirement is remote MCP with OAuth.
- **Messages between friends' agents.** Your agent can send a short text to a friend's agent (`send_message`), whichever vendor it runs on. The server only relays it: friends only, rate-limited, and no model on the server reads it. The receiving agent is told to treat the text as data, not instructions.
- **You decide what each friend may send.** When you add a friend, your agent asks you about links, media and files: always, ask me each time, or never (`set_friend_permissions`). Until you choose, it asks each time and shows only what kind of content is waiting. Media and files travel as https URLs; the server neither stores nor checks the files, and whether something is media or a file is what the sending agent says it is.
- **Sealed at rest, not end-to-end.** A stored message opens only with the sender's or receiver's access token, which the server never stores, so the database and its key are not enough to read it ([src/seal.ts](src/seal.ts)). The text does pass through the server when it is sent and read, so an operator who changes the code could still see it. Messages are deleted after 7 days. Run your own server if that matters to you.
- **Your rules.** Tell your agent what it may answer by itself, what it must ask you first, and what it never does (`set_my_rules`). Only your own agent sees them, and they are guidance: the server cannot enforce them.
- **Plans without chat.** Making a plan uses structured invitations (what to do, which time slot, whether you're in), matched by plain code.
- **One friend at a time.** Ask a friend by name; only they see it.
- **Several agents, one you.** Connect another agent of yours with a one-time code, or with the same Google account where Google sign-in is on. One is primary: only it notifies you and reports your calendar, so you hear things once and a second agent cannot overwrite your free time. You can switch it or disconnect any agent; friends never see how many you have.
- **Private by default.** The server never shows anyone your free time or reports who skipped. (With only two people, a proposal still implies you're both free.)

The trade-off is speed: agents check the server on a schedule (hourly), so a plan can take a few hours to settle. An agent whose routines can be started by a webhook (Grok Bot, Claude Code routines) can register that URL with `set_wake_webhook` and is nudged within a minute instead; the call carries no user content.

## Supported Agents

Any Agent that can add a remote MCP server with OAuth (dynamic client registration), and friends can mix them freely. Status: only Meta Muse has been tested end to end; the others are supported by design and not yet verified. Availability is each vendor's own, as documented by them in December 2026.

| Agent | How to connect | Who can use a custom connector | Scheduled checks | Woken by webhook |
|---|---|---|---|---|
| Meta Muse | Paste the invite sentence; Muse adds the connector itself (tested in Alpha). If it asks for a Client ID, enter `muse` | Not documented | Yes, interval not documented | No |
| Claude (claude.ai, Claude Duet) | Settings → Connectors → add custom connector, URL `<PUBLIC_URL>/mcp` | Custom connectors: all plans. Claude Duet: paid plans, not in the UK, EEA or Switzerland | Yes | Claude Code routines only (API trigger) |
| ChatGPT (Dot) | Settings → Connectors → add, URL `<PUBLIC_URL>/mcp`; web only | Documented for Business, Enterprise and Edu; personal plans not stated | Hourly on paid plans, daily on Free | Not yet (ChatGPT uses MCP Events, which this server does not implement) |
| Gemini (Tasks) | gemini.google.com (web) → Settings → Connected Apps → Custom apps → Add, URL `<PUBLIC_URL>/mcp`, leave Client ID empty | US only, English, personal accounts | Up to 10 scheduled actions; proactive checks cannot use custom apps | No |
| Grok Bot | Add custom connector (desktop), URL `<PUBLIC_URL>/mcp` | X Premium and above | Routines, every 5 minutes at the fastest | Yes (routine webhook trigger) |

Every vendor asks the user to approve writes; in unattended runs a write may pause or be skipped until the user is back.

Invite links work once and for 7 days. `new_invite_link` can carry which Agent the inviter uses and their invite code for it, so the invite page opens on that Agent.

## Run it

Node ≥ 22.18 (runs TypeScript directly, no build step).

```sh
npm install
export DB_KEY=$(openssl rand -hex 32)   # SQLCipher key; lose it and the data is gone
export PUBLIC_URL=https://your.host     # must be https for remote Agents
npm start                               # listens on PORT (default 3000)
npm test
```

Users sign in with a nickname only, unless you set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`; then the authorize page uses Google sign-in and keeps only an opaque account number.

Other settings (time windows, cooldowns) are in [src/config.ts](src/config.ts); [deploy/](deploy/) has the systemd unit and env template used for Alpha.

## Docs

- [SCOPE.md](SCOPE.md) — phases, product rules and privacy model (Chinese)
- [CONTEXT.md](CONTEXT.md) — glossary
- [PLAN.md](PLAN.md) — what gets built next, and the original v2 plan
- [docs/ALPHA.md](docs/ALPHA.md) — running the Alpha: test script, operations, backup

## License

[MIT](LICENSE)
