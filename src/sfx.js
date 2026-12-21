// Quiet sound effects for the story, one set per slide, synthesised in code like the soundtrack.
// Each one follows what's on screen: ticks that climb with a number as it counts up, a soft landing when it stops,
// and small sounds for rows, tiles and stickers. Everything is tuned to A major so it sits inside the music.
(function (root) {
'use strict';

const M = typeof module === 'object' && module.exports ? require('./music') : root.WrappedMusic;
const { svf, rng, mtof } = M.tools;
const TAU = Math.PI * 2;

// A major pentatonic from A4: in tune with every chord in the track
const SCALE = [69, 71, 73, 76, 78];
const deg = (i) => SCALE[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);

// how a number counts up: fast, then easing into its landing. The page uses the same curve.
const curve = (x) => (x >= 1 ? 1 : x <= 0 ? 0 : 1 - Math.pow(1 - x, 3));

// tick times for one count-up: close together at first, slowing down as the number settles.
// Small counts only tick when the number really changes.
function ticks(n) {
  const out = [], len = n.land - n.start;
  if (n.steps < 14) {
    for (let k = 1, prev = -1; k < n.steps; k++) { const t = len * (1 - Math.cbrt(1 - k / n.steps)); if (t - prev > 0.05 && t < len - 0.09) { out.push({ t: n.start + t, p: k / n.steps }); prev = t; } }
    return out;
  }
  let t = 0, gap = 0.052;
  while (t < len - 0.09) { out.push({ t: n.start + t, p: curve(t / len) }); t += gap; gap *= 1.085; }
  return out;
}

// cue: { id, nums: [{ start, land, steps }], items: [{ kind, at }] }, all in seconds from the start of the slide
function slideFx(cue, sr = 44100) {
  const rnd = rng(11 + [...cue.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const noise = () => rnd() * 2 - 1;
  const last = Math.max(0.8, ...cue.nums.map((n) => n.land), ...cue.items.map((i) => i.at));
  const N = Math.ceil((last + 1.7) * sr);
  const L = new Float32Array(N), R = new Float32Array(N), send = new Float32Array(N);

  const put = (t, len, gain, pan, wet, fn) => {
    const s = Math.round(t * sr), n = Math.min(Math.round(len * sr), N - s);
    const gl = gain * Math.cos(pan * Math.PI / 2) * Math.SQRT2, gr = gain * Math.sin(pan * Math.PI / 2) * Math.SQRT2;
    for (let j = 0; j < n; j++) { const v = fn(j / sr); L[s + j] += v * gl; R[s + j] += v * gr; send[s + j] += v * gain * wet; }
  };
  const att = (t, a = 0.002) => Math.min(1, t / a);

  // ---------- the instruments ----------
  const tone = (t, f, dec, gain, pan = 0.5, wet = 0.15, bend = 1, bendT = 0.02, h2 = 0.2) => { let p = 0; put(t, dec * 6, gain, pan, wet, (x) => {
    p += TAU * f * (1 + (bend - 1) * Math.exp(-x / bendT)) / sr;
    return (Math.sin(p) + h2 * Math.sin(2 * p) * Math.exp(-x / (dec * 0.4))) * Math.exp(-x / dec) * att(x);
  }); };
  const bell = (t, m, gain, pan = 0.5, dec = 0.45) => { const f = mtof(m); put(t, dec * 3.2, gain, pan, 0.45, (x) =>
    (Math.sin(TAU * f * x + 1.1 * Math.exp(-x / 0.06) * Math.sin(TAU * f * 3.5 * x)) + 0.25 * Math.sin(TAU * f * 2 * x) * Math.exp(-x / 0.12)) * Math.exp(-x / dec) * att(x)); };
  const mallet = (t, m, gain, pan = 0.5) => { const f = mtof(m); put(t, 0.6, gain, pan, 0.25, (x) =>
    (Math.sin(TAU * f * x) * Math.exp(-x / 0.11) + 0.35 * Math.sin(TAU * f * 3.93 * x) * Math.exp(-x / 0.02)) * att(x, 0.0015)); };
  const puff = (t, fc, q, dec, gain, pan = 0.5, wet = 0.15, sweep = 1, a = 0.001) => { const bp = svf(); let j = 0; put(t, dec * 6 + a, gain, pan, wet, (x) => {
    if ((j++ & 15) === 0) bp.set(fc * Math.pow(sweep, Math.min(1, x / (dec * 3 + a))), q, sr);
    bp.run(noise());
    return bp.band * Math.min(1, x / a) * Math.exp(-Math.max(0, x - a) / dec);
  }); };
  const thud = (t, gain, f = 92) => { let p = 0; put(t, 0.5, gain, 0.5, 0.2, (x) => {
    p += TAU * (f + f * 0.9 * Math.exp(-x / 0.03)) / sr;
    return (Math.sin(p) + 0.35 * Math.sin(2 * p)) * Math.exp(-x / 0.1) * att(x);
  }); };
  const pop = (t, i, gain, pan = 0.5) => tone(t, mtof(deg(i)), 0.045, gain, pan, 0.2, 0.55, 0.012, 0.1);
  const wood = (t, f, gain, pan = 0.5) => { tone(t, f, 0.011, gain, pan, 0.25, 1, 0.02, 0.5); puff(t, f * 1.6, 2, 0.004, gain * 0.8, pan); };
  const key = (t, gain, pan) => { puff(t, 3000 + rnd() * 1600, 1.4, 0.006, gain * 1.5, pan, 0.08); tone(t, 210 + rnd() * 60, 0.018, gain * 0.7, pan, 0.05); puff(t + 0.05, 4200, 1.6, 0.004, gain * 0.6, pan, 0.05); };
  const drip = (t, f, gain, pan = 0.5) => { let p = 0; put(t, 0.35, gain, pan, 0.55, (x) => { p += TAU * f * (1 + 0.9 * Math.min(1, x / 0.07)) / sr; return Math.sin(p) * Math.exp(-x / 0.045) * att(x, 0.003); }); };
  const paper = (t, gain, pan = 0.5) => puff(t, 2200 + rnd() * 900, 0.9, 0.02, gain, pan, 0.12, 2.1, 0.012);
  const chord = (t, ms, gain, dec = 0.7) => ms.forEach((m, i) => bell(t + i * 0.012, m, gain, 0.3 + (0.4 * i) / Math.max(1, ms.length - 1), dec));
  const shimmer = (t, n, step, gain, from = 5) => { for (let i = 0; i < n; i++) tone(t + i * step, mtof(deg(from + i)), 0.09, gain * (0.5 + (0.5 * i) / n), 0.25 + (0.5 * i) / n, 0.6); };

  // things on screen arrive a 16th note after their animation starts, which keeps them on the music's grid
  const at = (kind) => cue.items.filter((i) => i.kind === kind).map((i) => i.at + 0.125);
  const main = cue.nums[0];
  const count = (fn) => { if (main) ticks(main).forEach((k, i) => fn(k.t, k.p, i)); };
  const land = (fn) => { if (main) fn(main.land); };

  // ---------- one little sound world per slide ----------
  const SLIDES = {
    // three title blocks, each a step higher
    intro() { at('title').forEach((t, i) => { thud(t, 0.12, 84 + i * 14); mallet(t, deg(i * 2 + 1), 0.075); }); shimmer(1.25, 8, 0.0625, 0.035); },
    // opening Claude: bubbly pops, then the calendar twinkles as it fills in
    sessions() {
      count((t, p, i) => pop(t, 2 + Math.round(p * 9), 0.1 + 0.04 * p, i % 2 ? 0.38 : 0.62));
      land((t) => { bell(t, 81, 0.105); bell(t, 88, 0.05, 0.6); });
      for (let i = 0; i < 16; i++) tone(2.15 + i * 0.075 + rnd() * 0.03, mtof(deg(10 + Math.floor(rnd() * 5))), 0.03, 0.03, 0.15 + 0.045 * i, 0.5);
    },
    // hours: a clock winding down, then a soft chime
    time() {
      count((t, p, i) => wood(t, i % 2 ? 1320 : 1760, 0.15, i % 2 ? 0.4 : 0.6));
      land((t) => { bell(t, 69, 0.13, 0.45, 0.9); bell(t, 76, 0.08, 0.55, 0.9); });
    },
    // prompts: typing, then the typewriter's ding
    prompts() { count((t, p, i) => key(t, 0.15, 0.3 + 0.4 * rnd())); land((t) => bell(t, 88, 0.12, 0.6, 0.6)); at('chip').forEach((t, i) => pop(t, 4 + i * 2, 0.09, 0.3 + i * 0.13)); },
    // tokens: a data stream bouncing left and right, then something heavy
    tokens() {
      count((t, p, i) => tone(t, mtof(deg(3 + Math.round(p * 8) + (i % 3) * 2)), 0.028, 0.085, i % 2 ? 0.2 : 0.8, 0.3, 1, 0.02, 0.5));
      land((t) => { thud(t, 0.26, 78); chord(t, [69, 76, 81, 85], 0.065, 0.8); });
    },
    // words: pages flicking, a book shutting, then spines running along the shelf
    words() {
      count((t) => paper(t, 0.14, 0.35 + 0.3 * rnd()));
      land((t) => { thud(t, 0.2, 120); puff(t, 900, 0.8, 0.03, 0.16); bell(t, 81, 0.07); });
      const books = at('book'); books.filter((_, i) => i % 5 === 0).forEach((t, i, a) => mallet(t, deg(Math.round((i / a.length) * 9)), 0.045, 0.2 + (0.6 * i) / a.length));
    },
    // water: drips, one big plop, and a droplet per tile
    water() {
      count((t, p) => drip(t + rnd() * 0.018, mtof(deg(1 + Math.floor(p * 6 + rnd() * 3))), 0.11, 0.25 + 0.5 * rnd()));
      land((t) => { drip(t, 330, 0.24); drip(t + 0.09, 494, 0.12, 0.62); });
      at('tile').forEach((t, i) => drip(t, mtof(deg(5 + i)), 0.05, 0.3 + i * 0.13));
    },
    // the receipt: printing as it slides up, coins while the total climbs, a small cha-ching
    receipt() {
      for (let t = 0.2; t < 1.3; t += 0.082) { let j = 0; const bp = svf(); bp.set(2500 + rnd() * 500, 2, sr); put(t, 0.05, 0.13, 0.45 + 0.1 * rnd(), 0.05, (x) => { j++; bp.run(noise()); return bp.band * (Math.sin(TAU * 170 * x) > 0 ? 1 : 0.25) * Math.min(1, x / 0.004) * (x < 0.036 ? 1 : Math.exp(-(x - 0.036) / 0.004)); }); }
      count((t, p, i) => { const f = 2637 + 700 * p + (i % 2) * 180; tone(t, f, 0.016, 0.055, 0.35 + 0.3 * rnd(), 0.3, 1, 0.02, 0.6); });
      land((t) => { bell(t, 88, 0.095, 0.42, 0.35); bell(t + 0.095, 93, 0.1, 0.58, 0.6); puff(t, 6500, 1.2, 0.05, 0.05, 0.5, 0.3); });
    },
    // top model: two soft hits with weight, then the line-up steps up
    model() { at('title').forEach((t, i) => { thud(t, 0.2 - i * 0.04, 74 + i * 20); mallet(t, 69 + i * 7, 0.07); }); at('row').forEach((t, i) => mallet(t, deg(3 + i), 0.1, 0.35 + i * 0.1)); },
    // tools: a ratchet click for every row
    tools() { at('row').forEach((t, i) => { for (let k = 0; k < 3; k++) wood(t - 0.07 + k * 0.035, 1900 + k * 260 + i * 60, 0.085, 0.35 + k * 0.1); mallet(t + 0.035, deg(5 - i), 0.075); }); at('tile').forEach((t, i) => pop(t, 5 + i * 2, 0.07)); },
    // code: soft terminal beeps, then a compile-finished chord
    code() {
      count((t, p, i) => { const f = mtof(deg(5 + Math.round(p * 6))), lp = svf(); lp.set(2400, 0.7, sr); put(t, 0.04, 0.06, i % 2 ? 0.42 : 0.58, 0.15, (x) => lp.run((x * f) % 1 < 0.5 ? 1 : -1) * Math.min(1, x / 0.002) * Math.min(1, (0.034 - Math.min(0.034, x)) / 0.006)); });
      land((t) => chord(t, [73, 76, 81], 0.075, 0.5));
      at('row').forEach((t, i) => mallet(t, deg(6 - i), 0.05, 0.35 + i * 0.07));
    },
    projects() { at('row').forEach((t, i) => mallet(t, deg(2 + i), 0.09, 0.3 + i * 0.1)); },
    // your Claude clock: a slow tick, then a note for each weekday bar
    when() {
      for (let i = 0; i < 2; i++) wood(0.5 + i * 0.25, i % 2 ? 1320 : 1760, 0.1, i % 2 ? 0.42 : 0.58);
      at('day').forEach((t, i) => mallet(t, deg(2 + i), 0.075, 0.2 + i * 0.1));
      at('tile').forEach((t, i) => pop(t, 3 + i * 2, 0.06));
    },
    // word of the year: a breath in, then two pops for the quote marks
    vocab() { puff(0.12, 700, 1.1, 0.1, 0.13, 0.5, 0.5, 3.2, 0.3); pop(0.5, 4, 0.12, 0.3); pop(0.625, 7, 0.12, 0.7); at('tile').forEach((t, i) => pop(t, [5, 7, 6, 9, 8][i % 5], 0.115, 0.35 + (i % 2) * 0.3)); },
    // the fine print: a slap per sticker, then six rising notes as the counts land
    little() {
      at('sticker').forEach((t, i) => { puff(t, 1500 + i * 120, 0.9, 0.014, 0.13, i % 2 ? 0.65 : 0.35, 0.2); thud(t, 0.075, 130); });
      cue.nums.forEach((n, i) => { ticks(n).filter((_, k) => k % 2 === 0).forEach((k) => pop(k.t, 6 + i, 0.017, i % 2 ? 0.65 : 0.35)); bell(n.land, deg(3 + i), 0.08, i % 2 ? 0.62 : 0.38, 0.4); });
    },
    // your personality: sparkle up into a chord
    persona() { shimmer(0.1, 12, 0.048, 0.055, 2); chord(1.0, [69, 73, 76, 81, 88], 0.075, 1.0); at('pill').forEach((t, i) => pop(t, 5 + i * 2, 0.09, 0.3 + i * 0.2)); },
    // the share card: a camera shutter
    summary() { puff(0.5, 3400, 1.1, 0.008, 0.26, 0.45, 0.15); wood(0.503, 900, 0.1); puff(0.585, 2300, 1.1, 0.012, 0.22, 0.55, 0.15); wood(0.588, 640, 0.09); chord(1.0, [69, 76, 81, 83], 0.05, 1.1); },
    // a soft swish when you tap to another slide
    tap() { puff(0, 1500, 1.2, 0.045, 0.1, 0.5, 0.3, 2.4, 0.03); },
  };
  if (SLIDES[cue.id]) SLIDES[cue.id]();

  // ---------- a small room, so nothing sounds pasted on ----------
  const room = (out, lens) => {
    const acc = new Float32Array(N);
    for (const l of lens) { const b = new Float32Array(Math.round((l * sr) / 44100)); let j = 0, lp = 0; for (let i = 0; i < N; i++) { const y = b[j]; lp += (y - lp) * 0.55; b[j] = send[i] + lp * 0.72; if (++j >= b.length) j = 0; acc[i] += y; } }
    for (const l of [389, 211]) { const b = new Float32Array(Math.round((l * sr) / 44100)); let j = 0; for (let i = 0; i < N; i++) { const y = b[j], v = acc[i]; b[j] = v + y * 0.5; if (++j >= b.length) j = 0; acc[i] = y - v; } }
    for (let i = 0; i < N; i++) out[i] += acc[i] * 0.11;
  };
  room(L, [1187, 1361, 1523, 1709]); room(R, [1213, 1399, 1559, 1747]);
  const fade = Math.min(N, Math.round(0.15 * sr));
  for (let i = 0; i < fade; i++) { L[N - 1 - i] *= i / fade; R[N - 1 - i] *= i / fade; }
  return { left: L, right: R };
}

// How the music makes room for a slide: it dips a little and goes slightly muffled while the number climbs,
// then opens up as it lands. The water slide goes properly underwater.
function dip(cue) {
  const n = cue.nums[0];
  if (!n || cue.id === 'little') return null;
  return { until: n.land, cutoff: cue.id === 'water' ? 650 : 3600, gain: cue.id === 'water' ? 0.86 : 0.76 };
}
const OPEN = 18000;

// Score a whole video: the soundtrack, the dips and every slide's effects, limited and normalised.
// story: true uses the story's song form (one section per slide) instead of the Reel's.
function scoreVideo(cues, durationsMs, { sr = 44100, story = false, stems = false } = {}) {
  const music = M.scoreFor(durationsMs, sr, story ? { ids: cues.map((c) => c.id), ending: true } : {}), { left: L, right: R } = music, N = L.length;
  const fxL = new Float32Array(N), fxR = new Float32Array(N);
  const gain = new Float32Array(N).fill(1), cut = new Float32Array(Math.ceil(N / 16)).fill(OPEN);
  let start = 0;
  cues.forEach((cue, i) => {
    const s = Math.round(start * sr), fx = slideFx(cue, sr), d = dip(cue);
    for (let j = 0; j < fx.left.length && s + j < N; j++) { fxL[s + j] += fx.left[j]; fxR[s + j] += fx.right[j]; }
    if (d) for (let j = 0, e = Math.min(N - s, Math.round((d.until + 0.05) * sr)); j < e; j++) {
      const t = j / sr, open = Math.pow(Math.min(1, t / d.until), 3); // stays muffled, then opens quickly at the end
      gain[s + j] = 1 - (1 - d.gain) * Math.min(1, t / 0.12) * (1 - open);
      if (((s + j) & 15) === 0) { const x = Math.min(1, t / 0.12) * (1 - open); cut[(s + j) >> 4] = OPEN * Math.pow(d.cutoff / OPEN, x); }
    }
    start += durationsMs[i] / 1000;
  });
  const fl = svf(), fr = svf();
  for (let i = 0; i < N; i++) {
    if ((i & 15) === 0) { fl.set(cut[i >> 4], 0.707, sr); fr.set(cut[i >> 4], 0.707, sr); }
    L[i] = fl.run(L[i]) * gain[i] * 0.68; R[i] = fr.run(R[i]) * gain[i] * 0.68;
  }
  if (stems) return { music: { left: L, right: R, sampleRate: sr }, fx: { left: fxL, right: fxR, sampleRate: sr } };
  let peak = 0;
  for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] + fxL[i]); R[i] = Math.tanh(R[i] + fxR[i]); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  const g = Math.min(1.25, 0.89 / (peak || 1));
  for (let i = 0; i < N; i++) { L[i] *= g; R[i] *= g; }
  return music;
}

const api = { slideFx, scoreVideo, dip, curve, ticks };
if (typeof module === 'object' && module.exports) module.exports = api;
else root.WrappedSfx = api;
})(typeof self !== 'undefined' ? self : this);
