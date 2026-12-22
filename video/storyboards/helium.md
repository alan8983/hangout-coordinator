# Hangout Coordinator Launch Video — Storyboard Proposals (Helium)

Two contrasting keynote directions rendered purely in Remotion from code, with English TTS voiceover and Traditional Chinese subtitles.

---

## Storyboard 1: *Blackbox Ledger*

**Concept:** A high-contrast darkroom protocol keynote that proves privacy visually by redacting every private detail at an immutable agent boundary—framing the server like a deterministic Swiss vault.

### Visual system
- **Background:** Obsidian `#0B0C0E` with a faint 1px grid (`#1A1D21`) and corner registration ticks. No glows, gradients, or particles.
- **Typefaces (open-licence):** `Space Grotesk` (headlines, giant numerals), `JetBrains Mono` (protocol payloads, CLI), `Noto Sans TC` (Traditional Chinese subtitles, bottom-center).
- **Palette:** Background `#0B0C0E`, rules `#1A1D21`, ink `#F4F4F0`, muted `#6E747E`, redaction `#23272E`, rejected/noise `#E5484D`, confirmed `#2DD4A0`, active/`+1` `#F5C542`.
- **Recreated UI:** Flat 1px wireframe rows and terminal panes—no OS chrome or shadows. A vertical dashed line labelled `AGENT BOUNDARY` divides local context (left) from server protocol (right).
- **Motion language:** Snapped mechanical easing (`cubic-bezier(0.2, 0, 0, 1)`), zero bounce. Text indexes and reflows on grid columns; private strings collapse into `#23272E` bars across the boundary. Hard cuts punctuate beats.
- **Sound (unlicensed):** Synthesized Web Audio: gated 55 Hz sub-bass pulse dropping to silence before reveals; dry mechanical clicks synced to bracket snaps and JSON tokens; low relay thud on rejection; warm fifth chime on lock.

### Spine
- **Visual:** Square brackets `[ ]` frame the single active truth; solid blocks (`████`) mark redacted data.
- **Verbal:** Declarative `"Only ___."` cuts (wish, once, three fields, one URL).

### Shot table (78s)

|Time|On screen|On-screen text|English voiceover|
|---|---|---|---|
|0:00–0:09|Stark title snaps center, then breaks into stacked chat rows, a poll grid exposing free/busy bars, and blinking `READ` pills.|`Four friends. One movie.`|Four friends. One movie. Now you're running a poll, chasing replies, and showing everyone your free time.|
|0:09–0:18|Hard cut to void. Two bracketed boxes sit far apart with dead space between them.|`[ALAN'S AGENT]` `[BOB'S AGENT]`|Everyone has a Personal Agent now. But they can't talk to each other.|
|0:18–0:28|Center column snaps in. Wish travels right; amber `+1` ticks fire from Bob and Claire.|`HANGOUT COORDINATOR` / `Dune 3` / `+1`|Meet Hangout Coordinator. Send a wish to friends you choose. Interested friends just plus one. No commitment yet.|
|0:28–0:39|7-slot grid flashes; `SAT · AFTERNOON` locks mint. Two prompts show two buttons; Claire's row stays blank—no mark or label.|`I'm in` / `Skip` / `with Alan and Bob.`|When enough join, it finds a free slot and asks each person once. I'm in, or skip. Nobody learns who skipped.|
|0:39–0:49|Giant `0`. Three agent lines enter a sealed box with zero outward arrows.|`0 LLM calls` / `Hard-coded logic`|Zero LLM calls on the server. All logic is hard-coded, so there is nothing to prompt-inject.|
|0:49–1:00|Giant `3`. Local calendar details turn into `████` crossing `AGENT BOUNDARY`, leaving 3 keys. A 4th key `title` flashes `#E5484D`.|`3` / `{date, slot, busy}` / `REJECTED`|Only three fields leave your calendar: date, slot, busy. Add a fourth, and the call is rejected. Titles never leave.|
|1:00–1:10|Rapid beat `1` → `2`. Terminal strip prints specs and honesty note.|`1 MCP URL` `2 approvals` / `SQLCipher · Node ≥ 22.18` / `Alpha E2E: Meta Muse`|One MCP URL and two approvals. Any OAuth MCP agent works, and friends can mix brands.|
|1:10–1:18|1.2s silence, then grid-locked end frame.|`Open source today.` / `MIT · 聚會協調站` / `npm install && npm start`|One more thing. It's open source, MIT, today. Run it yourself.|

*(134 words across 78s ≈ 1.7 words/sec.)*

### Three key frames (1920×1080)
1. **0:06 Poll overload:** `#0B0C0E` canvas. `Four friends. One movie.` (84px `Space Grotesk`, 25% opacity) sits behind five stacked 880px 1px `#2E333B` chat strips (offset ±60px), a 4×5 poll table exposing green/red cells, and three `#E5484D` `READ` pills. Bottom: 38px `Noto Sans TC` subtitle.
2. **0:55 Three-field firewall:** Dashed vertical line at `x=960` labelled `AGENT BOUNDARY` (14px `JetBrains Mono`, `#6E747E`). Left: giant `3` (260px `Space Grotesk`, `x=120, y=120`) and a sample entry (`Dentist · Clinic · Dr. Lee`) crossing into solid `#23272E` redaction bars. Right: `{ "date":"Sat", "slot":"afternoon", "busy":true }` in `#2DD4A0` brackets. Rogue `"title"` hits the wall inside a `#E5484D` `REJECTED` box.
3. **1:15 End lockup:** Centered stack on `#0B0C0E`: `Open source today.` (96px `#F4F4F0`), `Hangout Coordinator · 聚會協調站` (32px `#2DD4A0`), 1px terminal pill `npm install && npm start` (28px `JetBrains Mono`), and `MIT · [repo URL]` (18px `#6E747E`).

### Why this style
- **Research borrowed:** OpenAI DevDay's dark void, bracket framing, reflowing type, and synced sound hits; Anthropic's silence cuts and unhyped copy.
- **Fit:** Developers on GitHub/X immediately read redaction bars and the 4th-field rejection as engineering rigor.
- **Remotion risks (solo):** Syncing typewriter ticks and procedural WAV clicks to frames is fiddly—drive both from one timing map and skip animated SVG noise.

---

## Storyboard 2: *Quiet Daylight*

**Concept:** A warm editorial keynote on archival paper where making plans feels calm and weightless—collapsing group-chat sprawl into a horizontal 7-slot day strip and the promise to *ask once*.

### Visual system
- **Background:** Warm paper `#F7F3EC`, faint ruled lines (`#E5DEC9`), static 2% grain. Final hard cut flips to espresso `#171412`.
- **Typefaces (open-licence):** `Fraunces` (optical serif headlines, numerals), `Inter` (simplified chat pills, labels), `Noto Sans TC` (Traditional Chinese subtitles).
- **Palette:** Paper `#F7F3EC`, ink `#1E1A17`, gray `#7A7067`, rules `#E5DEC9`, terracotta `#C85A32`, sage `#4A6B5D`, sand `#D8CFC2`, end card `#171412`.
- **Recreated UI:** Borderless floating pills (28px radius, zero phone chrome) zooming tight and cropping off-frame. Private calendar text rests under frosted-paper shutters; only the **7-slot day strip** remains visible.
- **Motion language:** Weighted ease-out (`cubic-bezier(0.22, 1, 0.36, 1)`), ~12 deliberate transitions across 80s. Elements glide and morph width (poll clutter contracts into the 7-slot strip) with 0.8–1.2s pauses before reveals.
- **Sound (unlicensed):** Offline-rendered felt-tone triangle chords (one per act), soft filtered-noise brush on morphs, delicate ceramic tap on `+1` and buttons. Complete silence drops before the privacy reveal and final cut.

### Spine
- **Visual:** The horizontal **7-slot day strip** (`breakfast · morning · lunch · afternoon · dinner · night · late night`).
- **Verbal:** Repeated word **`once`**—asks once, one wish, one slot, ask once.

### Shot table (80s)

|Time|On screen|On-screen text|English voiceover|
|---|---|---|---|
|0:00–0:11|Paper canvas. Large serif line above overlapping chat pills and a poll exposing open hours and `Seen 3/4`.|`Making plans used to take a group chat.`|Getting four friends to one movie shouldn't take a group chat, a poll, and showing everyone your calendar.|
|0:11–0:19|Clutter glides off-frame. Calm whitespace with two separated dots.|`Everyone has an agent. None of them meet.`|Everyone has a Personal Agent now. Yet they never talk to each other.|
|0:19–0:30|Hairline stretches into the 7-slot strip. Oversized wish pill floats above; two `+1` pills settle right.|`I want to see Dune 3 this weekend.` `+1`|Hangout Coordinator keeps it quiet. Tell your agent a wish. Friends who are interested simply plus one.|
|0:30–0:43|Zoom on strip: `afternoon` warms terracotta; private lines hide under shutters. Prompt floats with two buttons. **1.2s silence**, then matching confirmation.|`Going?` (`I'm in`/`Skip`) → `with Alan and Bob.`|When enough join, it asks each of you once. I'm in, or skip. Nobody sees who skipped, or who stayed silent.|
|0:43–0:54|Giant serif `3`. Three pills inline; faint `"event title"` dissolves before touching the bar.|`3` / `date · slot · busy` / `Extra field → rejected.`|Your calendar shares only three fields: date, slot, and busy. Titles, places, and attendees never leave your agent.|
|0:54–1:04|Serif `0` beside an empty ring (no outbound wires). Morphs to setup line and Alpha note.|`0 LLM` → `1 MCP URL · 2 approvals` / `SQLCipher · Meta Muse (Alpha)`|Zero LLM calls on the server. Just hard-coded rules, an encrypted database, and one URL to connect.|
|1:04–1:12|Solo 7-slot strip; `afternoon` glows sage `#4A6B5D`. Calm breathing space.|`Ask once. Keep the weekend.`|One wish. One slot. Ask once.|
|1:12–1:20|Hard cut to `#171412`. Centered lockup, zero feature recap.|`Hangout Coordinator · 聚會協調站` / `MIT · Node ≥ 22.18` / `npm install && npm start`|It's open source today, under MIT. Run it yourself.|

*(119 words across 80s ≈ 1.5 words/sec.)*

### Three key frames (1920×1080)
1. **0:26 Quiet horizon:** `#F7F3EC`. At `y=700`, 7-slot strip spans `x=220..1700` (height 68px, `#E5DEC9` dividers, 18px `Inter` slot labels below). Above (`x=300, y=260`), a `#FFFDF9` pill (32px radius) reads `"I want to see Dune 3 this weekend."` (54px `Inter` Medium) with two 88px `#C85A32` `+1` badges floating right.
2. **0:35 Ask once:** Tight crop. Strip runs edge-to-edge (`y=740`): `afternoon` `#C85A32`, other six `#E9E2D6` under frosted shutters. Upper-center 1120px cream pill holds `"Saturday afternoon, Alan's Dune 3. Going?"` (56px `Fraunces`), above `I'm in` (`#4A6B5D`, white text) and `Skip` (`#E5DEC9`, `#1E1A17`). No decline button.
3. **1:16 Black end card:** Solid `#171412`. Optical center: `Hangout Coordinator` (78px `Fraunces` Light, `#F7F3EC`), `聚會協調站` (30px `Noto Sans TC`, `#C85A32`), 56px gap, then `MIT Open Source · Node ≥ 22.18 · npm install && npm start · [repo URL]` (22px `Inter`, `#A69E95`).

### Why this style
- **Research borrowed:** Anthropic's cream palette, serif+sans pairing, single anchor word, and silence drop; Meta Muse's borderless floating pills, tight zooms, low cut count, and black end card.
- **Fit:** Stands out in dark neon-heavy X feeds and proves privacy software can feel calm and human.
- **Remotion risks (solo):** Optical serif strokes (`Fraunces`) and grain can shimmer under slow zooms and H.264 compression; keep grain static and test antialiasing at 1080p early.
