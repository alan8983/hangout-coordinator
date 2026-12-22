# Fable storyboards

Two directions. A is dark, split-screen and literal: it shows the data. B is light, one continuous morph and abstract: it shows the idea.

---

## A. "The Wire"

**Concept:** the screen is split for the whole video: on the left what people say to their agents, on the right the only things that cross the wire to the server, so the viewer watches how little gets through.

### Visual system

- **Background:** near-black `#0B0D10`. A 1px vertical rule at 62% width divides "YOU" (left) from "THE WIRE" (right).
- **Type:** Inter (OFL) for headlines and chat, JetBrains Mono (OFL) for the right column, Noto Sans TC (OFL) for subtitles.
- **Colours:** text `#E8EAED`, dim text `#6B7480`, one accent amber `#FFB020` (means "exposed" in the opening, "matched" later), reject red `#FF5A4F`, redaction bar `#2A2F36`.
- **Recreated UI:** chat bubbles with no app chrome, no avatars, a name label only. The right column is plain monospace rows, like a log.
- **Motion:** nothing fades. Text types on or snaps in on a grid; when something crosses the rule, it travels as a row and everything that does not cross collapses into a redaction bar. Exits are hard cuts.
- **Sound:** no music. A synthesized low drone (generated in code), one relay-style tick per row that crosses, a dull thud for the rejected call, full silence before the last beat.

### Spine

The vertical rule and the right-hand column. Every claim is shown as "this crossed, this did not".

### Shot table (86s)

| Time | On screen | On-screen text | Voiceover |
|---|---|---|---|
| 0–10 | Full width. Headline, then a poll stacks up: four names, each with their free slots lit amber | "Four friends. One movie." | Getting four friends to a movie means a group chat, a poll, and waiting. And everyone shows everyone when they're free. |
| 10–17 | Poll freezes, all amber cells pulse once. Two lines replace it | "Everyone has an agent now." / "They don't know each other." | Everyone has a Personal Agent now. But the agents don't know each other. |
| 17–23 | The rule draws top to bottom. Right column header appears, empty | "Hangout Coordinator" / "THE WIRE" | Hangout Coordinator. Watch the right side. |
| 23–35 | Left: Alan's bubble. Right: one row crosses. Then two "+1" rows cross from Bob and Cara; Dan sends nothing | "I want to see Dune 3 this weekend" / `wish` / `+1` / `+1` | Tell your agent what you want to do. It goes to the friends you chose. If they're interested, they plus-one. |
| 35–47 | Left: a calendar event with title, place, attendees. Only three values cross; the rest become redaction bars. A second call with a fourth field bounces off the rule in red | `date · slot · busy` / "REJECTED" | Then each agent uploads its owner's calendar. Three fields: date, slot, busy. Add a fourth, and the whole call is rejected. |
| 47–57 | Right: one row turns amber. Left: three bubbles, each with two buttons. One pane goes quiet; nothing marks it | "Saturday afternoon, Alan's Dune 3. Going?" / "I'm in" "Skip" | The server finds a slot everyone is free, and each agent asks once. I'm in, or skip. Nobody learns who skipped. |
| 57–63 | Left clears to one bubble, large | "Saturday afternoon, Dune 3 with Alan and Bob." | Saturday afternoon, Dune 3 with Alan and Bob. It's on your calendar. |
| 63–75 | Rule disappears. Four huge numerals, one at a time, each with a mono caption | "0 LLM calls" / "3 fields" / "2 buttons" / "1 MCP URL" | Zero LLM calls on the server, so nothing to prompt-inject. Three fields. Two buttons. One MCP URL. |
| 75–86 | Two seconds of silence on black, then end card | "Open source today." / "MIT" / repo URL / `npm install && npm start` / "Tested end to end on Meta Muse (Alpha)" | One more thing. It's open source, today. |

### Key frames

1. **0:08, the poll.** Headline top-left, 96px. Below it a 4-row table filling the width: name at left, then seven cells per row labelled breakfast to late night. Free cells are solid amber, so every person's free time is readable at a glance.
2. **0:42, three fields.** Left 62%: a calendar event block with three lines (title, place, attendees), each struck through by a grey bar. Right 38%: header "THE WIRE" in dim mono, one row `date · slot · busy` in white. Mid-frame on the rule, a red row with a fourth field stopped at the line, the word "REJECTED" beside it.
3. **1:06, the zero.** No rule. A numeral "0" 600px tall, centred slightly left, white. To its right, baseline-aligned, "LLM calls on the server" in 40px mono, dim. Nothing else.

### Why this style

It borrows OpenAI's "type as a programmable interface" on a near-empty dark field, Anthropic's "one real task start to finish" and silence as punctuation, and Meta's recreated chrome-less UI and visible consent. The audience is developers; a wire view is how they already judge a privacy claim.

**Risks:** the right column must match the real tool payloads exactly, or the video's central claim is false; check every row against the server before rendering. The split screen leaves little room for Chinese subtitles, so they need a reserved bottom band. A dark log look can read as cold for a product about friends.

---

## B. "One Square"

**Concept:** a single small square survives every scene, as a full stop, a poll cell, an agent, a time slot, a button and a cursor, so the whole video is one unbroken morph on a light page.

### Visual system

- **Background:** pale grey-green `#EEF1EC`; the end card inverts to ink `#14201B`.
- **Type:** Fraunces (OFL) for big headlines, Instrument Sans (OFL) for UI and captions, JetBrains Mono (OFL) for the end card, Noto Serif TC (OFL) for subtitles.
- **Colours:** ink `#14201B`, vermilion `#E5482D` (the one square), mid grey `#9AA39C`.
- **Recreated UI:** only two bubbles in the whole film, drawn as rounded ink outlines growing out of the square. No panes, no chrome.
- **Motion:** no cuts until the final one. The square moves on eased straight paths; other squares are cloned from it and return to it. Each move has a clear start and stop, then a held pause.
- **Sound:** one synthesized pluck (sine with fast decay, generated in code) each time the square lands, stepping up a scale; no bed music; silence under the result line; a single low note on the final cut.

### Spine

The vermilion square, plus the refrain "Nobody sees" spoken twice.

### Shot table (82s)

| Time | On screen | On-screen text | Voiceover |
|---|---|---|---|
| 0–9 | Headline; its full stop is the square. It multiplies into a 4×7 poll grid with names, every free cell visible | "Four friends. One movie." | Four friends, one movie. So: a group chat, a poll, and waiting. And everyone shows everyone when they're free. |
| 9–16 | Grid cells drop away, leaving four ink squares in a row, far apart | "Everyone has an agent now." / "They don't know each other." | Everyone has a Personal Agent now. But the agents don't know each other. |
| 16–22 | The vermilion square settles in the centre. Four lines draw to it; none between the four | "Hangout Coordinator" | Hangout Coordinator sits in the middle. Agents never talk to each other. Only to it. |
| 22–32 | One ink square grows a bubble. Two of the others pop a "+1"; one does not | "I want to see Dune 3 this weekend" / "+1" "+1" | Say what you want to do. Friends who are interested plus-one. That's interest, not a sign-up. |
| 32–44 | Each agent sends a strip of seven solid ink blocks into the centre; they are opaque to the viewer too. One vermilion square comes out | "Saturday · afternoon" | When enough do, the server privately finds a slot everyone is free. No poll. Nobody sees anyone's calendar. |
| 44–54 | The square grows the ask bubble with two buttons. One agent square dims slightly, unmarked | "Saturday afternoon, Alan's Dune 3. Going?" / "I'm in" "Skip" | Each agent asks once. I'm in, or skip. There is no decline button, and nobody sees who skipped. |
| 54–60 | Everything clears. One serif sentence, the square as its full stop. Silence after the line | "Saturday afternoon, Dune 3 with Alan and Bob." | Saturday afternoon, Dune 3 with Alan and Bob. |
| 60–72 | The square counts: none, three in a row, two side by side, one. A numeral beside each | "0 LLM calls" / "3 fields" / "2 buttons" / "1 MCP URL" | Zero LLM calls on the server. Three fields from your calendar. Two buttons. One MCP URL. |
| 72–82 | Hard cut to ink. The square blinks as a terminal cursor | "Open source today." / "MIT" / repo URL / `npm install && npm start` / "Tested end to end on Meta Muse (Alpha)" | One more thing. It's open source, today. |

### Key frames

1. **0:19, the middle.** Four 48px ink squares at the corners of a wide rectangle, labelled Alan, Bob, Cara, Dan in small grey caps. One 48px vermilion square dead centre. Four thin ink lines from corners to centre. "Hangout Coordinator" in Fraunces, 72px, centred below.
2. **0:40, the opaque strips.** Four vertical strips of seven solid ink blocks converge on the centre, with no labels and no pattern readable in them. A single vermilion square sits to the right of the centre, with "Saturday · afternoon" in 36px sans beside it. Two thirds of the frame is empty.
3. **0:57, the sentence.** Centred, two lines of Fraunces at 110px: "Saturday afternoon," / "Dune 3 with Alan and Bob" followed by the vermilion square as the full stop. Nothing else on the page.

### Why this style

It borrows Notion's "metaphor before interface", Meta's morph-not-cut rhythm and one idea per screen, Gemini's motion with a defined start and end plus a sound on each beat, and Anthropic's ending on one line after a hard turn. Hiding the availability strips from the viewer makes the privacy claim felt instead of stated.

**Risks:** a film with no cuts means one long Remotion composition with shared state; every transition has to be hand-timed, and a late script change ripples through everything after it. Abstraction may undersell that this is real, working software, so the end card has to carry the proof. Squares must not start to look like cards or map pins, both already rejected.
