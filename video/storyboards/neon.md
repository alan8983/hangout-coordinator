# Hangout Coordinator — Launch Video Storyboards

Two 16:9 (1920×1080) keynote directions for solo Remotion production. Both lead with the cross-agent bridge, keep the bottom 12% (`y = 950–1080px`) clear for Traditional Chinese subtitles (`Noto Sans TC`, SIL OFL), use plain-text agent names with no logos or brand colours, and honor the release gate (label panes only with vendors that have completed a real cross-agent plan before publishing, and update the end-card test note to match).

---

## Storyboard 1: Airlock

**Concept:** A dark systems keynote where a luminous horizontal bridge connects different vendors' Personal Agents through one deterministic server—passing structured invitations across the rail while rejecting extra calendar fields at the gate.

### Visual system
- **Background:** Obsidian `#0B0D10`, with a `#181C22` 48px grid on protocol shots.
- **Typefaces (SIL OFL):** `Space Grotesk` (Bold/Medium) for headlines and numerals; `JetBrains Mono` for agent tags, payloads, slots, and CLI commands.
- **Colours:** Bone `#F2F4F7` text; slate `#7D8590` labels; `#14181F` surfaces (`1px solid #262C36`); emerald `#22D3A6` bridge and matched states; vermilion `#F04438` exposed calendars and rejected fields. Agent names (`Muse`, `Claude`, `ChatGPT`, `Gemini`) use plain `#7D8590` mono text for viewer clarity—hidden inside the product.
- **Recreated UI:** Chrome-free 1px-bordered panes: chat rows, 7-slot strip (`breakfast`–`late night`), and monospace JSON.
- **Motion:** Snapped easing (`cubic-bezier(0.16, 1, 0.3, 1)`), clip-path reveals; rejected fields flash `#F04438` (180ms) and recoil 24px.
- **Sound (unlicensed):** Procedural synthesis: 55Hz swells, 4ms clicks on `+1`/`I'm in`, 110Hz rejection thud, 1.2s silence before the end card.

### Spine
- **Verbal:** *"Different agents. One bridge."* (`Not the same one` → `One friend` → `A whole circle` → `One MCP URL`)
- **Visual:** The **Airlock Bridge**—a 2px `#22D3A6` horizontal rail linking different agents to one server without agent-to-agent chat, passing only structured invitations and two-field marks.

### Shot table (76s)

| Time | On screen | On-screen text | English voiceover |
|---|---|---|---|
| 0:00–0:10 | Headline splits into a group chat and 4-person poll lighting `#F04438`; `Read by 3` stacks. | `Four friends. One movie.` / `Poll: free time exposed` | Four friends. One movie. Getting there means a group chat, a poll, waiting on read receipts, and showing everyone when you're free. |
| 0:10–0:19 | Four separated `#14181F` panes snap onto the grid with plain mono tags (`Muse`, `Claude`, `ChatGPT`, `Gemini`—per release gate). | `Everyone has a Personal Agent now.` → `Just not the same one.` | Everyone has a Personal Agent now. [pause] Just not the same one. So who makes the plan? |
| 0:19–0:28 | `#22D3A6` Airlock Bridge links `Muse` and `Claude` via `Hangout Coordinator`—never pane-to-pane. Structured invite crosses and lands on both calendars. | `Hangout Coordinator` / `"Ask Bob to dinner"` → `"Alan wants to ask you: dinner"` | Hangout Coordinator. A bridge between different agents. Start with two people: ask Bob to dinner. Your agent sends a structured invitation—no agent-to-agent chat. |
| 0:28–0:42 | Bridge widens to three panes (`Muse`, `Claude`, `ChatGPT`): wish in one, `+1` in the others. Scheduled sync locks `Sat · afternoon` on the 7-slot strip; prompt asks once, then writes one plan. | `"I want to see Dune 3 this weekend"` · `+1` / `Saturday afternoon, Alan's Dune 3. Going?` `[I'm in] [Skip]` → `Saturday afternoon, Dune 3 with Alan and Bob.` | Then grow to a circle. Tell your agent a wish; chosen friends tap plus one—just interest, not a sign-up. It privately finds a free slot and asks once: I'm in, or skip. Nobody in the group learns who skipped. |
| 0:42–0:51 | Left: giant `1`. Right: MCP URL bar + two OAuth checks linking `Muse · Claude · ChatGPT · Gemini · Grok`. | `1` / `One MCP URL. Two approvals.` / `Remote MCP + OAuth · Mix brands` | One MCP URL, two approvals, whichever agent you use. Any remote MCP agent with OAuth can join—friends can mix brands. |
| 0:51–1:04 | Giant `2` slides to `0`. Right: `{ "date": "2026-12-26", "slot": "afternoon" }` crosses the Airlock Line; extra `"title": "Dentist"` recoils `#F04438` `REJECTED`. `0` shows hard-coded matching. | `2` `fields: date, slot` / `Extra field → REJECTED` → `0` `LLM calls on the server` | Only two fields per busy mark leave your calendar: date and slot. Any extra field is rejected. Zero LLM calls on the server—all matching is hard-coded. |
| 1:04–1:16 | Hard cut to `#0B0D10`, 1.2s silence. Headline, command bar, repo URL, badges, and test note snap in. | `One more thing.` / `Open source today.` / `$ npm install && npm start` / `MIT · SQLCipher · Node ≥ 22.18 · github.com/alan8983/hangout-coordinator` | [silence] One more thing. It's open source today—MIT licensed, encrypted with SQLCipher. Run it yourself with one command. |

### Three key frames
1. **0:34 — Cross-Agent Bridge (`neon-a-1.html`):** `#0B0D10` grid canvas. Top: `Different agents. One plan.` Upper band: three `#14181F` panes (`Muse`, `Claude`, `ChatGPT`) showing the Dune 3 wish and `+1 · Interested`, feeding vertically into the `#22D3A6` Airlock Bridge (`Hangout Coordinator`). Lower band: 7-slot strip (`afternoon` lit) beside `Saturday afternoon, Alan's Dune 3. Going?` (`[I'm in]` `[Skip]`).
2. **0:55 — Two-Field Airlock (`neon-a-2.html`):** Left: giant `2` (340px) over `Fields per busy mark` (`date · slot`) and `0 LLM calls`. Right: `#22D3A6` Airlock Line passing `{ "date": "2026-12-26", "slot": "afternoon" }` while blocking `"title": "Dentist"` in `#F04438` `REJECTED`.
3. **1:13 — Terminal End Card (`neon-a-3.html`):** Centered on `#0B0D10`: `Open source today.` (96px), `Hangout Coordinator · 聚會協調站`, `$ npm install && npm start` bar, badges (`MIT`, `SQLCipher`, `Node ≥ 22.18`, `github.com/alan8983/hangout-coordinator`), and `Tested end-to-end on Meta Muse (Alpha); other MCP agents supported by design.`

### Why this style & Remotion risks
- **Why:** Developers trust visible architecture; seeing separate agents feed one deterministic rail—and watching the two-field gate reject extra data—proves interoperability and privacy together.
- **Borrowed principles:** OpenAI's sparse dark canvas, programmable type, synced hits, and caveat-aware honesty; Gemini's crisp start/end beats.
- **Solo Remotion risks:** Frame-accurate micro-SFX needs disciplined cue tables; monospace JSON must stay ≥26px for X compression.

---

## Storyboard 2: One Line

**Concept:** A warm daylight editorial keynote where different people's Personal Agents—running different models—quietly fold group-chat clutter down into one calm plan on paper.

### Visual system
- **Background:** Alabaster `#F7F5F0`, cutting hard once to espresso `#1A1816` for the closing card.
- **Typefaces (SIL OFL):** `Newsreader` (Medium/Italic) for headlines and numerals; `IBM Plex Sans` for UI cards and pills; `IBM Plex Mono` for agent tags and CLI/MCP lines.
- **Colours:** Espresso `#1A1816` ink; stone `#756E65` labels and neutral agent tags; linen `#EAE5DC` pills; cobalt `#2B50EC` active buttons; ochre `#D9822B` for the 7-slot bar. No logos or brand colours.
- **Recreated UI:** Borderless floating cards and pills (`0 18px 40px rgba(26,24,22,0.08)`), no chrome.
- **Motion:** Spring slides and morphs (`damping: 18, stiffness: 120`), ~12 transitions, two hard cuts: pain→agents (`0:10`) and product→end card (`1:05`).
- **Sound (unlicensed):** Warm sine/triangle electric-piano fifths and muted taps; silence on both hard cuts.

### Spine
- **Verbal:** *"One ___."* (`One movie` → `Not the same one` → `One dinner` → `One wish` → `One plan` → `One MCP URL` → `One more thing`)
- **Visual:** **The Collapsing Frame**—panes from different vendors' agents fold into one centered plan card on paper.

### Shot table (78s)

| Time | On screen | On-screen text | English voiceover |
|---|---|---|---|
| 0:00–0:10 | Warm paper crowds with nine level linen pills, a 4-person availability poll, and `Read by 3` timestamps around the serif headline. | `Four friends.` *`One movie.`* / `Seen 4:12 PM` `Poll: Sat? Sun?` | Four friends. One movie. Somehow that means a messy group chat, a public poll, and showing everyone when you're free. |
| 0:10–0:19 | Hard cut to silence and open `#F7F5F0`. Four floating white panes glide into a row with plain mono labels (`Muse`, `Claude`, `ChatGPT`, `Gemini`—per release gate). | `Everyone has a Personal Agent now.` → *`Just not the same one.`* | Everyone has a Personal Agent now. [pause] Just not the same one. So who makes the plan? |
| 0:19–0:28 | Two panes (`Muse`, `Claude`) stay; a structured invitation glides through a centered `Hangout Coordinator` pill—never pane-to-pane—and lands on both calendars. | *`One dinner.`* / `"Ask Bob to dinner"` → `"Alan wants to ask you: dinner"` | Hangout Coordinator bridges them. Start with one friend: ask Bob to dinner. A structured invitation crosses the server and lands on both calendars. |
| 0:28–0:44 | Three panes (`Muse`, `Claude`, `Gemini`): wish in one, `+1` in the others. The 7-slot bar lights `afternoon` ochre; panes fold into one prompt card, then one calendar sentence. | *`One wish.`* `"I want to see Dune 3 this weekend"` · `+1` → `Saturday afternoon, Alan's Dune 3. Going?` `[I'm in] [Skip]` → *`One plan.`* `"Saturday afternoon, Dune 3 with Alan and Bob."` | Then a whole circle. Send one wish. Friends tap plus one—just interest, not a sign-up. It privately finds a free slot, asks once—I'm in, or skip—and writes one line to each calendar. Nobody in the group learns who skipped. |
| 0:44–0:54 | Editorial spread: giant italic `1` beside one MCP URL pill, two OAuth checks, and plain-text `Muse · Claude · ChatGPT · Gemini · Grok`. | *`1`* `MCP URL. Two approvals.` / `Remote MCP + OAuth · Mix brands` | One MCP URL and two approvals. Any remote MCP agent with OAuth can connect, and friends can mix brands. |
| 0:54–1:05 | Spread glides horizontally: italic `2` (`date`, `slot` stay; extra `title` pill bounces out) beside italic `0` (`LLM calls on the server`). | *`2`* `fields: date, slot` · *`0`* `LLM calls on the server` | Only two fields per busy mark upload from your calendar: date and slot. Any extra field is rejected. Zero LLM calls run on the server. |
| 1:05–1:18 | Hard cut to `#1A1816`, 1.5s silence. Alabaster serif headline, mono install line, repo URL, specs, and test note appear. | *`One more thing.`* / `Open source today.` / `npm install && npm start` / `MIT · SQLCipher · Node ≥ 22.18 · github.com/alan8983/hangout-coordinator` | [silence] One more thing. It's open source today—MIT licensed, encrypted with SQLCipher, self-hosted on Node. Just install and start. |

### Three key frames
1. **0:07 — Clutter Peak (`neon-b-1.html`):** `#F7F5F0` canvas. Center headline `Four friends.` *`One movie.`* (`Newsreader` 88px) surrounded on all sides by nine level `#EAE5DC` pills (`"Who's free Sat?"`, `"Busy 2–4"`, `"Read by 3"`, 4-person poll)—dense, never tilted, clear of the headline and subtitle band.
2. **0:36 — Different Agents, One Plan (`neon-b-2.html`):** `#F7F5F0` stage. Top: `Different agents.` *`One plan.`* Upper row: three white panes (`Muse`: `"I want to see Dune 3 this weekend"`, `Claude`: `+1 · Interested`, `Gemini`: `+1 · Interested`). Vertical stems converge into `Hangout Coordinator` and the 7-slot bar (`afternoon` ochre), collapsing into `Saturday afternoon, Alan's Dune 3. Going?` (`#2B50EC` `I'm in`, `#EAE5DC` `Skip`).
3. **0:49 — One MCP URL (`neon-b-3.html`):** `#F7F5F0` spread. Left: giant italic `1` (`Newsreader` 420px) over `One MCP URL.` Right: `Whichever agent you use.`, MCP URL pill, two OAuth approval chips, plain-text `Muse · Claude · ChatGPT · Gemini · Grok`, and `Tested end-to-end on Meta Muse (Alpha); other MCP agents supported by design.`

### Why this style & Remotion risks
- **Why:** Most MCP demos are dark terminal screencasts; warm daylight editorial craft stands out on X and frames cross-agent coordination as everyday calm.
- **Borrowed principles:** Anthropic's warm cadence, serif+sans pairing, silence on cuts, and end-to-end task; Meta Muse's light canvas, borderless cards, low cut count, and dark end card; Notion's outcome-first copy.
- **Solo Remotion risks:** Morphing three agent panes into one card requires careful bounding-box interpolation in Remotion; light palettes need strong contrast on mobile.
