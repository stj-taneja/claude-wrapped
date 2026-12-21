#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync, spawn } = require('child_process');
const { analyze } = require('../src/analyze');
const { fun } = require('../src/fun');
const { buildPage } = require('../src/page');

const HELP = `
  claude-wrapped: your year with Claude, Spotify Wrapped style.

  Usage: claude-wrapped [options]

  --year <yyyy>        Year to wrap (default: this year)
  --all                Use all of your history instead of one year
  --name <name>        Name on the slides (default: your git or system name)
  --out <folder>       Where to save (default: ./claude-wrapped-<year>)
  --claude-ai <file>   Add a claude.ai export (conversations.json from Settings → Privacy → Export data)
  --plan <usd>         Your monthly plan price, to show how much value you got (e.g. 200)
  --private            Hide project names, prompt text and the Top projects slide
  --png                Also save every slide as a 1080x1920 PNG (needs Chrome)
  --video              Also render an Instagram-ready MP4 (needs Chrome and ffmpeg)
  --cut <full|reel>    Which slides go in the video (default: reel, about 50 seconds)
  --music <file>       Use your own song in the video (mp3/m4a/wav) instead of the built-in music and effects
  --no-music           Make the video silent
  --demo               Use made-up sample data instead of yours
  --no-open            Don't open the result in your browser
  -h, --help           Show this help
`;

function parseArgs(argv) {
  const o = { open: true, cut: 'reel' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === '--year') o.year = parseInt(next(), 10);
    else if (a === '--all') o.all = true;
    else if (a === '--name') o.name = next();
    else if (a === '--out') o.out = next();
    else if (a === '--claude-ai') o.claudeAi = next();
    else if (a === '--plan') o.plan = parseFloat(next());
    else if (a === '--private') o.private = true;
    else if (a === '--png') o.png = true;
    else if (a === '--video') o.video = true;
    else if (a === '--cut') o.cut = next();
    else if (a === '--music') o.music = next();
    else if (a === '--no-music') o.music = false;
    else if (a === '--demo') o.demo = true;
    else if (a === '--no-open') o.open = false;
    else if (a === '-h' || a === '--help') { console.log(HELP); process.exit(0); }
    else { console.error(`Unknown option: ${a}\n${HELP}`); process.exit(1); }
  }
  return o;
}

function defaultName() {
  try {
    const n = execSync('git config --global user.name', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (n) return n.split(/\s+/)[0];
  } catch {}
  const u = os.userInfo().username.split(/[._-]/)[0];
  return u.charAt(0).toUpperCase() + u.slice(1);
}

function repoLabel() {
  try {
    const pkg = require('../package.json');
    const url = (pkg.repository && (pkg.repository.url || pkg.repository)) || '';
    const m = String(url).match(/github\.com[/:]([^/]+\/[^/.]+)/);
    return m ? `github.com/${m[1]}` : 'claude-wrapped';
  } catch { return 'claude-wrapped'; }
}

let lastPct = -1;
function bar(done, total) {
  const pct = Math.floor((done / total) * 100);
  if (pct === lastPct) return;
  lastPct = pct;
  if (!process.stdout.isTTY) { if (pct % 25 === 0) console.log(`  Reading your Claude history… ${pct}%`); return; }
  const w = 28, f = Math.round((done / total) * w);
  process.stdout.write(`\r  Reading your Claude history  [${'█'.repeat(f)}${'░'.repeat(w - f)}] ${done}/${total}`);
}

function openFile(file) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', file] : [file];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const today = new Date();
  const year = o.all ? null : o.year || today.getFullYear() - (today.getMonth() === 0 ? 1 : 0); // in January, wrap the year that just ended
  const name = o.name || defaultName();
  console.log(`\n  ✦ Claude Wrapped ${year || 'all-time'}\n`);

  let stats;
  if (o.demo) {
    stats = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'examples', 'demo-stats.json'), 'utf8'));
  } else {
    stats = await analyze({ year, name, claudeAiExport: o.claudeAi, onProgress: bar });
    process.stdout.write('\n');
  }
  if (!stats.prompts) {
    console.log(`\n  No Claude activity found for ${year || 'any year'}.`);
    console.log('  This reads Claude Code history from ~/.claude/projects and Cowork sessions from the Claude desktop app.');
    if (year) console.log('  For another year add --year <yyyy>, or --all for everything.');
    console.log('  Only use claude.ai in the browser? Export your data there and pass --claude-ai <conversations.json>.\n');
    process.exit(1);
  }
  if (o.private) {
    stats.firstPrompt = stats.firstPrompt ? { at: stats.firstPrompt.at } : null;
    stats.projects = stats.projects.map((p, i) => ({ ...p, name: `Project ${i + 1}` }));
    stats.shortReplies = [];
    if (stats.longestSession) stats.longestSession = { ...stats.longestSession, project: null };
  }

  const data = { meta: { name, year, private: !!o.private, repo: repoLabel(), version: 1 }, stats, fun: fun(stats, { planPrice: o.plan }) };
  const outDir = path.resolve(o.out || `claude-wrapped-${year || 'all-time'}`);
  fs.mkdirSync(outDir, { recursive: true });
  const html = buildPage(data);
  const htmlPath = path.join(outDir, 'index.html');
  fs.writeFileSync(htmlPath, html);
  fs.writeFileSync(path.join(outDir, 'stats.json'), JSON.stringify(data, null, 2));

  const S = stats, F = data.fun;
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const dayOf = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const big = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : fmt(n));
  console.log(`
  ${fmt(S.sessions)} sessions · ${fmt(S.prompts)} prompts · ${fmt(F.hours)} hours
  ${big(S.tokens.total)} tokens · ~${fmt(F.waterL)} L of water · ~$${fmt(S.cost.total)} at API prices
  You are: ${F.persona.title}
${S.range && S.range.first ? `  Covers ${dayOf(S.range.first)} to ${dayOf(S.range.last)}\n` : ''}
  Saved to ${htmlPath}`);

  // Always try to save the share card into the page (for its Share button); PNGs and the video only when asked.
  const { exportSlides } = require('../scripts/export');
  try {
    await exportSlides({ htmlPath, outDir, png: !!o.png, video: !!o.video, cut: o.cut, music: o.music, cards: true });
  } catch (e) {
    if (o.png || o.video) throw e;
    console.log('  (Skipped the share image: ' + e.message + ')');
  }
  if (o.open) openFile(htmlPath);
  console.log('');
}

main().catch((e) => { console.error('\n  Something went wrong:', e.message); process.exit(1); });
