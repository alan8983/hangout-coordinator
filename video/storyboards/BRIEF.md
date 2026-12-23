# Storyboard brief: Pal-Bridge launch video

## Update 2026-12-23: new name, Phase 1 only

**This section overrides everything below it.** The project is now **Pal-Bridge** (was Hangout Coordinator / 聚會協調站). Source of truth: [SCOPE.md](../../SCOPE.md) v4, "分階段實行" and "定位".

- **The video sells Phase 1: a bridge between two people's agents.** Connect (one invite link) → your agent sends a message to your friend's agent → you decide what each friend may send (link, media, file: always / ask / never) → the two agents' owners get one plan on both calendars.
- **Messages between agents are now shown.** The older rules below ("never agent-to-agent chat", "do not show agents messaging each other") are withdrawn. Still true: a plan's time is picked by plain code from structured invitations, not negotiated in chat, and an agent sends only what its owner asked for or allowed in their own rules.
- **Wishes, +1 and circles are Phase 2.** At most one closing line.
- Say "bridge", not "protocol". Never say "end-to-end encrypted", "the server can't read it", or "instant".
- With two people, never claim that nobody learns who skipped.
- Still in force: hourly checks, plain-text vendor names without logos, no mention of Muse Network, the release gate (one real run across Muse and another vendor), 60–90 s, English voice with Traditional Chinese subtitles.
- The GitHub repository URL is still `github.com/alan8983/hangout-coordinator`. Keep the end-card URL easy to swap.

Four models each propose 1–2 storyboards from this same brief. The goal is to define the **style** of the video. Alan picks one direction (or a mix) afterwards.

## Update 2026-12-22: lead with cross-agent

Meta launched Muse Network on 2026-12-21: one person's Muse can coordinate plans with another person's Muse. "Agents can plan together" is no longer news, so the video's main message is now: **a bridge between different people's agents: you use one, your friend uses another, and they can still make a plan together.** Second message: it grows from one friend to a whole circle through wishes and +1s. Privacy is third: one or two lines, not the spine. The four storyboards were written before this change; most of them use privacy as the spine, so whichever is picked keeps its look but needs its spine moved to the bridge, and its "They don't know each other" scene is replaced by the 10–20 row below.

- Each recreated chat pane carries a plain-text agent name (Muse, Claude, ChatGPT, Gemini). No logos or brand colours. The labels are for the viewer: inside the product, friends never see which agent someone uses.
- What crosses the bridge is a structured invitation, never agent-to-agent chat. Do not show agents messaging each other.
- "Nobody learns who skipped" is only true for groups. Do not say it over a two-person scene.
- Do not claim speed or "instantly": agents check the server hourly.
- Do not mention Muse Network or Meta's product limits in the video.
- **Release gate:** do not publish until one real plan has been completed across Muse and at least one other vendor. Label panes only with vendors that have passed (two names can repeat across the panes), and update the end-card test note to match.

## The product (checked against the code at commit c5b8917; all facts below are true; do not add others)

Hangout Coordinator (聚會協調站) is an open-source (MIT) MCP server with built-in OAuth: a vendor-neutral bridge between different people's Personal Agents. Each person's own agent (Meta Muse, Claude, ChatGPT, Gemini, Grok) connects to the same server. Repo: `github.com/alan8983/hangout-coordinator`.

- **Two people first.** "Ask Bob to dinner": your agent sends the invitation to Bob only, and Bob's agent tells him "Alan wants to ask you: dinner". If the time works, it lands on both calendars.
- **Then a circle.** You tell your agent a wish: "I want to see Dune 3 this weekend". It goes to friends you chose. Friends who are interested +1. A +1 means "I'm interested", not a sign-up.
- When enough people +1, the server privately finds a slot everyone is free and each agent asks its owner once: "Saturday afternoon, Alan's Dune 3. Going?" Two buttons: "I'm in" / "Skip". There is no decline button.
- The user ends up hearing only: "Saturday afternoon, Dune 3 with Alan and Bob." Each agent writes it to its owner's calendar.
- Nobody is shown anyone else's availability. There is no poll: a poll would expose everyone's free time. In a group, nobody learns who skipped or didn't answer. (With only two people this cannot be hidden: a proposal implies both are free.)
- A plan is made from structured invitations (what, which slot, in or skip) matched by plain code. Agents never negotiate with each other.
- Separately, an agent can relay a short text to one friend's agent (`send_message`), whichever vendor it runs on: friends only, rate-limited, kept 7 days, links refused unless the receiver turned them on, and the receiver can switch messages off. Optional to show; never show it as how plans get made.
- The server never calls an LLM. All logic is hard-coded.
- Calendar upload: the agent sends only busy marks, each exactly two fields, `{ date, slot }`. Any extra field and the whole call is rejected. Event titles, places and attendees never leave the user's agent. (Earlier storyboards said "three fields: date, slot, busy". That is wrong: fix it.)
- A day is split into 7 slots (breakfast, morning, lunch, afternoon, dinner, night, late night).
- Connecting takes one MCP URL and two approvals. Any agent that supports remote MCP with OAuth can connect, and friends can mix brands.
- Invite links are one per friend, work once, and expire after 7 days.
- Speed: agents check the server on a schedule (hourly), so a plan can take a few hours. Agents that can be started by a webhook can be nudged within a minute. Do not show or imply instant.
- Run it yourself: Node ≥ 22.18, `npm install && npm start`. The database is encrypted (SQLCipher).

Honesty limits: it has only been tested end to end on Meta Muse (Alpha); the others are supported by design and not yet verified. Do not show other companies' logos, and do not invent statistics, user counts, status codes or testimonials.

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
| 40–62 | Big numbers (pick the ones that serve the bridge; a countdown is optional) | One MCP URL, whichever agent you use. Two buttons: I'm in, or skip. Two fields per busy mark from your calendar: date and slot. Zero LLM calls on the server. |
| 62–75 | Beat. "Open source today." MIT, repo URL, `npm install && npm start` | One more thing. It's open source, today. |

## Research digest: how the big companies do it

Researchers could not watch video; most of this comes from agency case studies, press and, for Meta, extracted frames. Treat it as direction, not gospel.

- **OpenAI** (DevDay 2025 system and brand film, Studio Dumbar/DEPT; verified from case studies): dark near-empty background with type as the hero; one typeface; text treated "like a programmable interface" with square brackets as the framing device; type assembles, indexes and reflows instead of fading; ASCII moments; RGB primaries on dark; restrained smooth motion; sound hits synced to motion; one accent mark. Copy is measured and caveat-aware, not hype.
- **Anthropic** ("Keep thinking" brand film, "Introducing Claude Code"; verified from press and transcripts): human, not hype; warm analogue palette, cream with a clay accent, serif plus sans; one repeated word as the spine ("problem" → "Keep thinking"); a demo is one real task shown start to finish, not a feature list; short plain sentences; silence or a hard cut as punctuation (music cuts out on the turn); ends on one line plus a mark, no feature recap.
- **Google Gemini** (Gemini 3 film, Hook's launch films for Gemini iOS / Whisk; verified from captions and case studies): first-person "we / today" sentences, one idea each; big kinetic type per use case; UI shown oversized and simplified; gradient accent with a sharp leading edge and soft tail; every motion has a defined start and end; SFX on each feature beat; closes by tying into the ecosystem.
- **Meta Muse** ("Introducing Muse" sizzle, 82.6s; verified from frames): near-white background with a pale blue gradient; one idea per full-screen card; a slogan formula repeated after every demo ("AI that ___ for you"); small icons replace letters inside the headline; recreated, simplified UI as floating chat bubbles and cards with no chrome, tight zooms that crop off-frame; elements slide and morph, only 13 cuts in 82s; demos show consent (Allow / Deny card); hard cut to a black end card. Probably no voiceover.
- **Notion** (Notion 3.0 Agents film, Buck's brand work; mostly verified from brand case studies, the launch film only from viewer comments): black and white plus primary yellow, red, blue; line illustration; metaphor before interface; outcome-first copy ("Go from X to Y"); a distinctive theme and sound motif instead of a generic product intro (the 3.0 film reportedly had a western theme).

Borrow principles, not brands. Do not copy any company's typeface, logo, mascot, colours-as-identity or slogan.

## What to deliver (round 2: revise, then draw)

Each model revises its own file `video/storyboards/<model>.md` in place: keep each storyboard's name and look, move the spine to the cross-agent bridge, and correct every fact against the product section above. Same six parts as before: name and concept, visual system, spine, shot table (60–90 s, about 2.5 words per second), three key frames, why this style. English, under 900 words per storyboard.

Then draw the three key frames of each storyboard as static HTML so Alan can judge the look:

- One standalone file per frame: `video/storyboards/frames/<model>-<a|b>-<1|2|3>.html` (a = your first storyboard, b = your second).
- `html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; }`. Plain HTML and CSS only: no JavaScript, no animation, no external images. Fonts via a Google Fonts `<link>` are fine; always include a fallback stack.
- Draw the frame exactly as it would appear in the finished video at that moment, with the real on-screen text and a Traditional Chinese subtitle line in the subtitle band. No annotations, labels or notes that would not be in the video.
- Across the three frames show: (1) the bridge scene with chat panes labelled with different agent names, (2) a big-type or big-number frame, (3) the opening pain or the end card.
- Text must not overflow or overlap; check the arithmetic of your positions.
