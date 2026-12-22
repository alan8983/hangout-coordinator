# Hangout Coordinator — Launch Video Storyboards

Two contrasting 16:9 (1920×1080) keynote directions for solo Remotion production. Both keep the bottom 12% (`y = 950–1080px`) clear for Traditional Chinese subtitles (`Noto Sans TC`, SIL OFL).

---

## Storyboard 1: Airlock

**Concept:** A dark systems keynote where a luminous horizontal barrier separates Personal Agents from a deterministic server, proving privacy by visibly rejecting extra data on screen.

### Visual system
- **Background:** Obsidian `#0B0D10`, with a subtle `#181C22` 48px grid during protocol shots.
- **Typefaces (SIL OFL):** `Space Grotesk` (Bold/Medium) for headlines and big numerals; `JetBrains Mono` for payloads, slots, and CLI commands.
- **Colours:** Bone `#F2F4F7` text; slate `#7D8590` labels; `#14181F` surfaces (`1px solid #262C36`); emerald `#22D3A6` for valid/matched states; vermilion `#F04438` strictly for exposed calendars and rejected fields.
- **Recreated UI:** Chrome-free 1px-bordered panes: minimal chat rows, a 7-slot day strip (`breakfast`–`late night`), and monospace JSON blocks.
- **Motion:** Snapped exponential easing (`cubic-bezier(0.16, 1, 0.3, 1)`). Text enters via clip-path masks and snaps to grid coordinates rather than fading. Invalid data hits the airlock, flashes `#F04438` for 180ms, and recoils 24px.
- **Sound (unlicensed):** Procedural Web Audio/Python synthesis: 55Hz sub-bass swells on reveals, 4ms mechanical relay clicks on `+1`/`I'm in`, a 110Hz dull thud on rejection, and 1.2s silence before the finale.

### Spine
- **Verbal:** *"Nobody sees ___."* (calendar, who skipped, an LLM) → *"You only hear the plan."*
- **Visual:** The **Airlock Line**—a 1px horizontal divider that lets only 3-field payloads cross.

### Shot table (76s)

| Time | On screen | On-screen text | English voiceover |
|---|---|---|---|
| 0:00–0:11 | Big headline splits into a group chat and 4-person availability poll lighting up `#F04438`; `Read by 3` stacks. | `Four friends. One movie.` / `Poll: 4/4 exposed` | Four friends. One movie. So you start a group chat, drop a poll, wait on read receipts—and show everyone your entire week. |
| 0:11–0:20 | Grid collapses into two isolated agent panes on left and right, empty dark space between. | `Everyone has a Personal Agent now.` → `They don't know each other.` | Everyone has a Personal Agent now. [pause] They just don't know each other. |
| 0:20–0:29 | `#22D3A6` Airlock Line draws across center. Alan's pane sends a wish; chosen friends tap `+1`. | `Hangout Coordinator` / `"I want to see Dune 3 this weekend"` / `+1 (Interested ≠ sign-up)` | Hangout Coordinator. Tell your agent a wish. Friends you choose tap plus one—just interest, not a sign-up. |
| 0:29–0:41 | Agents talk only to center server—never each other. 7-slot strip highlights `Sat · afternoon`; prompt shows `[I'm in] [Skip]`, then outputs one calendar line. | `Saturday afternoon, Alan's Dune 3. Going?` → `Saturday afternoon, Dune 3 with Alan and Bob.` | Agents never talk to each other. The server privately matches a free slot, asks once—I'm in, or Skip—and you only hear the final plan. |
| 0:41–0:48 | Left: giant `0`. Right: deterministic server box pulsing pure match rules, zero LLM edges. | `0` / `LLM calls on the server` / `Hard-coded logic. Nothing to prompt-inject.` | Zero LLM calls on the server. All logic is hard-coded—nothing to prompt-inject. |
| 0:48–0:57 | Left: giant `3`. Right: `{date, slot, busy}` crosses the Airlock Line; 4th field `title: "Dentist"` hits `#F04438` and bounces back `REJECTED`. | `3` / `date · slot · busy` / `4th field → REJECTED` | Three fields leave your calendar: date, slot, busy. One extra field, and the call is rejected. |
| 0:57–1:05 | Giant `2` (`I'm in`/`Skip`, no decline) slides into giant `1` (one MCP URL + 2 OAuth checks; footnote: `Tested end-to-end: Meta Muse (Alpha)`). | `2 buttons. Nobody learns who skipped.` → `1 MCP URL. 2 approvals.` | Two buttons—no decline, nobody learns who skipped. One MCP URL and two approvals to connect. |
| 1:05–1:16 | Hard cut to `#0B0D10`, 1.2s silence. Headline, install bar, and spec badges snap in. | `One more thing.` / `Open source today.` / `聚會協調站 · MIT · SQLCipher · Node ≥ 22.18` / `npm install && npm start` | [silence] One more thing. It's open source today—MIT licensed, encrypted with SQLCipher. Run it yourself with one command. |

### Three key frames
1. **0:06 — Exposed Poll:** `#0B0D10` canvas. Top-left (`x=120, y=90`): `Four friends. One movie.` (`Space Grotesk` 48px, `#7D8590`). Center (`x=120–1800, y=220–860`): 4×7 `#14181F` slot matrix with open cells filled `#F04438` (22% opacity), stamped `FREE`. Bottom-right (`420×220px`) chat pane shows `"Who's free Sat?"` and `Read by 3`.
2. **0:53 — Rejected 4th Field:** Left (`x=140, y=180`): numeral `3` (320px, `#F2F4F7`) over `Fields uploaded` (36px). Right (`x=720–1780`): `2px` `#22D3A6` Airlock Line at `y=520`. Above it, a `#14181F` JSON block lets `date`, `slot`, `busy` pass cleanly downward; `"title": "Dentist"` stops dead at `y=518` with `#F04438` glow and `400 REJECTED`.
3. **1:13 — Terminal End Card:** Centered on `#0B0D10`: `Open source today.` (96px, `y=210`), `Hangout Coordinator · 聚會協調站` (32px `#7D8590`, `y=340`), a `960×96px` `#14181F` command bar (`1px solid #22D3A6`, `y=450`) showing `$ npm install && npm start` (`JetBrains Mono` 36px), and four badges (`MIT`, `SQLCipher`, `Node ≥ 22.18`, repo URL) at `y=600`.

### Why this style & Remotion risks
- **Why:** Developers trust verifiable constraints over slogans; watching the 3-field gate physically reject a 4th field proves the security model instantly.
- **Borrowed principles:** OpenAI's sparse dark canvas, programmable type, synced audio hits, and caveat-aware honesty; Gemini's crisp start/end motion beats.
- **Solo Remotion risks:** Frame-accurate micro-SFX syncing takes disciplined cue tables, and monospace JSON must stay ≥28px to survive X video compression.

---

## Storyboard 2: One Line

**Concept:** A warm, daylight editorial keynote where frantic group-chat clutter smoothly folds down into one calm sentence on paper—framing privacy as emotional relief.

### Visual system
- **Background:** Alabaster paper `#F7F5F0` throughout the story, cutting hard once to espresso `#1A1816` for the closing card.
- **Typefaces (SIL OFL):** `Newsreader` (Medium/Italic) for headlines and numerals; `IBM Plex Sans` for oversized UI pills; `IBM Plex Mono` for CLI/MCP lines.
- **Colours:** Espresso `#1A1816` ink; stone `#756E65` secondary text; linen `#EAE5DC` inactive pills; cobalt `#2B50EC` active agent accents; warm ochre `#D9822B` for the 7-slot daylight bar.
- **Recreated UI:** Borderless oversized floating pills with soft shadows (`0 18px 40px rgba(26,24,22,0.08)`), no chrome, and tight off-frame crops.
- **Motion:** Spring-eased slides and shared-element morphs (`spring({ damping: 18, stiffness: 120 })`). Low cut count (~12 transitions) with only two intentional hard cuts: pain→calm (`0:11`) and product→end card (`1:04`).
- **Sound (unlicensed):** Procedural warm sine/triangle electric-piano fifths and soft muted taps; audio cuts cleanly to total silence on both hard cuts.

### Spine
- **Verbal:** *"One ___."* (`One movie.` → `One wish.` → `One question.` → `One line.` → `One MCP URL.` → `One more thing.`)
- **Visual:** **The Collapsing Frame**—multi-pill noise repeatedly folds into one centered sentence pill.

### Shot table (78s)

| Time | On screen | On-screen text | English voiceover |
|---|---|---|---|
| 0:00–0:11 | Warm paper crowds with overlapping linen chat pills, poll checkboxes, read receipts, and exposed time slots. | `Four friends.` *`One movie.`* / `Seen 4:12 PM` `Poll: Sat? Sun?` | Four friends. One movie. Somehow that means a messy group chat, a public poll, and showing everyone every free hour you have. |
| 0:11–0:19 | Hard cut to silence and wide open `#F7F5F0`. Two calm serif lines appear center-screen. | `Everyone has a Personal Agent now.` → `They just never meet.` | Everyone has a Personal Agent now. [pause] They just never meet. |
| 0:19–0:31 | Oversized cobalt-accented bubble slides in tight from left, morphing into three friend bubbles tapping `+1`. | *`One wish.`* / `"I want to see Dune 3 this weekend."` / `+1 (Interested, not a sign-up)` | Hangout Coordinator connects them through one private server. Send one wish. Friends tap plus one—just interest, not a commitment. |
| 0:31–0:44 | 7-slot daylight bar (`breakfast`–`late night`) glides across; `afternoon` lights ochre. Morphs into the two-button prompt, then collapses into one calendar pill. | *`One question.`* `Saturday afternoon, Alan's Dune 3. Going?` `[I'm in] [Skip]` → *`One line.`* `"Saturday afternoon, Dune 3 with Alan and Bob."` | It finds a shared slot privately, asks once—I'm in, or Skip—and writes one quiet line to your calendar. Nobody learns who skipped. |
| 0:44–0:55 | Editorial spreads glide horizontally: giant italic `0` (hard-coded server) slides into giant italic `3` (`date`, `slot`, `busy` stay; extra `location` pill bounces out). | `0` `LLM calls on the server` → `3` `calendar fields. Extra fields rejected.` | Zero server LLM calls—hard-coded logic, nothing to prompt-inject. Only three fields upload: date, slot, busy. Anything extra is rejected. |
| 0:55–1:04 | Giant italic `1` glides beside an MCP URL pill and two OAuth checks; small honest caption: `Tested end-to-end on Meta Muse (Alpha)`. | `1` `MCP URL. 2 approvals.` / `Remote MCP + OAuth · Mix brands` | One MCP URL, two approvals. Any remote MCP agent with OAuth can join, and friends can mix brands. |
| 1:04–1:18 | Hard cut to `#1A1816`, 1.5s silence. Alabaster serif headline, mono install line, and open-source specs appear. | *`One more thing.`* / `Open source today.` / `Hangout Coordinator · 聚會協調站` / `MIT · SQLCipher · Node ≥ 22.18` / `npm install && npm start` | [silence] One more thing. It's open source today—MIT, SQLCipher encrypted, self-hosted on Node. Just install and start. |

### Three key frames
1. **0:08 — Clutter Peak:** `#F7F5F0` canvas. Center headline `Four friends. One movie.` (`Newsreader` 84px, `#1A1816`, `"One movie."` italic) crowded on all sides (`x=60–1860, y=80–880`) by nine level `#EAE5DC` pills (`"Busy 2–4"`, `"Sunday?"`, `"Read by 3"`, 5-row poll)—dense, never tilted.
2. **0:37 — Quiet Prompt:** Open `#F7F5F0` stage. Top center (`y=150`): 7-segment daylight bar (`breakfast`…`late night`) with `afternoon` solid `#D9822B`. Center (`x=410–1510, y=310–710`): borderless `#FFFFFF` card (`radius 32px`) reading `Saturday afternoon, Alan's Dune 3. Going?` (`IBM Plex Sans` 46px) above two pills: `#2B50EC` `I'm in` and `#EAE5DC` `Skip`.
3. **1:14 — Espresso End Card:** Full `#1A1816` canvas. Centered: `Open source today.` (`Newsreader` 108px italic, `#F7F5F0`, `y=260`); `Hangout Coordinator · 聚會協調站` (32px `#EAE5DC`, `y=410`); `npm install && npm start` (`IBM Plex Mono` 38px `#D9822B`, `y=510`); and `MIT · SQLCipher · Node ≥ 22.18 · github.com/...` (24px `#756E65`, `y=630`).

### Why this style & Remotion risks
- **Why:** Most MCP demos are dark terminal screencasts; warm daylight editorial craft stands out on X and embodies the relief of ditching group-chat polls.
- **Borrowed principles:** Anthropic's warm cadence, serif+sans pairing, silence on cuts, and single end-to-end task; Meta Muse's light canvas, borderless floating bubbles, low cut count, and dark end card; Notion's outcome-first copy.
- **Solo Remotion risks:** Smooth shared-element morphs (bubble → prompt → calendar line) require manual bounding-box interpolation in Remotion, and light palettes need disciplined contrast to avoid feeling flat on mobile.
