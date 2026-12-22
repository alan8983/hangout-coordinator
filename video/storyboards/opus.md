# Opus storyboards

Two directions. Both reserve the bottom 14% of the frame for Traditional Chinese subtitles, so nothing important sits there.

---

## Storyboard A: "Redacted"

**Concept.** Privacy is the product, so the visual language is redaction: whatever the product hides gets covered by a bar; only the one slot that works is ever revealed.

### Visual system

- **Background:** flat near-black `#0B0C0F`.
- **Type:** Space Grotesk (OFL) headlines, 120–180 px, max six words; JetBrains Mono (OFL) for UI, code and captions.
- **Colours:** text `#F2F2EE`; redaction bars `#2B2F38`, 1 px `#3A3F4A` edge; one accent, amber `#FFB000`, only for the found slot and the final mark. Red `#FF4D4D` once (rejected field).
- **Recreated UI:** flat rounded bubbles (radius 20), no chrome, no logos. Agents are neutral circles with the owner's initial and a mono label "Alan's agent". The day is a strip of 7 cells, breakfast → late night.
- **Motion:** enter = un-redact (bar slides off right, 280 ms, easeOutCubic); leave = redact. Scene transitions: one full-width bar sweep. No fades, no text scaling.
- **Sound:** synthesized in code: low thud when a bar lands, soft tick per slot cell, one sine chime on amber. A synthesized drone that cuts to silence before "One more thing".

### Spine

The redaction bar, plus the repeated line **"Nobody sees ___."** (your calendar / who skipped).

### Shot table

| Time | On screen | On-screen text | Voiceover |
|---|---|---|---|
| 0–4 | Black, headline un-redacts word by word | Four friends. One movie. | Four friends. One movie. |
| 4–12 | Group chat bubbles pile up fast; a poll card "Which day?" fills with votes; "Seen by 2" under the last message | — | That means a group chat, a poll, and waiting on read receipts. |
| 12–18 | Four 7×7 week grids, one per friend, every free cell visible | Everyone sees everyone's free time. | And everyone has to show everyone when they're free. |
| 18–20 | Bars slam over all four grids. Thud. Silence. | — | — |
| 20–28 | Four agent circles far apart, a dotted line between two of them breaks | Everyone has an agent now. / They don't know each other. | Everyone has a Personal Agent now. But the agents don't know each other. |
| 28–32 | Title un-redacts | Hangout Coordinator 聚會協調站 | Meet Hangout Coordinator. |
| 32–48 | Three bubble panes (Alan, Bob, Cara) around a central server box. Alan's wish travels in; Bob and Cara +1. Inside the box, three redacted day strips stack; one cell turns amber. Each pane gets "Saturday afternoon, Alan's Dune 3. Going?" [I'm in] [Skip] | +1 = interested | Say what you want to do. Friends who are interested plus-one. When enough do, the server privately finds a time everyone is free, and each agent asks its owner once. |
| 48–54 | Alan's and Bob's panes resolve to the line; Cara's pane is redacted, nothing about her shown | Saturday afternoon, Dune 3 with Alan and Bob. | That's all you hear. No poll. Nobody sees anyone's calendar. |
| 54–59 | Giant white "0", 420 px tall | LLM calls on the server | Zero LLM calls on the server. Nothing to prompt-inject. |
| 59–64 | "3", then `date · slot · busy`; a fourth field `title` slides in, turns red, whole row rejected | fields from your calendar | Three fields leave your calendar. Add a fourth, and the call is rejected. |
| 64–69 | "2", two buttons; a name above Skip gets redacted | Nobody sees who skipped. | Two buttons. Nobody learns who skipped. |
| 69–74 | "1", a mono URL field | MCP URL | One MCP URL to connect. Friends can mix agents. |
| 74–77 | Black. Silence. | One more thing. | One more thing. |
| 77–88 | Un-redacts: "Open source. Today." then MIT, `[repo URL]`, `npm install && npm start`; small mono line "Tested end to end on Meta Muse (Alpha)". Ends on one amber cell. | Open source. Today. | Hangout Coordinator is open source, today. |

Total 88 s; every VO line fits at 2.5 words per second.

### Key frames

1. **17 s, the exposure.** Four 360 px week grids in a row, 40 px gutters, centred. Each is 7 days × 7 slots; free cells `#F2F2EE`, busy `#1A1C22`; initial in 28 px mono above. Caption 64 px centred above. Next beat: bars cover all four.
2. **40 s, the server.** Centre: 520 × 300 px outlined box, mono "server" top-left. Inside, three stacked day strips (56 px cells), all barred except the Saturday-afternoon cell, glowing amber. Alan's pane left (420 px); Bob above Cara on the right. Lines run from each pane to the box only, never between panes.
3. **61 s, the rejected field.** A 420 px "3" in the left third. Right: mono row `{ date, slot, busy }` at 56 px; a fourth token `title` in red follows, and a red bar strikes the whole row.

### Why this style

Borrows OpenAI's dark stage, type as hero and one accent; Gemini's defined start/end on every motion and an SFX per feature beat; Anthropic's silence before the turn. The redaction device is a literal picture of "nobody sees".

**Risky solo:** the redaction wipe must be one exact reusable component or it looks cheap; the overlap shot must read in 3 seconds; synthesized SFX can sound thin, so keep them few.

---

## Storyboard B: "One Sentence"

**Concept.** The whole film orbits one sentence, "Saturday afternoon, Dune 3 with Alan and Bob." We see what it should be, watch it explode into group-chat chaos, then watch Hangout Coordinator collapse everything back into it.

### Visual system

- **Background:** warm paper `#F5F1E8`, faint 1 px baseline rule `#D9D2C3` at 52% height.
- **Type:** Newsreader (OFL) serif for the sentence and slogans (72 px, always on the baseline); IBM Plex Sans / Plex Mono (OFL) for UI and code.
- **Colours:** ink `#1C1B19`; muted ink `#8A8478`; chaos messages `#B8B0A0`; one accent, cobalt `#2448D8`, for the slot and buttons.
- **Recreated UI:** one oversized card at a time, up to 900 px wide, white `#FFFFFF`, 1 px `#E3DCCD` border, no chrome, may crop off frame. Agents only as "Alan's agent" in Plex Mono, no logos.
- **Motion:** everything lives on the baseline. Words slide along it and swap in place (letters reflow, no fades); cards rise from it and sink back. The camera pans along the baseline instead of cutting; about 10 cuts total.
- **Sound:** no music. Synthesized key clicks as words land, low room tone, one plucked sine note whenever the sentence completes. Silence is punctuation.

### Spine

The sentence itself, appearing three times (open, middle, end), and the line **"This is all you hear."**

### Shot table

| Time | On screen | On-screen text | Voiceover |
|---|---|---|---|
| 0–6 | Empty paper; the sentence types onto the baseline | Saturday afternoon, Dune 3 with Alan and Bob. | This is all you should have to hear. |
| 6–16 | The words break apart; grey chat bubbles push up from the baseline, a poll card, "Seen by 3", someone pastes their free times | — | Instead it's a group chat, a poll, waiting on read receipts, and everyone showing everyone when they're free. |
| 16–24 | Chaos sinks below the line. Two serif lines in sequence | Everyone has an agent now. / They've never met. | Everyone has a Personal Agent now. But the agents don't know each other. |
| 24–30 | Title on the baseline; small mono labels "Alan's agent", "Bob's agent" each link only to a "server" label | Hangout Coordinator 聚會協調站 | Hangout Coordinator. Agents never talk to each other, only to the server. |
| 30–36 | Pan right: Alan's wish card, huge | I want to see Dune 3 this weekend. | Alan tells his agent what he wants to do. |
| 36–41 | Pan right: Bob's card with "+1 · interested" | +1 means interested. | Friends who are interested plus-one. |
| 41–47 | The baseline becomes a 7-slot day strip (breakfast → late night); slots blur, Saturday afternoon settles in cobalt | — | The server privately finds a time everyone is free. |
| 47–53 | Consent card fills the frame: question and two buttons | Saturday afternoon, Alan's Dune 3. Going? [I'm in] [Skip] | Each agent asks its owner once. In, or skip. |
| 53–59 | The sentence reassembles on the baseline; a small calendar entry slides under it. Pluck. Silence. | Saturday afternoon, Dune 3 with Alan and Bob. | This is all you hear. |
| 59–64 | Sentence swaps word by word into | Zero LLM calls. | The server never calls an LLM. Nothing to prompt-inject. |
| 64–69 | Swaps into; under it in mono `date · slot · busy` | Three fields. | Three fields leave your calendar. Titles and places never do. |
| 69–73 | Swaps into; the two buttons under it | Two buttons. | Two buttons. Nobody learns who skipped. |
| 73–77 | Swaps into; a URL field under it | One URL. | One MCP URL to connect. |
| 77–80 | Paper, silence | One more thing. | One more thing. |
| 80–88 | "Open source, today." MIT, `[repo URL]`, `npm install && npm start`, small "Tested end to end on Meta Muse (Alpha)". The sentence returns small at the bottom of the safe area. | Open source, today. | It's open source, today. |

Total 88 s; lines fit at 2.5 words per second.

### Key frames

1. **3 s, the promise.** Paper, baseline rule full width at 52% height. Sentence 72 px Newsreader, left-aligned at 160 px, half typed, a 3 px cobalt caret after "Dune 3".
2. **50 s, consent.** One white card 900 × 420 px, centred, its top edge 180 px from the top. Mono "Alan's agent" 24 px top-left inside. Question 56 px serif. Two buttons 280 × 84 px at the bottom: "I'm in" solid cobalt with white text, "Skip" outlined in muted ink. Nothing else on screen.
3. **66 s, number swap.** Mid-swap frame: "Zero LLM calls." letters are sliding out leftward along the baseline while "Three fields." slides in from the right, the two sharing the baseline. Under it, 32 px Plex Mono `date · slot · busy` in muted ink.

### Why this style

Borrows Anthropic's one real task start to finish, plain sentences and silence as punctuation; Meta Muse's oversized chrome-less UI, few cuts and a consent card; Notion's outcome-first framing. The sentence is the core promise made literal: you hear one line, nothing else.

**Risky solo:** letter-level reflow needs a custom text-morph component (per-glyph positions; fall back to word slides if fiddly); long horizontal pans must stay smooth; with no music, the TTS voice carries the mood and must not sound robotic.
