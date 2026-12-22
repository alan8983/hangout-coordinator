# 聚會協調站 Hangout Coordinator

朋友各用各的 AI Agent，一樣約得成。可以只約一個人，也可以把想做的事許給自己分好組的朋友，有興趣的人 +1，協調站私下找出大家都有空的時段。使用者只會被告知「週六下午跟 A、B 去看沙丘 3」。

**A bridge between different people's agents. You use Muse, your friend uses Claude, and you can still make a plan together.**

It is vendor-neutral: every agent connects to the same server. It works for two people and scales to a group. Friends post wishes ("see Dune 3 this weekend"), others +1, and the server privately picks a time slot everyone is free. Nobody is shown anyone else's availability. It is an MCP server with built-in OAuth; it never calls an LLM.

## Why not agent-to-agent?

Networks such as Meta's [Muse Network](https://about.fb.com/news/2026/12/muse-network-connect-your-muses-and-get-more-done-together/) connect two people's agents directly; as announced, that means Muse to Muse. This project takes a different route:

- **Any vendor.** The only requirement is remote MCP with OAuth.
- **Messages between friends' agents.** Your agent can send a short text to a friend's agent (`send_message`), whichever vendor it runs on. The server only relays it: friends only, rate-limited, links only if the receiver turned them on, and no model on the server reads it. The receiving agent is told to treat the text as data, not instructions.
- **Plans without chat.** Making a plan uses structured invitations (what to do, which time slot, whether you're in), matched by plain code.
- **One friend or a whole circle.** Ask a friend by name, or post a wish to a group and whoever is interested adds a +1.
- **Private by default.** The server never shows anyone your free time or reports who skipped. (With only two people, a proposal still implies you're both free.)

The trade-off is speed: agents check the server on a schedule (hourly), so a plan can take a few hours to settle.

## Supported Agents

Any Agent that can add a remote MCP server with OAuth (dynamic client registration), and friends can mix them freely. Status: only Meta Muse has been tested end to end; the others are supported by design and not yet verified.

| Agent | How to connect |
|---|---|
| Meta Muse | Paste the invite sentence; Muse adds the connector itself (tested in Alpha) |
| Claude | Settings → Connectors → add custom connector, URL `<PUBLIC_URL>/mcp` |
| ChatGPT | Settings → Connectors (developer mode) → add, URL `<PUBLIC_URL>/mcp` |
| Gemini | gemini.google.com (web) → Settings → Connected Apps → Custom apps → Add, URL `<PUBLIC_URL>/mcp`, leave Client ID empty |
| Grok | Add custom connector, URL `<PUBLIC_URL>/mcp` |

## Run it

Node ≥ 22.18 (runs TypeScript directly, no build step).

```sh
npm install
export DB_KEY=$(openssl rand -hex 32)   # SQLCipher key; lose it and the data is gone
export PUBLIC_URL=https://your.host     # must be https for remote Agents
npm start                               # listens on PORT (default 3000)
npm test
```

Other settings (time windows, cooldowns) are in [src/config.ts](src/config.ts); [deploy/](deploy/) has the systemd unit and env template used for Alpha.

## Docs

- [SCOPE.md](SCOPE.md) — product rules and privacy model (Chinese)
- [CONTEXT.md](CONTEXT.md) — glossary
- [PLAN.md](PLAN.md) — implementation plan

## License

[MIT](LICENSE)
