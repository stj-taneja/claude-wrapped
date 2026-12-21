---
name: claude-wrapped
description: Make the user's Claude Wrapped, a Spotify Wrapped-style story of their year with Claude (hours, prompts, tokens, water use, cost, top model, tools, personality), plus an optional Instagram-ready MP4 and PNG slides. Use when the user types /claude-wrapped or asks for their Claude Wrapped, Claude year in review, or Claude usage stats as a story or video.
---

# Claude Wrapped

Run the generator that sits next to this file. It only reads local history and writes one HTML file.

1. Run `node "<this skill's folder>/bin/claude-wrapped.js" --out "$HOME/claude-wrapped-<year>"`, with a long timeout (allow 10 minutes). Add `--name <first name>` (ask for it if you don't know it; otherwise it falls back to their git or computer username), and `--year <yyyy>` if they asked for another year.
2. If they want something to post, add `--video --png` (needs Chrome, ffmpeg and Node 22+). If it prints `ffmpeg not found`, offer to install ffmpeg and run it again. Suggest `--private` if they plan to post it: it hides project names, their first prompt, their most-sent messages and the Top projects slide. Word of the year still comes from their prompts, so suggest a glance at it before posting.
3. Tell them where it saved, the headline numbers the command printed, and their personality. Don't paste prompt text from their history into the chat.

The video has its own soundtrack and sound effects. Offer `--music <file>` for their own song or `--no-music` for silence. The page's last slide has a Share to your Story button.

Options: `--all`, `--plan <monthly usd>`, `--claude-ai <conversations.json>`, `--cut reel|full`, `--music <file>`, `--no-music`, `--no-open`, `--demo`.
