// Reads the logs Claude leaves on your machine and turns them into yearly stats.
// Nothing leaves your computer: this only reads local files.
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');

const IDLE_MS = 10 * 60 * 1000; // gaps longer than this don't count as "time with Claude"

// ---------- where the data lives ----------

function claudeCodeDirs(home) {
  const dirs = [];
  if (process.env.CLAUDE_CONFIG_DIR) dirs.push(path.join(process.env.CLAUDE_CONFIG_DIR, 'projects'));
  dirs.push(path.join(home, '.claude', 'projects'));
  dirs.push(path.join(home, '.config', 'claude', 'projects'));
  return [...new Set(dirs)].filter((d) => fs.existsSync(d));
}

function desktopAppDirs(home) {
  const candidates = [
    path.join(home, 'Library', 'Application Support', 'Claude'), // macOS
    path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Claude'), // Windows
    path.join(home, '.config', 'Claude'), // Linux
  ];
  return candidates.map((d) => path.join(d, 'local-agent-mode-sessions')).filter((d) => fs.existsSync(d));
}

function walk(dir, test, out = []) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, test, out);
    else if (test(e.name)) out.push(p);
  }
  return out;
}

// ---------- small helpers ----------

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const inc = (obj, key, by = 1) => { obj[key] = (obj[key] || 0) + by; };
const top = (obj, n = 10) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);

const STOPWORDS = new Set(`a about above after again against all am an and any are aren't as at be because been before being
below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from
further had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's i i'd
i'll i'm i've if in into is isn't it it's its itself let's me more most mustn't my myself no nor not of off on once only or other
ought our ours ourselves out over own same shan't she she'd she'll she's should shouldn't so some such than that that's the their
theirs them themselves then there there's these they they'd they'll they're they've this those through to too under until up very
was wasn't we we'd we'll we're we've were weren't what what's when when's where where's which while who who's whom why why's with
won't would wouldn't you you'd you'll you're you've your yours yourself yourselves im ive dont cant wont thats its u ur also just like
want need get got make made use using used one thing things know think see go going yes yeah ok okay can will now new also
it's let lets please thanks thank way really still even much well right good also something every all any into onto via etc
would could should might gonna wanna kinda sure maybe actually also there here them then than this that these those`.split(/\s+/));

const INTERNAL_TOOLS = new Set(['ToolSearch', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'TaskOutput', 'TaskStop', 'ExitPlanMode', 'EnterPlanMode', 'ListMcpResourcesTool', 'ReadMcpResourceTool']);
const SHELL_NOISE = new Set('cd if then else elif fi for while until do done case esac function return export local set unset true false test exit source eval exec trap wait shift read declare typeset const let var'.split(' '));

const LANGS = {
  ts: 'TypeScript', tsx: 'React (TSX)', js: 'JavaScript', jsx: 'React (JSX)', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', ipynb: 'Jupyter', md: 'Markdown', mdx: 'MDX', html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'SCSS',
  json: 'JSON', yml: 'YAML', yaml: 'YAML', toml: 'TOML', sh: 'Shell', zsh: 'Shell', bash: 'Shell', swift: 'Swift',
  kt: 'Kotlin', java: 'Java', go: 'Go', rs: 'Rust', rb: 'Ruby', php: 'PHP', c: 'C', h: 'C', cpp: 'C++', cc: 'C++',
  hpp: 'C++', cs: 'C#', lua: 'Lua', luau: 'Luau', sql: 'SQL', vue: 'Vue', svelte: 'Svelte', astro: 'Astro', dart: 'Dart',
  ex: 'Elixir', exs: 'Elixir', r: 'R', scala: 'Scala', txt: 'Plain text', csv: 'CSV', xml: 'XML', svg: 'SVG',
  prisma: 'Prisma', graphql: 'GraphQL', tf: 'Terraform', dockerfile: 'Docker',
};

function langOf(file) {
  const base = path.basename(file).toLowerCase();
  if (base === 'dockerfile') return 'Docker';
  const ext = base.includes('.') ? base.split('.').pop() : '';
  return LANGS[ext] || (ext ? `.${ext}` : 'Other');
}

function projectName(cwd) {
  if (!cwd) return 'Unknown';
  if (cwd.includes('scratch-workspaces')) return 'No folder';
  if (cwd.includes('local-agent-mode-sessions')) return 'Cowork';
  if (/^\/(private\/)?(tmp|var\/folders)/.test(cwd)) return 'Temp folders';
  const home = os.homedir();
  if (cwd === home) return 'Home folder';
  return path.basename(cwd) || cwd;
}

function prettyModel(id) {
  if (!id) return 'Unknown';
  let m = id.replace(/^(us|eu|apac|global)\.anthropic\./, '').replace(/^anthropic\//, '').replace(/-v\d+:\d+$/, '');
  m = m.replace(/-\d{8}$/, '').replace(/\[.*\]$/, '');
  let r = m.match(/^claude-(\d+)(?:-(\d+))?-([a-z]+)/); // claude-3-5-sonnet
  if (r) return `${cap(r[3])} ${r[1]}${r[2] ? '.' + r[2] : ''}`;
  r = m.match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?$/); // claude-opus-5-5
  if (r) return `${cap(r[1])} ${r[2]}${r[3] ? '.' + r[3] : ''}`;
  return m;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Pull the words a person actually typed out of a user message.
function humanText(content) {
  let text = '';
  let images = 0;
  if (typeof content === 'string') text = content;
  else if (Array.isArray(content)) {
    for (const b of content) {
      if (!b || typeof b !== 'object') continue;
      if (b.type === 'tool_result') return null;
      if (b.type === 'text' && typeof b.text === 'string') text += (text ? '\n' : '') + b.text;
      if (b.type === 'image') images++;
    }
  } else return null;

  let slash = null;
  const cmd = text.match(/<command-name>\s*\/?([^<\s]+)\s*<\/command-name>/);
  if (cmd) slash = cmd[1];
  const pastes = (text.match(/<pasted_content/g) || []).length;
  // drop machine-added blocks: <system-reminder>…</system-reminder>, <pasted_content …>…</pasted_content>, etc.
  text = text.replace(/<([a-z]+[-_][a-z_-]+)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  text = text.replace(/<\/?[a-z]+[-_][a-z_-]+\b[^>]*>/gi, ' ');
  text = text.replace(/\n*\[(Sent from|Sent via) [\s\S]*$/i, ' ').trim(); // app-added footers
  return { text, images, slash, pastes };
}

// things Claude says a lot
const CLAUDE_SAYS = {
  absolutelyRight: /\byou'?re absolutely right\b/gi,
  apologies: /\b(i apologi[sz]e|sorry about that|sorry for the|my apologies|my mistake)\b/gi,
  greatQuestion: /\b(great question|good question)\b/gi,
};

const FUN = {
  please: /\b(please|pls|plz)\b/g,
  thanks: /\b(thanks|thank you|thx|ty|tysm)\b/g,
  sorry: /\b(sorry|my bad|apologies)\b/g,
  swears: /\b(fuck\w*|shit\w*|wtf|damn\w*|bullshit|crap)\b/g,
  laughs: /\b(lol|lmao|lmfao|haha\w*|rofl)\b/g,
  bro: /\b(bro|bruh|dude|man)\b/g,
  also: /\balso\b/g,
  fix: /\b(fix|fixed|fixing|broken|bug|not working|doesn'?t work)\b/g,
  wrong: /\b(wrong|incorrect|that'?s not (it|right|what)|not what i (asked|meant|wanted)|didn'?t work|doesn'?t work|still (broken|not))\b/g,
  compliments: /\b(perfect|amazing|awesome|love it|great job|good job|nice|beautiful|insane|fire|goated)\b/g,
  wait: /\b(wait|actually|nevermind|never mind|scratch that)\b/g,
};

// ---------- the main pass ----------

async function analyze(opts = {}) {
  const home = opts.home || os.homedir();
  const year = opts.year; // number, or null for all time
  const inRange = (d) => year == null || d.getFullYear() === year;
  const onProgress = opts.onProgress || (() => {});
  const ignoreWords = new Set([os.userInfo().username, ...String(opts.name || '').split(/\s+/)]
    .flatMap((w) => String(w).toLowerCase().split(/[^a-z]+/)).filter((w) => w.length > 2));

  const S = {
    filesRead: 0,
    seenMsg: new Set(), seenTool: new Set(), seenUser: new Set(),
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, thinking: 0 },
    calls: 0, subagentCalls: 0,
    models: {},
    daily: {}, hours: Array(24).fill(0), weekdays: Array(7).fill(0), months: Array(12).fill(0),
    events: [], sessions: {}, projects: {}, entrypoints: {},
    tools: {}, bash: {}, skills: {}, mcp: {}, slash: {}, langs: {}, files: new Set(),
    linesWritten: 0, subagents: 0, webSearches: 0, webFetches: 0, commits: 0,
    claudeSays: Object.fromEntries(Object.keys(CLAUDE_SAYS).map((k) => [k, 0])), seenText: new Set(),
    thinkingMs: 0,
    prompts: 0, promptWords: 0, images: 0, pastes: 0, interruptions: 0, questions: 0,
    words: {}, fun: Object.fromEntries(Object.keys(FUN).map((k) => [k, 0])), shortReplies: {},
    longestPrompt: { words: 0, at: null },
    firstPrompt: null, lastPrompt: null, latestNight: null,
    costByProcess: {}, linesByProcess: {}, coworkCost: {},
    sources: { code: 0, cowork: 0, claudeAi: 0 },
  };

  const session = (id, source) => {
    if (!S.sessions[id]) S.sessions[id] = { id, source, first: Infinity, last: -Infinity, prompts: 0, calls: 0, events: [], promptTs: [], project: null, tokens: 0 };
    return S.sessions[id];
  };

  function addPrompt(d, ts, sid, source, cwd, entrypoint) {
    const parsed = humanText(d.message && d.message.content);
    if (!parsed) return;
    const { text, images, slash, pastes } = parsed;
    if (/^\[Request interrupted by user/.test(text)) { S.interruptions++; return; }
    if (/^Caveat: The messages below were generated/.test(text)) return;
    if (/^This session is being continued from a previous conversation/.test(text)) return;
    if (slash) inc(S.slash, '/' + slash);
    if (!text && !images && !slash) return;

    S.prompts++;
    S.images += images;
    S.pastes += pastes;
    const date = new Date(ts);
    const k = dayKey(date);
    S.daily[k] = S.daily[k] || { prompts: 0, calls: 0, tokens: 0 };
    S.daily[k].prompts++;
    S.hours[date.getHours()]++;
    S.weekdays[date.getDay()]++;
    S.months[date.getMonth()]++;

    const s = session(sid, source);
    s.prompts++;
    if (!s.project && cwd) s.project = projectName(cwd);
    if (entrypoint && !s.entrypoint) s.entrypoint = entrypoint;
    const proj = projectName(cwd);
    S.projects[proj] = S.projects[proj] || { prompts: 0, tokens: 0, sessions: new Set() };
    S.projects[proj].prompts++;
    S.projects[proj].sessions.add(sid);

    const lower = text.toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/(~|\.{0,2})?\/[\w.@%+\- ]+(\/[\w.@%+\- ]+)+/g, ' ');
    const words = (lower.match(/[a-z0-9][a-z0-9']+/g) || []).filter((w) => !/\d/.test(w));
    S.promptWords += words.length;
    const typed = words.length <= 1500; // longer than this is a paste or a template, not typing
    if (typed && words.length > S.longestPrompt.words) S.longestPrompt = { words: words.length, at: ts };
    if (typed) for (const w of words) if (w.length >= 3 && !STOPWORDS.has(w) && !ignoreWords.has(w)) inc(S.words, w);
    if (typed) for (const [key, re] of Object.entries(FUN)) S.fun[key] += (lower.match(re) || []).length;
    if (text.includes('?')) S.questions++;
    const norm = lower.replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (norm && norm.split(' ').length <= 3 && norm.length <= 24) inc(S.shortReplies, norm);

    const snippet = text.replace(/\s+/g, ' ').slice(0, 140);
    if (!S.firstPrompt || ts < S.firstPrompt.at) S.firstPrompt = { at: ts, text: snippet };
    if (!S.lastPrompt || ts > S.lastPrompt.at) S.lastPrompt = { at: ts, text: snippet };
    // "latest night": the prompt closest to 5am, counting from 9pm
    const h = date.getHours() + date.getMinutes() / 60;
    const nightScore = h >= 21 ? h - 21 : h < 5 ? h + 3 : -1;
    if (nightScore >= 0 && (!S.latestNight || nightScore > S.latestNight.score)) S.latestNight = { at: ts, score: nightScore };
  }

  function addAssistant(d, ts, sid, source, cwd, sidechain) {
    const m = d.message;
    if (!m) return;
    const model = m.model;
    if (model === '<synthetic>') return;
    const date = new Date(ts);

    // tool calls and text (an assistant reply is split over several lines, one content block each)
    if (Array.isArray(m.content)) {
      for (const b of m.content) {
        if (b && b.type === 'text' && typeof b.text === 'string' && !sidechain) {
          const tk = `${m.id}:${b.text.length}:${b.text.slice(0, 32)}`;
          if (!S.seenText.has(tk)) {
            S.seenText.add(tk);
            for (const [k, re] of Object.entries(CLAUDE_SAYS)) S.claudeSays[k] += (b.text.match(re) || []).length;
          }
        }
        if (!b || b.type !== 'tool_use') continue;
        const key = b.id || `${m.id}:${b.name}`;
        if (S.seenTool.has(key)) continue;
        S.seenTool.add(key);
        addTool(b.name, b.input || {});
      }
    }

    const id = m.id || d.uuid;
    if (!id || S.seenMsg.has(id)) return;
    S.seenMsg.add(id);
    const u = m.usage || {};
    const input = u.input_tokens || 0;
    const output = u.output_tokens || 0;
    const cr = u.cache_read_input_tokens || 0;
    const cw = u.cache_creation_input_tokens || 0;
    const th = (u.output_tokens_details && u.output_tokens_details.thinking_tokens) || 0;
    S.tokens.input += input; S.tokens.output += output; S.tokens.cacheRead += cr; S.tokens.cacheWrite += cw; S.tokens.thinking += th;
    S.calls++;
    if (sidechain) S.subagentCalls++;
    if (d.thinkingDurationMs) S.thinkingMs += d.thinkingDurationMs;
    const name = prettyModel(model);
    const mm = (S.models[name] = S.models[name] || { calls: 0, output: 0, total: 0 });
    mm.calls++; mm.output += output; mm.total += input + output + cr + cw;

    const k = dayKey(date);
    S.daily[k] = S.daily[k] || { prompts: 0, calls: 0, tokens: 0 };
    S.daily[k].calls++;
    S.daily[k].tokens += input + output + cr + cw;

    const proj = projectName(cwd);
    S.projects[proj] = S.projects[proj] || { prompts: 0, tokens: 0, sessions: new Set() };
    S.projects[proj].tokens += input + output + cr + cw;

    const s = session(sid, source);
    s.calls++;
    s.tokens += input + output + cr + cw;
  }

  function addTool(name, input) {
    if (!name) return;
    let label = name;
    if (name.startsWith('mcp__')) {
      const server = name.split('__')[1] || '';
      if (/^ccd_/.test(server)) return; // the desktop app's own plumbing, not a connector
      const readable = /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(server) ? 'claude.ai connectors'
        : server.replace(/^plugin_/, '').replace(/^claude_ai_/, '').replace(/[_-]+/g, ' ').trim();
      inc(S.mcp, readable);
      label = 'Connectors';
    }
    if (INTERNAL_TOOLS.has(name)) return;
    inc(S.tools, label);
    if (name === 'Bash' && typeof input.command === 'string') {
      const firstLine = input.command.split('\n')[0].split('<<')[0];
      for (const seg of firstLine.split(/&&|\|\||;|\|/)) {
        const w = seg.trim().replace(/^[({]+/, '').replace(/^(sudo|time|env|nohup|command)\s+/, '').replace(/^([A-Za-z_]+=\S*\s+)+/, '').split(/\s+/)[0];
        if (w && /^[a-z0-9._\/-]+$/i.test(w) && !w.startsWith('-') && !SHELL_NOISE.has(w)) inc(S.bash, path.basename(w));
      }
    }
    if (name === 'Bash' && typeof input.command === 'string' && /\bgit\b[^\n|;&]*\bcommit\b/.test(input.command)) S.commits++;
    if (name === 'Skill' && input.skill) inc(S.skills, String(input.skill));
    if (name === 'Agent' || name === 'Task') S.subagents++;
    if (name === 'WebSearch') S.webSearches++;
    if (name === 'WebFetch') S.webFetches++;
    const file = input.file_path || input.notebook_path;
    if (file && ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(name)) {
      S.files.add(file);
      inc(S.langs, langOf(file));
      const count = (s) => (typeof s === 'string' && s.length ? s.split('\n').length : 0);
      if (name === 'Write') S.linesWritten += count(input.content);
      if (name === 'Edit') S.linesWritten += count(input.new_string);
      if (name === 'MultiEdit' && Array.isArray(input.edits)) for (const e of input.edits) S.linesWritten += count(e.new_string);
      if (name === 'NotebookEdit') S.linesWritten += count(input.new_source);
    }
  }

  function addEvent(ts, sid, source, sidechain) {
    if (sidechain) return;
    S.events.push(ts);
    const s = session(sid, source);
    s.events.push(ts);
    if (ts < s.first) s.first = ts;
    if (ts > s.last) s.last = ts;
  }

  async function readFile(file, source) {
    const stream = fs.createReadStream(file, { encoding: 'utf8', highWaterMark: 1 << 20 });
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
    for await (const line of rl) {
      // cheap filter before JSON.parse: most lines are bookkeeping we don't need
      const isAssistant = line.includes('"type":"assistant"');
      const isUser = !isAssistant && line.includes('"type":"user"');
      const isCost = !isAssistant && !isUser && (line.startsWith('{"type":"cost-state"') || line.includes('"total_cost_usd"'));
      if (!isAssistant && !isUser && !isCost) continue;
      let d;
      try { d = JSON.parse(line); } catch { continue; }

      if (d.type === 'cost-state') {
        const start = d.startTime ? new Date(d.startTime) : null;
        if (start && !inRange(start)) continue;
        const key = d.startTime || d.sessionId;
        S.costByProcess[key] = Math.max(S.costByProcess[key] || 0, d.totalCostUSD || 0);
        S.linesByProcess[key] = Math.max(S.linesByProcess[key] || 0, d.totalLinesAdded || 0);
        continue;
      }
      if (d.type === 'result' && typeof d.total_cost_usd === 'number') {
        const sid = d.session_id || file;
        S.coworkCost[sid] = Math.max(S.coworkCost[sid] || 0, d.total_cost_usd);
        continue;
      }
      if (d.type !== 'assistant' && d.type !== 'user') continue;

      const ts = Date.parse(d.timestamp);
      if (!ts) continue;
      const date = new Date(ts);
      if (!inRange(date)) continue;
      const sid = d.sessionId || d.session_id || file;
      const sidechain = !!(d.isSidechain || d.parent_tool_use_id || file.includes(`${path.sep}subagents${path.sep}`));
      const cwd = d.cwd || (source === 'cowork' ? 'local-agent-mode-sessions' : null);

      if (d.type === 'assistant') {
        addAssistant(d, ts, sid, source, cwd, sidechain);
        addEvent(ts, sid, source, sidechain);
      } else {
        const uid = d.uuid || `${sid}:${ts}`;
        if (S.seenUser.has(uid)) continue;
        S.seenUser.add(uid);
        if (sidechain || d.isMeta || d.toolUseResult || d.isCompactSummary) continue;
        if (d.origin && d.origin.kind && d.origin.kind !== 'human') continue;
        const c = d.message && d.message.content;
        if (typeof c === 'string' && c.startsWith('<scheduled-task')) continue;
        const before = S.prompts;
        addPrompt(d, ts, sid, source, cwd, d.entrypoint || (source === 'cowork' ? 'cowork' : null));
        if (S.prompts > before) { addEvent(ts, sid, source, false); session(sid, source).promptTs.push(ts); }
      }
    }
  }

  // 1. Claude Code (terminal, desktop Code tab, IDE extensions)
  const codeFiles = claudeCodeDirs(home).flatMap((d) => walk(d, (n) => n.endsWith('.jsonl')));
  // 2. Cowork sessions in the desktop app
  const coworkFiles = desktopAppDirs(home).flatMap((d) => walk(d, (n) => n === 'audit.jsonl'));
  const all = [...codeFiles.map((f) => [f, 'code']), ...coworkFiles.map((f) => [f, 'cowork'])];
  // skip files last touched before the year started
  const yearStart = year == null ? 0 : new Date(year, 0, 1).getTime();
  const todo = all.filter(([f]) => { try { return fs.statSync(f).mtimeMs >= yearStart; } catch { return false; } });

  let done = 0;
  for (const [file, source] of todo) {
    await readFile(file, source);
    done++;
    S.filesRead++;
    onProgress(done, todo.length);
  }

  // 3. Optional: a claude.ai data export (Settings → Privacy → Export data → conversations.json)
  let claudeAi = null;
  if (opts.claudeAiExport) claudeAi = readClaudeAiExport(opts.claudeAiExport, inRange, S, addEvent, session);

  return summarize(S, { year, claudeAi });
}

// claude.ai exports have no token counts, so we estimate them (about 4 characters per token).
function readClaudeAiExport(file, inRange, S, addEvent, session) {
  let convos;
  try { convos = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`Couldn't read ${file}: ${e.message}`); }
  if (!Array.isArray(convos)) convos = convos.conversations || [];
  let conversations = 0, messages = 0, estTokens = 0;
  for (const c of convos) {
    const msgs = c.chat_messages || c.messages || [];
    let counted = false;
    for (const m of msgs) {
      const ts = Date.parse(m.created_at || m.createdAt || c.created_at);
      if (!ts || !inRange(new Date(ts))) continue;
      let text = m.text || '';
      if (!text && Array.isArray(m.content)) text = m.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
      const toks = Math.ceil(text.length / 4);
      const sid = 'claudeai:' + (c.uuid || c.id || conversations);
      if (!counted) { conversations++; counted = true; }
      messages++;
      if (m.sender === 'human' || m.role === 'user') {
        const date = new Date(ts);
        S.prompts++;
        const k = dayKey(date);
        S.daily[k] = S.daily[k] || { prompts: 0, calls: 0, tokens: 0 };
        S.daily[k].prompts++;
        S.hours[date.getHours()]++; S.weekdays[date.getDay()]++; S.months[date.getMonth()]++;
        const words = text.toLowerCase().match(/[a-z][a-z']+/g) || [];
        S.promptWords += words.length;
        for (const w of words) if (w.length >= 3 && !STOPWORDS.has(w)) inc(S.words, w);
        for (const [key, re] of Object.entries(FUN)) S.fun[key] += (text.toLowerCase().match(re) || []).length;
        S.tokens.input += toks;
        session(sid, 'claude.ai').prompts++;
      } else {
        S.tokens.output += toks;
        S.calls++;
        const mm = (S.models['Claude (claude.ai)'] = S.models['Claude (claude.ai)'] || { calls: 0, output: 0, total: 0 });
        mm.calls++; mm.output += toks; mm.total += toks;
      }
      estTokens += toks;
      addEvent(ts, sid, 'claude.ai', false);
    }
  }
  return { conversations, messages, estTokens };
}

// Your time: from each prompt until your next one (if it came within 30 min),
// otherwise until Claude's last reply to it, capped at 30 min. Overlapping sessions count once.
function humanIntervals(s) {
  const out = [];
  const p = s.promptTs.slice().sort((a, b) => a - b);
  let j = 0;
  for (let i = 0; i < p.length; i++) {
    const t = p[i], next = i + 1 < p.length ? p[i + 1] : Infinity;
    let lastEv = t;
    while (j < s.events.length && s.events[j] < next) { if (s.events[j] >= t) lastEv = s.events[j]; j++; }
    const end = next - t <= 30 * 60 * 1000 ? next : Math.min(lastEv + 2 * 60 * 1000, t + 30 * 60 * 1000);
    out.push([t, Math.max(end, t + 60 * 1000)]);
  }
  return out;
}

function unionMs(intervals) {
  intervals.sort((a, b) => a[0] - b[0]);
  let total = 0, cs = -1, ce = -1;
  for (const [a, b] of intervals) {
    if (a > ce) { if (ce > cs) total += ce - cs; cs = a; ce = b; } else if (b > ce) ce = b;
  }
  if (ce > cs) total += ce - cs;
  return total;
}

function activeMs(sorted) {
  let total = 0;
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i] - sorted[i - 1];
    total += gap <= IDLE_MS ? gap : 60 * 1000;
  }
  return sorted.length ? total + 60 * 1000 : 0;
}

function summarize(S, { year, claudeAi }) {
  S.events.sort((a, b) => a - b);
  const sessions = Object.values(S.sessions).filter((s) => s.prompts > 0);
  const allHuman = [];
  for (const s of sessions) {
    s.events.sort((a, b) => a - b);
    const iv = humanIntervals(s);
    s.humanMs = unionMs(iv.map((x) => x.slice()));
    allHuman.push(...iv);
  }
  const longest = sessions.slice().sort((a, b) => b.humanMs - a.humanMs)[0] || null;

  const days = Object.keys(S.daily).filter((k) => S.daily[k].prompts > 0).sort();
  let streak = 0, best = 0, bestEnd = null, prev = null;
  for (const k of days) {
    const t = new Date(k + 'T12:00:00').getTime();
    streak = prev && Math.round((t - prev) / 86400000) === 1 ? streak + 1 : 1;
    if (streak > best) { best = streak; bestEnd = k; }
    prev = t;
  }
  const busiest = days.slice().sort((a, b) => S.daily[b].prompts - S.daily[a].prompts)[0] || null;
  const biggestTokenDay = Object.keys(S.daily).sort((a, b) => S.daily[b].tokens - S.daily[a].tokens)[0] || null;

  const entry = {};
  for (const s of sessions) {
    const ep = s.source === 'cowork' ? 'Cowork' : s.source === 'claude.ai' ? 'claude.ai' :
      s.entrypoint === 'claude-desktop' ? 'Desktop app' : s.entrypoint === 'cli' ? 'Terminal' :
      /vscode|cursor|windsurf/.test(s.entrypoint || '') ? 'VS Code' : /jetbrains/.test(s.entrypoint || '') ? 'JetBrains' :
      /sdk/.test(s.entrypoint || '') ? 'Agent SDK' : s.entrypoint ? s.entrypoint : 'Claude Code';
    inc(entry, ep);
  }

  const costCode = Object.values(S.costByProcess).reduce((a, b) => a + b, 0);
  const costCowork = Object.values(S.coworkCost).reduce((a, b) => a + b, 0);
  const t = S.tokens;
  const totalTokens = t.input + t.output + t.cacheRead + t.cacheWrite;

  const projects = Object.entries(S.projects)
    .map(([name, p]) => ({ name, prompts: p.prompts, tokens: p.tokens, sessions: p.sessions.size }))
    .filter((p) => p.prompts > 0)
    .sort((a, b) => b.prompts - a.prompts);

  const shortReplies = top(S.shortReplies, 8).filter(([, n]) => n > 1);
  const totalModelOut = Object.values(S.models).reduce((a, m) => a + m.output, 0) || 1;

  return {
    year,
    generatedAt: new Date().toISOString(),
    filesRead: S.filesRead,
    range: { first: S.events[0] || null, last: S.events[S.events.length - 1] || null },
    sessions: sessions.length,
    sessionsBySurface: top(entry, 8),
    activeDays: days.length,
    humanMs: unionMs(allHuman),
    claudeBusyMs: activeMs(S.events),
    longestStreak: { days: best, end: bestEnd },
    busiestDay: busiest ? { date: busiest, prompts: S.daily[busiest].prompts } : null,
    biggestTokenDay: biggestTokenDay ? { date: biggestTokenDay, tokens: S.daily[biggestTokenDay].tokens } : null,
    longestSession: longest ? { activeMs: longest.humanMs, prompts: longest.prompts, start: longest.first, project: longest.project } : null,
    prompts: S.prompts,
    promptWords: S.promptWords,
    questions: S.questions,
    images: S.images,
    pastes: S.pastes,
    interruptions: S.interruptions,
    longestPrompt: S.longestPrompt,
    firstPrompt: S.firstPrompt,
    latestNight: S.latestNight ? { at: S.latestNight.at } : null,
    fun: S.fun,
    topWords: top(S.words, 12),
    shortReplies,
    tokens: { ...t, total: totalTokens },
    calls: S.calls,
    subagentCalls: S.subagentCalls,
    thinkingMs: S.thinkingMs,
    models: Object.entries(S.models).map(([name, m]) => ({ name, ...m, share: m.output / totalModelOut })).sort((a, b) => b.output - a.output),
    tools: top(S.tools, 10),
    toolCalls: Object.values(S.tools).reduce((a, b) => a + b, 0),
    bash: top(S.bash, 8),
    skills: top(S.skills, 8),
    mcp: top(S.mcp, 8),
    slash: top(S.slash, 8),
    languages: top(S.langs, 8),
    filesEdited: S.files.size,
    linesWritten: S.linesWritten,
    linesAddedReported: Object.values(S.linesByProcess).reduce((a, b) => a + b, 0),
    subagents: S.subagents,
    commits: S.commits,
    claudeSays: S.claudeSays,
    webSearches: S.webSearches,
    webFetches: S.webFetches,
    projects: projects.slice(0, 8),
    projectCount: projects.length,
    hours: S.hours,
    weekdays: S.weekdays,
    months: S.months,
    daily: Object.fromEntries(Object.entries(S.daily).map(([k, v]) => [k, v.prompts])),
    cost: { code: costCode, cowork: costCowork, total: costCode + costCowork },
    claudeAi,
  };
}

module.exports = { analyze, prettyModel, humanText };
