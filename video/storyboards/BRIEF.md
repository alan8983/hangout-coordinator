# Storyboard brief: Hangout Coordinator launch video

Four models each propose 1–2 storyboards from this same brief. The goal is to define the **style** of the video. Alan picks one direction (or a mix) afterwards.

## Update 2026-12-22: lead with cross-agent

Meta launched Muse Network on 2026-12-21: one person's Muse can coordinate plans with another person's Muse. "Agents can plan together" is no longer news, so the video's main message is now: **a bridge between different people's agents: you use one, your friend uses another, and they can still make a plan together.** Second message: it grows from one friend to a whole circle through wishes and +1s. Privacy is third: one or two lines, not the spine. The four storyboards were written before this change; most of them use privacy as the spine, so whichever is picked keeps its look but needs its spine moved to the bridge, and its "They don't know each other" scene is replaced by the 10–20 row below.

- Each recreated chat pane carries a plain-text agent name (Muse, Claude, ChatGPT, Gemini). No logos or brand colours. The labels are for the viewer: inside the product, friends never see which agent someone uses.
- What crosses the bridge is a structured invitation, never agent-to-agent chat. Do not show agents messaging each other.
- "Nobody learns who skipped" is only true for groups. Do not say it over a two-person scene.
- Do not claim speed or "instantly": agents check the server hourly.
- Do not mention Muse Network or Meta's product limits in the video.
- **Release gate:** do not publish until one real plan has been completed across Muse and at least one other vendor. Label panes only with vendors that have passed (two names can repeat across the panes), and update the end-card test note to match.

## The product (all facts below are true; do not add others)

Hangout Coordinator (聚會協調站) is an open-source (MIT) MCP server with built-in OAuth. Each person's own Personal Agent (Meta Muse, Claude, ChatGPT, Gemini, Grok) connects to it.

- You tell your agent a wish: "I want to see Dune 3 this weekend". It goes to friends you chose.
- Friends who are interested +1. A +1 means "I'm interested", not a sign-up.
- When enough people +1, the server privately finds a slot everyone is free and each agent asks its owner once: "Saturday afternoon, Alan's Dune 3. Going?" Two buttons: "I'm in" / "Skip". There is no decline button.
- The user ends up hearing only: "Saturday afternoon, Dune 3 with Alan and Bob." Each agent writes it to its owner's calendar.
- Nobody ever sees anyone else's availability. Nobody ever learns who skipped or didn't answer. There is no poll: a poll would expose everyone's free time.
- The server never calls an LLM. All logic is hard-coded, so there is nothing to prompt-inject.
- Agents never talk to each other; each talks only to the server.
- The calendar upload tool accepts exactly three fields (date, slot, busy status). One extra field and the whole call is rejected. Event titles, places and attendees never leave the user's agent.
- A day is split into 7 slots (breakfast, morning, lunch, afternoon, dinner, night, late night).
- Connecting takes one MCP URL and two approvals. Any agent that supports remote MCP with OAuth can connect, and friends can mix brands.
- Run it yourself: Node ≥ 22.18, `npm install && npm start`. The database is encrypted (SQLCipher).

Honesty limits: it has only been tested end to end on Meta Muse (Alpha). Do not present the other agents as verified, do not show other companies' logos, and do not invent statistics, user counts or testimonials.

## Decisions already made

- Audience: developers and AI power users. Placement: GitHub README and X. 16:9.
- Length: 60–90 seconds.
- Feel: a software keynote. A presenter's narration rhythm (set-up, pause, reveal) plus big-type slogans and big numbers.
- Language: English voiceover (TTS), Traditional Chinese subtitles.
- Opening: the pain of making plans with friends (group chat, polls, waiting on read receipts, exposing your free time to everyone).
- Everything is recreated in code and rendered with Remotion by one person. No live footage, no on-camera presenter, no 3D, no hand-drawn character animation, no licensed music.
- History: three earlier explainer versions for the invite page were rejected (two map animations, one interactive card deck). Do not propose a map, and do not propose a card deck.

## Baseline script (you may restructure it, keep the opening pain and the facts)

| Time | Picture | Voiceover |
|---|---|---|
| 0–10 | Big type "Four friends. One movie." then poll messages pile up | Getting four friends to a movie means a group chat, a poll, and waiting. And everyone has to show everyone when they're free. |
| 10–20 | "Everyone has an agent now." beat. "Just not the same one." Four panes appear, labelled with agent names (different ones, as far as the release gate allows) | Everyone has a Personal Agent now. Just not the same one. So who makes the plan? |
| 20–40 | Three of those panes, still labelled with different agents: wish in one, +1 in the others, then every pane shows the same plan: "Saturday afternoon, Dune 3" | Hangout Coordinator. Different agents, one plan. Say what you want to do, friends +1, and it privately finds a time everyone is free. No poll. Nobody sees anyone's calendar. |
| 40–62 | Big numbers 1, 2, 3, 0 | One MCP URL, whichever agent you use. Two buttons: I'm in, or skip. Three fields uploaded from your calendar. Zero LLM calls on the server. |
| 62–75 | Beat. "Open source today." MIT, repo URL, `npm install && npm start` | One more thing. It's open source, today. |

## Research digest: how the big companies do it

Researchers could not watch video; most of this comes from agency case studies, press and, for Meta, extracted frames. Treat it as direction, not gospel.

- **OpenAI** (DevDay 2025 system and brand film, Studio Dumbar/DEPT; verified from case studies): dark near-empty background with type as the hero; one typeface; text treated "like a programmable interface" with square brackets as the framing device; type assembles, indexes and reflows instead of fading; ASCII moments; RGB primaries on dark; restrained smooth motion; sound hits synced to motion; one accent mark. Copy is measured and caveat-aware, not hype.
- **Anthropic** ("Keep thinking" brand film, "Introducing Claude Code"; verified from press and transcripts): human, not hype; warm analogue palette, cream with a clay accent, serif plus sans; one repeated word as the spine ("problem" → "Keep thinking"); a demo is one real task shown start to finish, not a feature list; short plain sentences; silence or a hard cut as punctuation (music cuts out on the turn); ends on one line plus a mark, no feature recap.
- **Google Gemini** (Gemini 3 film, Hook's launch films for Gemini iOS / Whisk; verified from captions and case studies): first-person "we / today" sentences, one idea each; big kinetic type per use case; UI shown oversized and simplified; gradient accent with a sharp leading edge and soft tail; every motion has a defined start and end; SFX on each feature beat; closes by tying into the ecosystem.
- **Meta Muse** ("Introducing Muse" sizzle, 82.6s; verified from frames): near-white background with a pale blue gradient; one idea per full-screen card; a slogan formula repeated after every demo ("AI that ___ for you"); small icons replace letters inside the headline; recreated, simplified UI as floating chat bubbles and cards with no chrome, tight zooms that crop off-frame; elements slide and morph, only 13 cuts in 82s; demos show consent (Allow / Deny card); hard cut to a black end card. Probably no voiceover.
- **Notion** (Notion 3.0 Agents film, Buck's brand work; mostly verified from brand case studies, the launch film only from viewer comments): black and white plus primary yellow, red, blue; line illustration; metaphor before interface; outcome-first copy ("Go from X to Y"); a distinctive theme and sound motif instead of a generic product intro (the 3.0 film reportedly had a western theme).

Borrow principles, not brands. Do not copy any company's typeface, logo, mascot, colours-as-identity or slogan.

## What to deliver

Write one file, `video/storyboards/<your-model-name>.md`, containing 1–2 storyboards. If you write two, make them clearly different in style, not variations. For each:

1. **Name** and a one-sentence concept.
2. **Visual system**: background, typeface (open-licence fonts only), colours as hex, how the recreated UI looks, motion language (how things enter, leave and transition), sound (SFX and music approach that needs no licence).
3. **Spine**: the repeated word, phrase or device that holds the video together.
4. **Shot table**: time range, what is on screen, on-screen text, English voiceover line. Total 60–90 seconds. Voiceover at a calm pace is roughly 2.5 words per second; check your lines fit.
5. **Three key frames** described precisely enough that someone could draw them (layout, sizes, what is where).
6. **Why this style**, which research principles it borrows, and what is hard or risky to build solo in Remotion.

Write in English. Keep the whole file under 900 words per storyboard.
