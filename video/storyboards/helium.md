# Hangout Coordinator Launch Video — Storyboard Proposals (Helium)

Two contrasting keynote directions rendered purely in Remotion from code, with English TTS voiceover and Traditional Chinese subtitles.

---

## Storyboard 1: *Blackbox Ledger*

**Concept:** A high-contrast darkroom keynote that treats Hangout Coordinator as a deterministic, vendor-neutral bridge. Different vendors' agents connect through one structured protocol ledger—never agent-to-agent chat—with privacy proved crisply at an immutable boundary.

### Visual system
- **Background:** Obsidian `#0B0C0E`, faint 1px grid (`#1A1D21`), corner registration ticks. Zero glows, gradients, or particles.
- **Typefaces (open-licence):** `Space Grotesk` (headlines, numerals), `JetBrains Mono` (protocol rows, JSON, CLI), `Noto Sans TC` (Traditional Chinese subtitles, bottom-center).
- **Palette:** Background `#0B0C0E`, rules `#1A1D21`, ink `#F4F4F0`, muted `#6E747E`, redaction `#23272E`, rejected `#E5484D`, confirmed `#2DD4A0`, active/`+1` `#F5C542`.
- **Recreated UI:** Flat 1px wireframe panes with no OS chrome or shadows. Plain-text viewer labels (`Muse`, `Claude`, `ChatGPT`, `Gemini`) sit outside each pane—no logos, no brand colours; inside the product, friends never see which agent someone uses. A dashed line labelled `AGENT BOUNDARY` divides local calendar context from the server payload.
- **Motion language:** Snapped easing (`cubic-bezier(0.2, 0, 0, 1)`), zero bounce. Type indexes and reflows on grid columns. Structured key-value rows cross the bridge—never chat bubbles.
- **Sound (unlicensed):** Synthesized Web Audio: gated 55 Hz sub pulse dropping to silence before reveals, dry mechanical clicks on bracket snaps, low relay thud on rejection, fifth chime on lock.

### Spine
- **Visual:** Square brackets `[ ]` frame the active truth; structured rows (`what`, `slot`, `in/skip`) cross the central `[ HANGOUT COORDINATOR ]` ledger.
- **Verbal:** Declarative `"Different agents. One ___."` and `"Only ___."` cuts (one bridge, one wish, one slot, two fields, zero LLM calls).

### Shot table (76s)

|Time|On screen|On-screen text|English voiceover|
|---|---|---|---|
|0:00–0:09|Title snaps center, splits into stacked chat rows, a poll grid exposing free/busy cells, and `READ` pills.|`Four friends. One movie.`|Four friends. One movie. That means a group chat, a poll, waiting on read receipts, and exposing when you're free.|
|0:09–0:18|Hard cut to void. Beat, then four bracketed panes appear with plain-text viewer labels: `Muse`, `Claude`, `ChatGPT`, `Gemini`.|`Everyone has an agent now.` → `Just not the same one.`|Everyone has a Personal Agent now. Just not the same one. You pick yours; your friends pick theirs. Who makes the plan?|
|0:18–0:26|Center `[ HANGOUT COORDINATOR ]` ledger snaps between Alan (`Muse`) and Bob (`Claude`). Structured dinner invite crosses; both calendars mark `DINNER`.|`Ask Bob to dinner` / `Alan wants to ask you: dinner`|Hangout Coordinator. A bridge between different agents. Ask Bob to dinner, and Bob's agent checks with him. Match the slot, and both calendars update.|
|0:26–0:40|All four panes lock around the bridge. Wish leaves Alan (`Muse`); amber `+1` ticks fire from Bob (`Claude`) and Claire (`ChatGPT`). `SAT · AFTERNOON` locks mint; `I'm in` / `Skip` buttons appear.|`Dune 3 this weekend` / `+1` / `I'm in` `Skip`|Then grow to a circle. Share a wish for Dune 3 this weekend. Friends plus one if interested. When enough join, each agent asks once: I'm in, or skip. In a group, nobody learns who skipped.|
|0:40–0:48|Confirmation lands across panes. Dashed lines show structured rows only; clock tick shows hourly check (footnote: webhook nudge within a minute).|`Saturday afternoon, Dune 3 with Alan and Bob.` / `Hourly check`|Saturday afternoon, Dune 3 with Alan and Bob. Agents never chat directly; only structured invitations cross. They check hourly, calmly.|
|0:48–0:58|Giant `2`. Local calendar text turns into `████` across `AGENT BOUNDARY`, leaving `{ date, slot }`. Extra `"title"` hits `#E5484D` `REJECTED`. Brief flash of giant `0`.|`2` / `{ date, slot }` / `REJECTED` / `0 LLM calls`|Two fields leave your calendar: date and slot. Any extra field rejects the whole call. Zero LLM calls run on the server.|
|0:58–1:07|Rapid beat `1` → `2`. Spec strip shows OAuth setup, single-use 7-day invite links, encrypted database, and Node version.|`1 MCP URL` `2 approvals` / `SQLCipher · Node ≥ 22.18`|One MCP URL and two approvals connect any OAuth agent. Invite links work once, then expire in seven days. Encrypted with SQLCipher.|
|1:07–1:16|0.8s silence, then grid-locked end frame with release-verified test note.|`Open source today.` / `MIT · github.com/alan8983/hangout-coordinator` / `Alpha E2E: Meta Muse`|One more thing. Hangout Coordinator is open source today, under MIT. Clone it, run npm start, and bridge your friends.|

*(180 words across 76s ≈ 2.37 words/sec. Release gate: label panes only with vendors that pass a real cross-agent plan before publish; repeat two names if needed and update the end-card test note.)*

### Three key frames (1920×1080)
1. **`helium-a-1.html` (0:31 Bridge scene):** Four flanking wireframe panes labelled `Muse`, `Claude`, `ChatGPT`, `Gemini` around a central `#2DD4A0`-framed `[ HANGOUT COORDINATOR ]` structured ledger showing `Dune 3`, `2 × +1`, `sat · afternoon`, `llm_calls: 0`.
2. **`helium-a-2.html` (0:52 Big-number firewall):** Vertical dashed `AGENT BOUNDARY` at `x=960`. Left: giant `2` (`280px`) and redacted local entry (`Dentist · Clinic · Dr. Lee`). Right: `{ "date": "2026-12-26", "slot": "afternoon" }` accepted; extra `"title"` flagged `#E5484D` `REJECTED`.
3. **`helium-a-3.html` (1:13 End lockup):** Centered stack: `Open source today.`, `Hangout Coordinator · 聚會協調站`, `$ npm install && npm start`, `github.com/alan8983/hangout-coordinator`, and `Node ≥ 22.18 · SQLCipher · Alpha E2E: Meta Muse`.

### Why this style
- **Research borrowed:** OpenAI DevDay's dark void, bracket framing, reflowing type, and synced hits; Anthropic's silence cuts and unhyped copy.
- **Fit:** Developers on GitHub and X immediately read the structured bridge and two-field rejection as engineering rigor.
- **Remotion risks (solo):** Syncing typewriter ticks and procedural audio to frames takes discipline; drive both from one timing map and avoid animated SVG noise.

---

## Storyboard 2: *Quiet Daylight*

**Concept:** A warm editorial keynote on archival paper where mixing different people's agents feels calm and weightless—turning group-chat sprawl into one horizontal 7-slot day strip and the promise to *ask once*.

### Visual system
- **Background:** Warm paper `#F7F3EC`, soft horizontal ruled lines (`#E5DEC9`). Final cut optionally flips to espresso `#171412`.
- **Typefaces (open-licence):** `Fraunces` (optical serif headlines, numerals), `Inter` (floating cards, labels), `Noto Sans TC` (Traditional Chinese subtitles).
- **Palette:** Paper `#F7F3EC`, ink `#1E1A17`, gray `#7A7067`, rules `#E5DEC9`, terracotta `#C85A32`, sage `#4A6B5D`, sand `#D8CFC2`, espresso `#171412`.
- **Recreated UI:** Borderless floating cream pills (24–28px radius, zero phone chrome). Plain-text agent labels (`Muse`, `Claude`, `ChatGPT`, `Gemini`) appear as quiet viewer tags above each card—no logos or brand colours. Only the **7-slot day strip** remains visible below.
- **Motion language:** Weighted ease-out (`cubic-bezier(0.22, 1, 0.36, 1)`), ~12 deliberate transitions across 78s. Poll clutter contracts into the 7-slot strip with quiet 0.8s pauses before reveals.
- **Sound (unlicensed):** Offline-rendered felt-tone triangle chords, soft filtered-noise brush on morphs, ceramic tap on `+1` and buttons. Silence drops before the final cut.

### Spine
- **Visual:** The horizontal **7-slot day strip** (`breakfast · morning · lunch · afternoon · dinner · night · late night`) aligns different vendors' cards to one shared afternoon.
- **Verbal:** Anchor words **`one`** / **`once`**—different agents, one plan, one wish, one URL, ask once.

### Shot table (78s)

|Time|On screen|On-screen text|English voiceover|
|---|---|---|---|
|0:00–0:10|Paper canvas. Large serif line above floating chat pills and a weekend poll exposing free/busy dots.|`Making plans used to take a group chat.`|Getting four friends to one movie shouldn't take a group chat, a poll, read receipts, and showing everyone your free time.|
|0:10–0:19|Clutter glides off-frame. Calm whitespace, beat, then four floating pills tagged `Muse`, `Claude`, `ChatGPT`, `Gemini`.|`Everyone has an agent now.` / `Just not the same one.`|Everyone has a Personal Agent now. Just not the same one. You love yours. Your friend loves theirs. So who connects them?|
|0:19–0:29|Two pills (`Muse` and `Claude`) sit above a thin hairline. Dinner invitation lands in Bob's card.|`Ask Bob to dinner.` / `Alan wants to ask you: dinner`|Hangout Coordinator. Different agents, one plan. Start small: ask Bob to dinner. Your agent invites Bob only, and Bob's agent tells him.|
|0:29–0:43|All four cards align above the 7-slot strip. Wish floats in `Muse`; `Claude` and `ChatGPT` tap `+1`. `afternoon` warms terracotta; prompt shows `I'm in` / `Skip` (no decline button).|`I want to see Dune 3 this weekend.` / `+1` / `Going?`|Then invite a circle. Share a wish: Dune 3 this weekend. Friends who are interested simply plus one. When enough join, the server finds a free slot and asks each person once: I'm in, or skip.|
|0:43–0:52|Calm matching outcome across cards; `afternoon` glows sage.|`Saturday afternoon, Dune 3 with Alan and Bob.`|The answer stays gentle. Saturday afternoon, Dune 3 with Alan and Bob. In a group, nobody ever sees who skipped or stayed silent.|
|0:52–1:01|Hairline shows structured tags only—no speech bubbles crossing. Soft clock mark reads `Hourly check`.|`Plain code · No agent chat` / `Hourly check`|Nothing chats behind your back. Plain code matches structured invitations. Agents check in hourly—no rushed pings, no poll exposing your week.|
|1:01–1:10|Giant serif headline `One URL. Any agent.` above four understated numerals: `1` MCP URL, `2` approvals, `2` calendar fields, `0` LLM calls.|`One URL. Any agent.` / `1 · 2 · 2 · 0`|One MCP URL connects any OAuth agent with two approvals. Only date and slot leave your calendar. Zero LLM calls run on the server.|
|1:10–1:18|Hard cut to espresso `#171412`. Centered lockup, MIT, repo URL, `npm install && npm start`, Alpha test note.|`Hangout Coordinator · 聚會協調站` / `github.com/alan8983/hangout-coordinator`|Different agents. One wish. Ask once. Hangout Coordinator is open source today, under MIT. Run it yourself with npm start.|

*(190 words across 78s ≈ 2.44 words/sec. Release gate: label panes only with vendors that pass a real cross-agent plan before publish; repeat two names if needed and update the end-card test note.)*

### Three key frames (1920×1080)
1. **`helium-b-1.html` (0:31 Bridge scene):** Warm paper canvas. Four borderless floating cards labelled `Muse`, `Claude`, `ChatGPT`, `Gemini` above a hairline structured-invitation bar and the 7-slot day strip with `afternoon` warmed terracotta `#C85A32`.
2. **`helium-b-2.html` (1:04 Big-type / big-number frame):** `One URL. Any agent.` (`112px Fraunces`) above four editorial columns: `1` MCP URL, `2` approvals, `2` calendar fields (`date` and `slot`), `0` LLM calls, grounded by a slender 7-slot strip bar.
3. **`helium-b-3.html` (0:06 Opening pain):** `Making plans used to take a group chat.` (`78px Fraunces`) above four flanking chat pills (`Seen 3/4`, `Typing...`) and a central weekend poll card exposing everyone's free/busy dots.

### Why this style
- **Research borrowed:** Anthropic's cream palette, serif+sans pairing, single anchor word, and silence drops; Meta Muse's borderless floating pills, low cut count, and dark end card.
- **Fit:** Stands out against dark neon-heavy X feeds and makes cross-agent coordination feel calm and human.
- **Remotion risks (solo):** Optical serif strokes (`Fraunces`) can shimmer under slow zooms and H.264 compression; keep background texture static and test antialiasing at 1080p early.
