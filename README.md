# 聚會協調站 Hangout Coordinator

把想做的事許給自己分好組的朋友，有興趣的人 +1，協調站私下找出大家都有空的時段。使用者只會被告知「週六下午跟 A、B 去看沙丘 3」。

A matchmaking backend for Personal Agents: friends post wishes ("see Dune 3 this weekend"), others +1, and the server privately picks a time slot everyone is free. Nobody ever sees anyone else's availability. It is an MCP server with built-in OAuth; it never calls an LLM.

## Supported Agents

Any Agent that can add a remote MCP server with OAuth (dynamic client registration):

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
