# Launch video design definition v1

Decided 2026-12-23. Base look: "One Line" (Gemini Neon). Borrowed: the reveal from "One Sentence" (Opus) and the big numeral with squares from "One Square" (Fable). Source storyboards and their frames are in [storyboards/](storyboards/). The rendered specimen is [design/specimen.png](design/specimen.png), built from [design/specimen.html](design/specimen.html).

"Quiet Daylight" (Gemini Helium) is not used for the video. Alan marked it as a fit for the website; that belongs to the UI session.

## Format

- 1920×1080, 30 fps, 60–90 seconds, rendered with Remotion.
- English voiceover (TTS), Traditional Chinese subtitles.
- Subtitle band: y 930–1080. Nothing else goes there.
- Safe margin: 120 px left and right, 56 px top.

## Colour

| Token | Hex | Used for |
|---|---|---|
| paper | `#F4F5F7` | Background of every scene except the end card |
| card | `#FFFFFF` | Agent panes, ask card, sentence card |
| mist | `#E4E7EC` | Secondary pills, group-chat clutter, Skip button |
| rule | `#C9CED6` | Connecting lines |
| ink | `#15171A` | Text; background of the end card |
| slate | `#68707C` | Labels and secondary text |
| cobalt | `#2B50EC` | What a person does: +1, I'm in, the emphasised words of a headline |
| red | `#9B1B30` | Time: the matched slot, the `date` and `slot` squares, the install command |
| red-dark | `#E0637A` | The same red on the dark end card only, where `#9B1B30` is too dark to read |

Two accents only, and each has one meaning. No gradients, no brand colours.

## Type

All fonts are SIL OFL.

| Role | Font | Size / weight |
|---|---|---|
| Numeral | Newsreader Italic | 420 / 500 |
| Headline | Newsreader, second line italic | 96 / 500 |
| Title | Newsreader | 56 / 500 |
| UI large (the question) | IBM Plex Sans | 44 / 600 |
| UI (chat text) | IBM Plex Sans | 32 / 500 |
| Label, code | IBM Plex Mono | 24 / 500 |
| Subtitle | Noto Sans TC | 36 / 500 |

24 px is the smallest text allowed. The concept frames went down to 14 px; that does not survive X's video compression.

## Components

- **Agent pane**: 528×264 white card, radius 24, soft shadow. Top row: agent name in a mono pill on the left, owner's name on the right. One line of chat text. One pill at the bottom. No avatars, no logos, no app chrome.
- **Bridge pill**: the server is only ever a white pill reading "Hangout Coordinator". Lines run from each pane to the pill, never pane to pane.
- **Slot bar**: one day as seven pills (breakfast, morning, lunch, afternoon, dinner, night, late night). The matched slot is red.
- **Ask card**: 1140 wide. A mono line saying whose agent asks, the question, two buttons: "I'm in" (cobalt) and "Skip" (mist). No third button.
- **Sentence card**: the final plan in Newsreader 52 with the time in cobalt. Shown twice side by side, word for word identical, under two different agent names. This is the reveal of the video.
- **Numeral + squares**: an italic numeral with the same number of red squares beside it, each labelled in mono.
- **End card**: the only dark scene. Headline, install command, repo URL and licence, test note.

## Composition rules

- One idea per scene. If a scene needs a caption to explain a second thing, it is two scenes.
- At most three agent panes on screen.
- At most twelve words of on-screen text besides the UI itself.
- Elements are always level, never tilted.
- The opening clutter scene is the only crowded scene; everything after it is calm by contrast.

## Motion

- Elements enter with a spring (`damping 18, stiffness 120`), sliding 32 px with an 8-frame fade.
- Shared elements morph instead of cutting: panes fold into the ask card, the ask card into the sentence card.
- Two hard cuts in the whole video: clutter → calm, and product → end card. Both land on silence.
- Hold every headline for at least 0.8 s before the next element moves.
- Nothing may look instant where the product is not: show "hours later" between +1 and the ask.

## Sound

- Synthesized in code, no licensed music: a soft electric-piano fifth per act, a muted tap on each +1 and button, one pluck when the sentence card completes.
- 1.5 s of silence before "One more thing".

## Content rules that affect design

- Agent names are plain text. Only vendors that have completed a real cross-vendor plan may appear (today: Muse only); two names may repeat across panes.
- People are Alan, Bob, Cara, Dan.
- Do not say "nobody learns who skipped" over a two-person scene.
- "Two fields" means each busy mark: `{ date, slot }`.
