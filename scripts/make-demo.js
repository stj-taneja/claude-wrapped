// Writes examples/demo-stats.json: a made-up year for a made-up person, for screenshots and `--demo`.
'use strict';
const fs = require('fs');
const path = require('path');

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const year = new Date().getFullYear();

const daily = {};
let prompts = 0;
for (let d = new Date(year, 1, 3); d.getFullYear() === year && d <= new Date(year, 11, 18); d.setDate(d.getDate() + 1)) {
  const ramp = 0.35 + (d.getMonth() / 11) * 0.65;
  if (rnd() < 0.62 * ramp + 0.15) {
    const n = Math.round(4 + rnd() * 40 * ramp);
    daily[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] = n;
    prompts += n;
  }
}
const at = (m, d, h, min = 0) => new Date(year, m, d, h, min).getTime();

const stats = {
  year, generatedAt: new Date().toISOString(), filesRead: 412,
  range: { first: at(1, 3, 10), last: at(11, 18, 23) },
  sessions: 388, sessionsBySurface: [['Terminal', 201], ['Desktop app', 142], ['VS Code', 37], ['Cowork', 8]],
  activeDays: Object.keys(daily).length, humanMs: 412 * 3600000, claudeBusyMs: 655 * 3600000,
  longestStreak: { days: 31, end: `${year}-11-28` },
  busiestDay: { date: `${year}-10-14`, prompts: 131 }, biggestTokenDay: { date: `${year}-10-14`, tokens: 610000000 },
  longestSession: { activeMs: 9.4 * 3600000, prompts: 212, start: at(9, 14, 13), project: 'launch-site' },
  prompts, promptWords: Math.round(prompts * 38), questions: Math.round(prompts * 0.27), images: 612, pastes: 140, interruptions: 96,
  longestPrompt: { words: 1180, at: at(6, 2, 15) },
  firstPrompt: { at: at(1, 3, 10, 12), text: 'help me set up a next.js app with auth and a dashboard' },
  latestNight: { at: at(10, 21, 3, 47) },
  fun: { please: 861, thanks: 402, sorry: 38, swears: 57, laughs: 120, bro: 44, also: 690, fix: 512, wrong: 188, compliments: 233, wait: 301 },
  claudeSays: { absolutelyRight: 143, apologies: 96, greatQuestion: 21 }, commits: 517,
  topWords: [['component', 812], ['page', 640], ['button', 512], ['deploy', 480], ['test', 455], ['api', 430], ['design', 402], ['layout', 377]],
  shortReplies: [['yes', 214], ['do it', 88], ['continue', 61], ['perfect', 40]],
  tokens: { input: 2400000, output: 61000000, cacheRead: 9800000000, cacheWrite: 420000000, thinking: 21000000, total: 10283400000 },
  calls: 58000, subagentCalls: 9100, thinkingMs: 88 * 3600000,
  models: [
    { name: 'Opus 5.5', calls: 34000, output: 37210000, share: 0.61 },
    { name: 'Sonnet 5.5', calls: 15000, output: 14640000, share: 0.24 },
    { name: 'Fable 5.2', calls: 5200, output: 6100000, share: 0.1 },
    { name: 'Haiku 5.5', calls: 3800, output: 3050000, share: 0.05 },
  ],
  tools: [['Bash', 21400], ['Edit', 14200], ['Read', 13100], ['Write', 4100], ['Grep', 3900]], toolCalls: 64000,
  bash: [['git', 6100], ['npm', 4800], ['ls', 2600], ['grep', 2100]], skills: [['frontend-design', 44]], mcp: [['GitHub', 1200]], slash: [['/review', 31]],
  languages: [['TypeScript', 4100], ['React (TSX)', 3700], ['CSS', 1200], ['Markdown', 900], ['Python', 640]],
  filesEdited: 2310, linesWritten: 318000, linesAddedReported: 290000, subagents: 410, webSearches: 820, webFetches: 640,
  projects: [
    { name: 'launch-site', prompts: 1210, tokens: 2100000000, sessions: 64 },
    { name: 'budget-app', prompts: 940, tokens: 1700000000, sessions: 51 },
    { name: 'portfolio', prompts: 610, tokens: 800000000, sessions: 30 },
    { name: 'thesis-notes', prompts: 380, tokens: 410000000, sessions: 22 },
    { name: 'discord-bot', prompts: 290, tokens: 300000000, sessions: 19 },
  ],
  projectCount: 37,
  hours: [40, 22, 9, 3, 1, 0, 2, 12, 60, 140, 210, 260, 240, 280, 300, 310, 270, 220, 190, 230, 280, 320, 260, 150],
  weekdays: [380, 640, 700, 690, 720, 610, 420], months: [0, 210, 280, 300, 340, 380, 360, 420, 480, 560, 640, 520],
  daily, cost: { code: 4820, cowork: 31, total: 4851 }, claudeAi: null,
};
const out = path.join(__dirname, '..', 'examples', 'demo-stats.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(stats, null, 1));
console.log('wrote', out);
