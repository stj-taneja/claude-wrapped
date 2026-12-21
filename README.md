# Claude Wrapped ✦

**Your year with Claude, told like Spotify Wrapped.** One command reads the history already on your computer and turns it into a tap-through story with its own soundtrack, a share card for your Instagram Story, and an **Instagram-ready video**.

How many times you opened Claude. How many hours you spent together. How many billions of tokens went through it, how much water that drank, and what it would have cost at API prices. Your top model, tools, languages and projects, your word of the year, your Claude clock, and your Claude personality.

> Unofficial fan project. Not affiliated with Anthropic or Spotify. Everything runs on your machine and nothing is uploaded.

<p align="center"><img src="docs/hero.png" alt="Claude Wrapped slides" width="100%"></p>

## The easy way: ask Claude

Open Claude Code (in the terminal, the desktop app or your IDE) and paste:

```
Make my Claude Wrapped with https://github.com/stj-taneja/claude-wrapped
```

Claude reads the instructions at the bottom of this page, runs it, and hands you the story, the video and the slides. It takes a couple of minutes.

## Run it yourself

You need [Node 18+](https://nodejs.org), git, and some Claude history (Claude Code in the terminal, the desktop app's Code tab, an IDE extension, or Cowork).

```bash
npx github:stj-taneja/claude-wrapped
```

Add `--video --png` for the Instagram video and slides (see below).

Or clone it:

```bash
git clone https://github.com/stj-taneja/claude-wrapped && cd claude-wrapped
node bin/claude-wrapped.js
```

It reads your logs (about 15 seconds for a heavy year), saves `claude-wrapped-2026/index.html` and opens it. Tap or use the arrow keys, hold or press space to pause, and the sound starts on your first tap (**M** mutes it). The music follows you: each slide has its own section of the song, and each number has its own quiet sound as it counts up and lands on the beat. The last slide is your share card: press **C** or **Card colour** to change its colour.

### Share it to your Story

The share card has a **Share to your Story** button. It's a 1080×1920 image, the size Instagram Stories use, with your key numbers kept clear of Instagram's top and bottom bars.

- In Safari, or on a phone, it opens the share sheet: AirDrop it to your phone, or pick Instagram and choose Story.
- In other browsers it saves `claude-wrapped-2026.jpg`. Send it to your phone, then add it to your Story.

The image is saved into the page when you make your Wrapped, using the Chrome, Edge or Brave on your computer (Node 22+). Without one, the button tells you to take a screenshot instead.

## Make the Instagram video

```bash
node bin/claude-wrapped.js --video --png
```

- `--video` renders `claude-wrapped-reel.mp4`: 1080×1920, 30 fps, about 50 seconds, ready for Reels and Stories. Add `--cut full` for every slide.
- The video comes with its own soundtrack: an original synth-pop track generated in code, so it's free to post. The beat drops on the first slide change, breaks down under "The fine print" and drops again on your personality.
- Every slide has its own subtle sound effects, also made in code: typing for your prompts, drips for the water, pages for the words, a cash register for the receipt. The music dips a little while a number climbs, and the number lands on the beat.
- `--music song.mp3` uses your own song instead, faded out at the end and without the sound effects. `--no-music` makes it silent, if you'd rather add a trending sound in Instagram.
- `--png` saves every slide plus the share card in 4 styles as 1080×1920 images, for a carousel.

Video and PNG export use the Chrome, Edge or Brave already on your computer, plus [ffmpeg](https://ffmpeg.org) for the video (`brew install ffmpeg`). They need Node 22 or newer. No npm packages.

## What's in it

| Slide | What it shows |
|---|---|
| **Intro** | Your year, your name |
| **Showing up** | Sessions, active days, longest streak, a full-year heatmap, your first prompt of the year |
| **Time well spent** | Hours with Claude, hours Claude spent just thinking, your longest session |
| **Talk, talk, talk** | Prompts, words typed (in novels), questions, screenshots, how often you hit stop |
| **The big number** | Total tokens, the cache/output split, and how tall the stack of paper would be |
| **Word count** | Words Claude wrote you, in Harry Potter series |
| **The planet's side** | Water and electricity, in bottles, showers and phone charges |
| **The receipt** | An itemised receipt at API list prices |
| **Top model** | Your most-used model and the rest of your lineup |
| **Toolbox** | Top tools, favourite terminal command, top connector |
| **Top languages** | Lines of code written, files touched, top languages |
| **Top projects** | Where your prompts went |
| **Claude clock** | Peak hour, favourite day, latest night, busiest day |
| **Word of the year** | Your most-used word, questions, swears, your most-sent message |
| **The fine print** | A sticker wall of silly counts: "You're absolutely right"s, pleases, times you hit stop, commits, apologies |
| **Personality** | e.g. *The Midnight Builder* or *The Daylight Orchestrator*, with traits |
| **Share card** | Everything on one card, in 4 styles |

## Options

```
--year 2025          wrap another year (default: this year, or last year if it's January)
--all                use your whole history
--name Alex          the name on the slides
--out <folder>       where to save
--private            hide project names, prompt text and the Top projects slide (good before posting)
--plan 200           your monthly plan price, to show how much value you got
--claude-ai <file>   add your claude.ai chats (see below)
--png / --video      export images / an MP4
--cut reel|full      which slides go in the video
--music <file>       your own song for the video
--no-music           a silent video
--demo               made-up sample data
--no-open            don't open the browser
```

### Use claude.ai in the browser too?

Those chats live on Anthropic's servers, not your computer. On claude.ai go to **Settings → Privacy → Export data**, download the zip from the email, unzip it, then:

```bash
node bin/claude-wrapped.js --claude-ai ~/Downloads/data-export/conversations.json
```

claude.ai exports have no token counts, so those are estimated at about 4 characters per token.

### Run it as a Claude Code skill

Clone it into your skills folder and type `/claude-wrapped` in Claude Code:

```bash
git clone https://github.com/stj-taneja/claude-wrapped ~/.claude/skills/claude-wrapped
```

## Only seeing the last month?

Claude Code deletes terminal sessions you haven't used for 30 days, unless you change that setting, so your Wrapped may only go back about a month. (Sessions from the Claude desktop app are kept.) The tool prints the dates it covers. It can't bring back deleted sessions, but you can keep more from now on by adding this to `~/.claude/settings.json` (just the `cleanupPeriodDays` part if the file already has settings in it):

```json
{ "cleanupPeriodDays": 365 }
```

## Where the numbers come from

- **Claude Code** keeps a log of every session in `~/.claude/projects/`: timestamps, models, token usage, tool calls and its own running cost. **Cowork** sessions in the desktop app are read from its `local-agent-mode-sessions` folder.
- **Hours with Claude** counts from each prompt until your next one (if it came within 30 minutes), otherwise until Claude's last reply, capped at 30 minutes. Overlapping sessions count once.
- **Cost** is the API-price total Claude Code records for each session. If you're on a subscription, you didn't pay this; it's what the same usage would cost on the API.
- **Water and energy** are napkin maths: about 0.5 Wh per 1,000 output-equivalent tokens (input counts 1/5, cache reads 1/50), and about 1.8 L of data-centre cooling water per kWh. Real figures vary a lot by model, hardware and data centre. Every assumption is in [`src/fun.js`](src/fun.js), so change them if you know better.
- **Words** use the usual 0.75 words per token.

Your data never leaves your machine. The page is one self-contained HTML file; it only fetches fonts from Google Fonts.

## For Claude: how to make someone's Wrapped

If a user pastes this repo and asks for their Claude Wrapped, here's the whole job. The tool has no dependencies, makes no network calls except loading fonts in the page, only reads the user's local Claude logs, and writes into one output folder.

1. Check `node -v`. It needs Node 18+, and Node 22+ for the video and slides. If Node is missing, point them to https://nodejs.org.
2. Ask, in one question, what first name should go on the slides and whether they'll post it publicly. If they'll post it, add `--private`: it hides project names, their first prompt, their most-sent messages and the Top projects slide. Their word of the year still comes from their own prompts, so suggest a glance at that slide before posting.
3. Run this with a long timeout (it takes 1 to 3 minutes; allow 10), with the name they gave. Without `--name` it falls back to their git or computer username, which may not be what they want on a public post:
   ```bash
   npx -y github:stj-taneja/claude-wrapped --video --png --out "$HOME/claude-wrapped-2026" --name "First"
   ```
4. If it prints `ffmpeg not found`, offer to install it (`brew install ffmpeg` on macOS, `winget install Gyan.FFmpeg` on Windows, `sudo apt install ffmpeg` on Linux), then run step 3 again.
5. Tell them where everything is: `index.html` (the story, it opens by itself; the music starts on the first tap, and the last slide has a **Share to your Story** button), `claude-wrapped-reel.mp4` (the Reel, with its own soundtrack) and `slides/` (the PNGs and share cards). Give them the headline numbers the command printed, the dates it covers and their personality. If it only covers about the last month, explain why (see "Only seeing the last month?" above), and only change their settings if they ask. Offer to swap the soundtrack for their own song (`--music song.mp3`) or make it silent (`--no-music`). Don't quote prompt text from their history in the chat.

If they want `/claude-wrapped` for next time, clone this repo into `~/.claude/skills/claude-wrapped`.

## Make it yours

- `template/wrapped.html`: every slide, colour and animation
- `src/analyze.js`: what gets counted
- `src/fun.js`: the comparisons and the personality rules
- `src/music.js`: the soundtrack (chords, drums and song form, all in code)
- `src/sfx.js`: the sound effects, one set per slide, and the mix for the video

MIT licensed.
