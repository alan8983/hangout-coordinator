# Opus storyboards (round 2)

Two directions. Both keep the bottom 14% of the frame (y 929–1080) for Traditional Chinese subtitles.

**Release gate.** Pane labels are plain text (Muse, Claude, ChatGPT, Gemini), no logos or brand colours, and only vendors that have completed a real plan may appear; two names can repeat. The frames assume Muse and Claude have passed; swap or repeat names to match. The end-card test note names exactly the vendors that passed.

---

## Storyboard A: "Redacted"

**Concept.** Two people on different agents get one plan, because only a small structured invitation crosses between them. The redaction bar now shows *what does not cross the bridge*: chat, context, calendar. As a message leaves a pane, everything but the invitation goes under a bar. Privacy falls out of that picture in one line; it is no longer the subject.

### Visual system

- **Background:** flat near-black `#0B0C0F`.
- **Type:** Space Grotesk (OFL) headlines, 120–180 px, max six words; numbers 460 px. JetBrains Mono (OFL) for labels, fields, code.
- **Colours:** text `#F2F2EE`, muted `#8B909A`; redaction bars `#2B2F38` with 1 px `#3A3F4A` edge; one accent, amber `#FFB000`, only for the found slot and the final mark. Red `#FF4D4D` once (rejected field).
- **Recreated UI:** flat rounded panes (radius 20), no chrome. Each pane header in mono caps: owner and agent, "ALAN · MUSE". Between panes, a central server column; lines run pane → server only, never pane → pane. The day is a strip of 7 cells, breakfast → late night.
- **Motion:** enter = un-redact (bar slides off right, 280 ms, easeOutCubic); leave = redact. When a message crosses the bridge, its pane redacts everything except the invitation, which travels as a mono card. Transitions: one full-width bar sweep.
- **Sound:** synthesized: low thud per bar, soft tick per slot cell, one sine chime on amber. A drone that cuts to silence before "One more thing".

### Spine

The bridge: two panes with different agent names and a server column between them. The repeated line **"Different agents. One plan."** (after the two-person beat and after the circle).

### Shot table

| Time | On screen | On-screen text | Voiceover |
|---|---|---|---|
| 0–4 | Black; headline un-redacts word by word | Four friends. One movie. | Four friends. One movie. |
| 4–12 | Chat bubbles pile up; a poll "Which day?" fills; "Seen by 2" | — | That means a group chat, a poll, and waiting on read receipts. |
| 12–18 | Four 7×7 week grids, every free cell visible | Everyone sees everyone's free time. | And everyone has to show everyone when they're free. |
| 18–20 | Bars slam over all four grids. Thud. Silence. | — | — |
| 20–24 | Headline | Everyone has an agent now. | Everyone has a Personal Agent now. |
| 24–30 | Four panes un-redact, headers ALAN · MUSE, BOB · CLAUDE, CARA · CHATGPT, DANA · GEMINI (per gate) | Just not the same one. | Just not the same one. So who makes the plan? |
| 30–34 | Title un-redacts; a server column drops between the panes | Hangout Coordinator 聚會協調站 | Hangout Coordinator. A bridge between different agents. |
| 34–41 | Two panes. Alan (Muse): "Ask Bob to dinner." His pane redacts; a mono card `invite · dinner` crosses to Bob (Claude): "Alan wants to ask you: dinner". Both get a calendar line. | Different agents. One plan. | Ask Bob to dinner. Only Bob gets the invitation, and his agent tells him. |
| 41–54 | Three panes around the server. Alan's wish "I want to see Dune 3 this weekend" crosses as `wish · Dune 3`; Bob and Cara +1. Mono "hours later". In the server, three barred day strips; Saturday afternoon turns amber. Bob and Cara get "Saturday afternoon, Alan's Dune 3. Going?" [I'm in] [Skip] | +1 = interested | Then a circle. Tell your agent a wish. Friends who are interested plus-one. When enough do, the server privately finds a time everyone is free, and each agent asks once. |
| 54–60 | Alan's and Bob's panes resolve to the line; Cara's pane stays barred | Saturday afternoon, Dune 3 with Alan and Bob. / Different agents. One plan. | Different agents. One plan. And nobody sees anyone's calendar. |
| 60–64 | Giant "1", mono URL field | MCP URL, whichever agent you use | One MCP URL, whichever agent you use. |
| 64–68 | "2", two buttons | I'm in · Skip | Two buttons: I'm in, or skip. |
| 68–74 | The "2" stays; buttons swap for `{ date, slot }`; a row with `title` added turns red and is struck | fields per busy mark | Your calendar sends two fields per busy mark: date and slot. Anything more is rejected. |
| 74–78 | "0" | LLM calls on the server | Zero LLM calls on the server. |
| 78–81 | Black. Silence. | One more thing. | One more thing. |
| 81–89 | Un-redacts: "Open source. Today." MIT, `github.com/alan8983/hangout-coordinator`, `npm install && npm start`, small mono test note (vendors that passed). Ends on one amber cell. | Open source. Today. | It's open source, today. Run it yourself, or connect your agent. |

Total 89 s; every line is at or under 2.5 words per second.

### Key frames

1. **48 s, the bridge** (`opus-a-1.html`). Alan · Muse left, history barred, wish visible. Server column centre: `wish · Dune 3` card, barred day strips, afternoon amber. Bob · Claude and Cara · Muse right, each asked once. Lines touch only the server.
2. **71 s, two fields** (`opus-a-2.html`). A 460 px "2"; `{ date, slot }` in white, `{ date, slot, title }` struck in red.
3. **16 s, the exposure** (`opus-a-3.html`). Four week grids, free cells white, caption above.

### Why this style

OpenAI's dark stage, type as hero, one accent; Gemini's defined motion ends and SFX per beat; Anthropic's silence before the turn. The bar pictures the bridge's rule: only the invitation crosses, never chat between agents.

**Risky solo:** redact-on-send must be one reusable component; the three-pane shot must read in three seconds; keep synthesized SFX few.

---

## Storyboard B: "One Sentence"

**Concept.** The film orbits one sentence, "Saturday afternoon, Dune 3 with Alan and Bob." We see what it should be, watch it explode into group-chat chaos, then watch it land, word for word the same, in two different agents. The bridge is proved by sameness: different vendors, identical sentence, both calendars.

### Visual system

- **Background:** warm paper `#F5F1E8`; 1 px baseline rule `#D9D2C3` at 52% height (562 px). The baseline is the bridge: every agent's card stands on the same line.
- **Type:** Newsreader (OFL) serif for the sentence and slogans (72 px on the baseline; number words 160 px); IBM Plex Sans / Plex Mono (OFL) for UI and code.
- **Colours:** ink `#1C1B19`; muted ink `#8A8478`; chaos `#B8B0A0`; one accent, cobalt `#2448D8`, for the slot and buttons.
- **Recreated UI:** white cards `#FFFFFF`, 1 px `#E3DCCD` border, no chrome, up to 900 px wide, may crop off frame. Each card's top-left carries owner and agent in Plex Mono: "Alan · Muse".
- **Motion:** everything lives on the baseline. Words slide along it and swap in place; cards rise from it and sink back; invitations travel along it as small mono tags. The camera pans along the baseline; about 10 cuts.
- **Sound:** no music. Key clicks as words land, low room tone, one plucked sine note whenever the sentence completes.

### Spine

The sentence, three times: alone (promise), then in two agents side by side (bridge), then small on the end card. Line: **"Different agents. Same sentence."**

### Shot table

| Time | On screen | On-screen text | Voiceover |
|---|---|---|---|
| 0–6 | Empty paper; the sentence types onto the baseline | Saturday afternoon, Dune 3 with Alan and Bob. | This is all you should have to hear. |
| 6–16 | Words break apart; grey bubbles push up, a poll card, "Seen by 3", pasted free times | — | Instead it's a group chat, a poll, waiting on read receipts, and everyone showing everyone when they're free. |
| 16–20 | Serif line | Everyone has an agent now. | Everyone has a Personal Agent now. |
| 20–26 | Four small cards rise from the baseline: Muse, Claude, ChatGPT, Gemini (per gate) | Just not the same one. | Just not the same one. So who makes the plan? |
| 26–31 | Title on the baseline; the cards' mono labels link only to a "server" label | Hangout Coordinator 聚會協調站 | Hangout Coordinator. One bridge between different agents. |
| 31–38 | Alan · Muse: "Ask Bob to dinner." A tag `invite · dinner` slides right along the baseline to Bob · Claude: "Alan wants to ask you: dinner" | — | Ask Bob to dinner. Only Bob gets the invitation, and his agent tells him. |
| 38–44 | Pan: Alan's wish card, huge | I want to see Dune 3 this weekend. | Then a circle. Tell your agent a wish; it goes to friends you chose. |
| 44–49 | Pan: Bob · Claude and Cara · Muse cards, "+1 · interested" | +1 means interested. | Friends who are interested plus-one. |
| 49–55 | Baseline becomes a 7-slot day strip; mono "a few hours later"; Saturday afternoon settles in cobalt | — | The server privately finds a time everyone is free. No poll. Nobody sees anyone's calendar. |
| 55–60 | Consent card: question and two buttons | Saturday afternoon, Alan's Dune 3. Going? [I'm in] [Skip] | Each agent asks its owner once. I'm in, or skip. |
| 60–66 | Two cards side by side, Alan · Muse and Bob · Claude, the same sentence; a calendar entry under each. Pluck. Silence. | Different agents. Same sentence. | Different agents. The same sentence, on both calendars. |
| 66–71 | Sentence swaps into a slogan; URL field under it | One URL. | One MCP URL and two approvals, whichever agent you use. |
| 71–76 | Swaps into; `{ date, slot }` under it | Two fields. | Two fields per busy mark from your calendar: date and slot. |
| 76–80 | Swaps into | Zero LLM calls. | And zero LLM calls on the server. |
| 80–83 | Paper, silence | One more thing. | One more thing. |
| 83–88 | "Open source, today." MIT, `github.com/alan8983/hangout-coordinator`, `npm install && npm start`, small test note (vendors that passed). The sentence returns small. | Open source, today. | It's open source, today. |

Total 88 s; lines fit at 2.5 words per second.

### Key frames

1. **63 s, same sentence** (`opus-b-1.html`). Slogan above; two cards on the baseline, Alan · Muse and Bob · Claude, identical sentence, "Saturday afternoon" in cobalt; a calendar chip under each.
2. **73 s, two fields** (`opus-b-2.html`). "Two fields." 160 px on the baseline; `{ date, slot }` under it.
3. **10 s, chaos** (`opus-b-3.html`). Grey bubbles, a poll, pasted free times, "Seen by 3".

### Why this style

Anthropic's one real task start to finish, plain sentences and silence as punctuation; Meta Muse's oversized chrome-less UI, few cuts and a consent card; Notion's outcome-first framing. Two vendors producing the same words is the cleanest picture of a bridge, with no agent-to-agent chat to draw.

**Risky solo:** per-word swaps need a custom text component (fall back to word slides); long pans must stay smooth; with no music, the TTS voice carries the mood.
