# Fable storyboards

Two directions, revised for round 2. A is dark, split-screen and literal: it shows the rows that cross between agents. B is light, one continuous morph and abstract: it shows one invitation crossing.

Pane labels below (Muse, Claude, ChatGPT, Gemini) are plain text and are placeholders for the release gate: before publishing, cut them to vendors that have completed a real plan, and update the end-card test note to match.

---

## A. "The Wire"

**Concept:** the screen is split for the whole video. On the left, people talk to their own agents, each pane labelled with a different agent. On the right, the only thing that crosses between them: the same few structured rows, whichever agent sent them.

### Visual system

- **Background:** near-black `#0B0D10`. A 1px vertical rule at 62% width divides the panes (left) from "THE WIRE" (right). The bottom 120px is a reserved subtitle band.
- **Type:** Inter (OFL) for headlines and chat, JetBrains Mono (OFL) for the right column, Noto Sans TC (OFL) for subtitles.
- **Colours:** text `#E8EAED`, dim text `#6B7480`, one accent amber `#FFB020` ("exposed" in the opening, then "crossed the wire"), reject red `#FF5A4F`, redaction bar `#2A2F36`.
- **Recreated UI:** chrome-less chat panes, each with a plain-text agent name and "Alan's agent". The right column is monospace rows: tool name, then its real input fields.
- **Motion:** nothing fades. Text snaps to a grid. What crosses the rule travels as a row along a thin amber line; what does not collapses into a redaction bar. Hard cuts.
- **Sound:** no music. A coded low drone, a relay tick per crossing row, a thud for the rejected call, silence before the last beat.

### Spine

The rule is the bridge. Different agent names on the left, identical rows on the right: every beat shows a different agent emitting the same row.

### Shot table (88s)

| Time | On screen | On-screen text | Voiceover |
|---|---|---|---|
| 0–10 | Full width. Headline, then a poll: four names, seven slots each, free slots lit amber | "Four friends. One movie." | Getting four friends to a movie means a group chat, a poll, and waiting. And everyone has to show everyone when they're free. |
| 10–18 | Poll cuts out. Two lines, then four empty panes snap in, each with a different agent name | "Everyone has an agent now." / "Just not the same one." | Everyone has a Personal Agent now. Just not the same one. So who makes the plan? |
| 18–23 | The rule draws top to bottom. Right header appears, empty | "Hangout Coordinator" / "THE WIRE" | Hangout Coordinator. Different agents on the left. One wire on the right. |
| 23–34 | Alan's pane (Muse): "Ask Bob to dinner". One row crosses. Bob's pane (Claude) speaks | `add_wish` `text "dinner"` `category "吃飯"` `min_people 2` `max_people 2` `person_ids [bob]` / "Alan wants to ask you: dinner" | Start with two. Ask Bob to dinner. Your agent sends one structured invitation, and Bob's agent, a different one, tells him. If the time works, it lands on both calendars. |
| 34–45 | Alan: the wish; a row crosses. Bob (Claude) and Cara (ChatGPT) each send the same short row | "I want to see Dune 3 this weekend" / `add_wish` `text "Dune 3"` `category "電影"` `min_people 3` `max_people 4` / `plus_one` `wish_id` ×2 | Then a circle. Say what you want to do. It goes to the friends you chose. Interested friends plus-one. Different agents, the same row. |
| 45–55 | A calendar event (title, place, attendees) becomes redaction bars; only busy marks cross. A mark with a third field stops at the rule in red | `report_calendar` `checked_through` `busy [{ date, slot }]` / `{ date, slot, title }` "REJECTED" | Calendars cross as busy marks. Two fields each: date and slot. Add a title, and the whole call is rejected. Nobody sees anyone's calendar. |
| 55–66 | Three panes ask the same question, two buttons each; one row per answer. Then all three panes show one line | "Saturday afternoon, Alan's Dune 3. Going?" / "I'm in" "Skip" / `respond_to_proposal` `proposal_id` `answer "join"` / "Saturday afternoon, Dune 3" | Plain code finds a slot everyone is free, and each agent asks once. I'm in, or skip. Then every agent says the same thing: Saturday afternoon, Dune 3. |
| 66–77 | Rule disappears. Four huge numerals, one at a time, mono captions | "1 MCP URL" / "2 buttons" / "2 fields" / "0 LLM calls" | One MCP URL, whichever agent you use. Two buttons. Two fields per busy mark. Zero LLM calls on the server: agents never negotiate. |
| 77–88 | Two seconds of silence on black, then end card | "Open source today." / "MIT" / `github.com/alan8983/hangout-coordinator` / `npm install && npm start` / "Tested end to end on Meta Muse (Alpha)" | One more thing. It's open source, today. |

### Key frames

1. **0:42, the bridge** (`frames/fable-a-1.html`). Left of the rule, three stacked panes: "Muse · Alan's agent", "Claude · Bob's agent", "ChatGPT · Cara's agent". Right, under "THE WIRE", one `add_wish` row and two identical `plus_one` rows, each joined to its pane by an amber line across the rule.
2. **1:08, the one** (`frames/fable-a-2.html`). No rule. A white numeral "1", 640px. Beside it, on its baseline, "MCP URL" in 72px mono, and under that "whichever agent you use", dim.
3. **0:08, the poll** (`frames/fable-a-3.html`). Headline top-left, 96px. Below, a four-row table: name, then seven cells from breakfast to late night. Free cells are solid amber, so everyone's free time is readable at a glance.

### Why this style

It borrows OpenAI's "type as a programmable interface" on a dark field, Anthropic's one real task and silence as punctuation, and Meta's chrome-less UI. Developers judge a bridge by what is on the wire; this shows it looks the same from every vendor.

**Risks:** every right-hand row must match `src/tools.ts` at render time, or the central claim is false. Rows crossing on a tick can read as instant; hold each crossing and show no clock. A dark log look can feel cold for a product about friends.

---

## B. "One Square"

**Concept:** a single vermilion square survives every scene. It starts as a full stop, becomes the poll's cells, then the invitation: the one thing that passes between panes belonging to different agents, and comes back as a time slot, a button and a cursor.

### Visual system

- **Background:** pale grey-green `#EEF1EC`; the end card inverts to ink `#14201B`.
- **Type:** Fraunces (OFL) for big headlines, Instrument Sans (OFL) for UI and captions, JetBrains Mono (OFL) for field names and the end card, Noto Serif TC (OFL) for subtitles.
- **Colours:** ink `#14201B`, vermilion `#E5482D` (the square), mid grey `#9AA39C`.
- **Recreated UI:** panes are rounded ink outlines, each with a person's name and a plain-text agent name. One horizontal ink line under them is the bridge; each pane drops a stem to it.
- **Motion:** no cuts until the final one. The square moves on eased straight paths along the line; clones leave it and return. Each move has a clear start and stop, then a held pause.
- **Sound:** a coded sine pluck each time the square lands, stepping up a scale; no music; silence under the result line; one low note on the final cut.

### Spine

The square crossing the line between differently labelled panes, plus the refrain "Different agents. One plan."

### Shot table (88s)

| Time | On screen | On-screen text | Voiceover |
|---|---|---|---|
| 0–9 | Headline; its full stop is the square. It multiplies into a 4×7 poll grid with names, every free cell visible | "Four friends. One movie." | Four friends, one movie. So: a group chat, a poll, and waiting. And everyone shows everyone when they're free. |
| 9–17 | Cells drop away, leaving four ink squares; each grows a pane outline with a different agent name | "Everyone has an agent now." / "Just not the same one." | Everyone has a Personal Agent now. Just not the same one. So who makes the plan? |
| 17–23 | A line draws under all four panes. The square lands on it | "Hangout Coordinator" / "Different agents. One plan." | Hangout Coordinator. A bridge between different people's agents. Different agents, one plan. |
| 23–33 | Alan's pane (Muse) speaks. The square travels down, along the line, up into Bob's pane (Claude) | "Ask Bob to dinner" / "Alan wants to ask you: dinner" | Start with two. Ask Bob to dinner. One invitation crosses, and Bob's agent, a different one, tells him. If the time works, it lands on both calendars. |
| 33–44 | Alan's wish. The square clones to two more panes; "+1" appears in each | "I want to see Dune 3 this weekend" / "+1" "+1" | Then a circle. Say what you want to do. Friends who are interested plus-one. That's interest, not a sign-up. |
| 44–54 | Each pane sends a strip of seven solid ink blocks down to the line, opaque to the viewer too. One vermilion square comes out | "Saturday · afternoon" | When enough do, it privately finds a time everyone is free. No poll. Nobody sees anyone's calendar. |
| 54–63 | The square rises into every pane as the ask, two buttons each. Then each pane shows the same line | "Saturday afternoon, Alan's Dune 3. Going?" / "I'm in" "Skip" | Each agent asks its owner once. I'm in, or skip. Then every agent, whichever one it is, says the same thing. |
| 63–68 | Panes clear. One serif sentence, the square as its full stop. Silence after | "Saturday afternoon, Dune 3 with Alan and Bob." | Saturday afternoon, Dune 3 with Alan and Bob. |
| 68–78 | The square counts: one, two side by side, two labelled `date` `slot`, none | "1 MCP URL" / "2 buttons" / "2 fields" / "0 LLM calls" | One MCP URL, whichever agent you use. Two buttons. Two fields per busy mark: date and slot. Zero LLM calls on the server. |
| 78–88 | Hard cut to ink. The square blinks as a terminal cursor | "Open source today." / "MIT" / `github.com/alan8983/hangout-coordinator` / `npm install && npm start` / "Tested end to end on Meta Muse (Alpha)" | One more thing. It's open source, today. |

### Key frames

1. **0:40, the bridge** (`frames/fable-b-1.html`). Three outlined panes in a row: Alan · Muse, Bob · Claude, Cara · ChatGPT. Alan's holds the wish; the other two hold "+1". Stems drop to one long ink line; the vermilion square sits on it, labelled "Hangout Coordinator".
2. **1:14, two fields** (`frames/fable-b-2.html`). A Fraunces "2", 600px, left. Right of it two vermilion squares labelled `date` and `slot` in mono, and under them "fields per busy mark." in 72px serif.
3. **1:22, the end card** (`frames/fable-b-3.html`). Ink background. "Open source today." in serif, then MIT, the repo URL and `$ npm install && npm start` in mono, the square as the cursor, and the test note in grey.

### Why this style

It borrows Notion's "metaphor before interface", Meta's morph-not-cut rhythm, Gemini's defined motion with a sound per beat, and Anthropic's one-line ending. One object passing between differently named panes makes the bridge visible without a diagram.

**Risks:** no cuts means one long Remotion composition; a late script change ripples through everything after it. The square must travel pane → line → pane, never pane to pane, or it reads as agents chatting. The line must stay a flat bar, not a map.
