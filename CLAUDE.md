# Claude Wrapped

A no-dependency Node CLI that turns the user's local Claude history into a Spotify Wrapped-style story, an Instagram Reel and PNG slides.

If the user asks for their Wrapped, follow "For Claude: how to make someone's Wrapped" in README.md. From a clone, run `node bin/claude-wrapped.js --video --png --out "$HOME/claude-wrapped-2026"`, with a 10-minute timeout. Don't quote prompt text from their history in the chat.

- `src/analyze.js` reads `~/.claude/projects/**/*.jsonl` and Cowork's `audit.jsonl` files and builds the stats
- `src/fun.js` holds the comparisons (water, energy, Harry Potter books and so on) and the personality rules
- `template/wrapped.html` holds every slide; the CLI injects the stats in place of `/*__WRAPPED_DATA__*/null`
- `src/music.js` synthesises the original soundtrack; it runs in Node (scored to the video's slide changes) and in the page (inlined by `src/page.js`, rendered in a worker)
- `src/page.js` builds the page: the template plus the stats and the music engine
- `scripts/export.js` drives headless Chrome and ffmpeg: it always saves the share card into the page (`window.CARDS`, for the Share button), and makes `--png` and `--video`
- `node bin/claude-wrapped.js --demo` renders made-up data, for testing design changes
