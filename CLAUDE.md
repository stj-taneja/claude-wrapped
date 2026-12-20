# Claude Wrapped

A no-dependency Node CLI that turns the user's local Claude history into a Spotify Wrapped-style story, an Instagram Reel and PNG slides.

If the user asks for their Wrapped, follow "For Claude: how to make someone's Wrapped" in README.md. From a clone, run `node bin/claude-wrapped.js --video --png --out "$HOME/claude-wrapped-2026"`, with a 10-minute timeout. Don't quote prompt text from their history in the chat.

- `src/analyze.js` reads `~/.claude/projects/**/*.jsonl` and Cowork's `audit.jsonl` files and builds the stats
- `src/fun.js` holds the comparisons (water, energy, Harry Potter books and so on) and the personality rules
- `template/wrapped.html` holds every slide; the CLI injects the stats in place of `/*__WRAPPED_DATA__*/null`
- `scripts/export.js` drives headless Chrome and ffmpeg for `--png` and `--video`
- `node bin/claude-wrapped.js --demo` renders made-up data, for testing design changes
