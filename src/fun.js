// Turns raw stats into the fun comparisons on the slides.
// Every number here is a rough, back-of-napkin estimate. The assumptions are listed so you can argue with them.
'use strict';

const A = {
  wordsPerToken: 0.75, // common rule of thumb for English text
  wordsPerPage: 500, // a dense printed page
  pageThicknessM: 0.0001, // 0.1 mm office paper
  novelWords: 90000, // a typical novel
  harryPotterWords: 1084170, // all seven books
  wikipediaWords: 4.5e9, // English Wikipedia, roughly
  readingWpm: 238, // average adult silent reading speed

  // Energy: about 0.5 Wh per 1,000 "output-equivalent" tokens. Reading input is cheaper than writing output,
  // and re-reading cached context is cheaper still, so input counts 1/5 and cache reads count 1/50.
  // That lands a typical chat message near the ~0.3 Wh public estimates for one AI prompt.
  whPer1kTokens: 0.5,
  inputWeight: 0.2,
  cacheReadWeight: 0.02,
  waterMlPerWh: 1.8, // average data-centre water use, ~1.8 L per kWh

  bottleMl: 500,
  showerL: 65, // ~8 minutes
  bathtubL: 150,
  phoneChargeWh: 15,
  evMilesPerKwh: 4,
  netflixKwhPerHour: 0.08,
  latteUsd: 5.5,

  lotrExtendedHours: 11.4, // all three extended editions
  nycTokyoHours: 14,
  burjKhalifaM: 828,
  eiffelM: 330,
  apolloLines: 145000, // the Apollo 11 guidance software, as usually quoted
};

function fun(s, opts = {}) {
  const t = s.tokens;
  const visibleOut = Math.max(0, t.output - t.thinking);
  const claudeWords = visibleOut * A.wordsPerToken;
  const thinkingWords = t.thinking * A.wordsPerToken;
  const totalWords = t.total * A.wordsPerToken;
  const pages = totalWords / A.wordsPerPage;
  const stackM = pages * A.pageThicknessM;

  const effective = t.output + A.inputWeight * (t.input + t.cacheWrite) + A.cacheReadWeight * t.cacheRead;
  const wh = (effective / 1000) * A.whPer1kTokens;
  const waterL = (wh * A.waterMlPerWh) / 1000;
  const hours = s.humanMs / 3600000;

  const out = {
    assumptions: A,
    hours,
    days: hours / 24,
    lotr: hours / A.lotrExtendedHours,
    flights: hours / A.nycTokyoHours,
    thinkingHours: s.thinkingMs / 3600000,
    claudeBusyHours: s.claudeBusyMs / 3600000,
    claudeWords,
    thinkingWords,
    harryPotters: claudeWords / A.harryPotterWords,
    novelsByClaude: claudeWords / A.novelWords,
    readingYears: claudeWords / A.readingWpm / 60 / 24 / 365,
    yourNovels: s.promptWords / A.novelWords,
    wikipedias: totalWords / A.wikipediaWords,
    stackM,
    burjKhalifas: stackM / A.burjKhalifaM,
    eiffels: stackM / A.eiffelM,
    kwh: wh / 1000,
    phoneCharges: wh / A.phoneChargeWh,
    evMiles: (wh / 1000) * A.evMilesPerKwh,
    netflixHours: wh / 1000 / A.netflixKwhPerHour,
    waterL,
    bottles: (waterL * 1000) / A.bottleMl,
    showers: waterL / A.showerL,
    bathtubs: waterL / A.bathtubL,
    lattes: s.cost.total / A.latteUsd,
    apollos: s.linesWritten / A.apolloLines,
    promptsPerDay: s.activeDays ? s.prompts / s.activeDays : 0,
  };
  if (opts.planPrice) {
    const months = monthsSpanned(s);
    out.plan = { price: opts.planPrice, months, paid: opts.planPrice * months, multiple: s.cost.total / (opts.planPrice * months) };
  }
  out.persona = persona(s);
  return out;
}

function monthsSpanned(s) {
  if (!s.range.first) return 1;
  const a = new Date(s.range.first), b = new Date(s.range.last);
  return Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1);
}

// A Wrapped-style personality from when you work and what you have Claude do.
function persona(s) {
  const h = s.hours;
  const sum = (a, b) => { let n = 0; for (let i = a; i !== b; i = (i + 1) % 24) n += h[i]; return n; };
  const blocks = [
    { key: 'Sunrise', n: sum(5, 12), line: 'You get your best work in before lunch.' },
    { key: 'Daylight', n: sum(12, 17), line: 'Your peak hours are the middle of the day.' },
    { key: 'Golden Hour', n: sum(17, 22), line: 'You come alive after the workday ends.' },
    { key: 'Midnight', n: sum(22, 5), line: 'Your best ideas show up after dark.' },
  ].sort((a, b) => b.n - a.n);
  const time = blocks[0];

  const tools = Object.fromEntries(s.tools);
  const g = (...names) => names.reduce((a, n) => a + (tools[n] || 0), 0);
  const total = s.toolCalls || 1;
  const roles = [
    { key: 'Orchestrator', score: g('Connectors', 'Agent', 'Task') / total, line: 'You don\'t just chat with Claude. You hand it the keys: apps, browsers, whole workflows.' },
    { key: 'Terminal Wizard', score: g('Bash') / total * 0.9, line: 'You let Claude loose in the terminal and it runs the show.' },
    { key: 'Builder', score: g('Edit', 'Write', 'MultiEdit', 'NotebookEdit') / total * 2.2, line: 'You ship. File after file, edit after edit.' },
    { key: 'Researcher', score: g('WebSearch', 'WebFetch', 'Read', 'Grep', 'Glob') / total * 1.1, line: 'You read before you build. Claude is your research desk.' },
  ];
  if (s.prompts && s.toolCalls / s.prompts < 2) roles.push({ key: 'Philosopher', score: 1, line: 'For you, Claude is a thinking partner first.' });
  roles.sort((a, b) => b.score - a.score);
  const role = roles[0];

  const traits = [];
  if (s.fun.please / Math.max(1, s.prompts) > 0.15) traits.push('Polite to a fault');
  if (s.images / Math.max(1, s.prompts) > 0.2) traits.push('Visual thinker');
  if (s.longestStreak.days >= 14) traits.push('Unbreakable streak');
  if (s.subagents >= 50) traits.push('Delegates like a CEO');
  if (s.interruptions >= 20) traits.push('Not afraid to hit stop');
  if (s.questions / Math.max(1, s.prompts) > 0.3) traits.push('Endlessly curious');
  if (s.fun.swears >= 25) traits.push('Colourful vocabulary');
  if (s.webSearches >= 200) traits.push('Fact checker');
  if (s.promptWords / Math.max(1, s.prompts) > 120) traits.push('Writes essays, not prompts');
  if (s.fun.also / Math.max(1, s.prompts) > 0.12) traits.push('"Also…" energy');
  if (!traits.length) traits.push('Quietly consistent');

  return { title: `The ${time.key} ${role.key}`, time: time.key, role: role.key, timeLine: time.line, roleLine: role.line, traits: traits.slice(0, 3) };
}

module.exports = { fun, ASSUMPTIONS: A };
