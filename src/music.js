// The Claude Wrapped soundtrack: an original 120 BPM synth-pop track, synthesised from scratch in code.
// No samples and nothing licensed, so it is safe to post anywhere. The same file runs in Node (to score the
// video) and in the browser (to play under the story), so both sound the same.
(function (root) {
'use strict';

const BPM = 120, BEAT = 60 / BPM, BAR = BEAT * 4, STEP = BEAT / 4;
const TAU = Math.PI * 2;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// A major, built around F#m – D – A – E (vi–IV–I–V)
const CHORDS = {
  Fsm: { root: 42, pad: [57, 61, 66], arp: [66, 69, 73, 78] },
  D:   { root: 38, pad: [57, 62, 66], arp: [66, 69, 74, 78] },
  A:   { root: 45, pad: [57, 61, 64], arp: [64, 69, 73, 76] },
  E:   { root: 40, pad: [56, 59, 64], arp: [64, 68, 71, 76] },
};
const ARP = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3];
// the hook in the last chorus: [8th-note position, midi note] per chord
const HOOK = {
  Fsm: [[0, 73], [3, 71], [4, 69], [6, 66]],
  D:   [[0, 69], [3, 66], [4, 69], [6, 71]],
  A:   [[0, 73], [2, 76], [4, 73], [6, 71], [7, 69]],
  E:   [[0, 71], [3, 68], [4, 71]],
};

// Song form for any length: intro, groove, full, breakdown, build, final drop, outro.
// For the 26-bar Reel the breakdown sits under "The fine print" and the drop lands on your personality.
function plan(nBars) {
  nBars = Math.max(8, nBars);
  const cyc = ['Fsm', 'D', 'A', 'E'];
  const outro = nBars - 1, drop = outro - 4, build = drop - 1, brk = build - 2;
  const bars = [];
  for (let b = 0; b < nBars; b++) {
    let sec, chord;
    if (b < 2) { sec = 'intro'; chord = b === 0 ? 'A' : 'E'; }
    else if (b === outro) { sec = 'outro'; chord = 'A'; }
    else if (b >= drop) { sec = 'drop'; chord = cyc[(b - drop) % 4]; }
    else if (b === build) { sec = 'build'; chord = 'E'; }
    else if (b >= brk) { sec = 'break'; chord = b === brk ? 'D' : 'A'; }
    else { sec = b < 6 ? 'groove' : 'full'; chord = cyc[(b - 2) % 4]; }
    const alt = sec === 'full' && Math.floor((b - 6) / 8) % 2 === 1;
    bars.push({ sec, chord, alt, drums: DRUMS.has(sec), crash: sec === 'full' && (b - 6) % 8 === 0 });
  }
  return bars;
}

// The story's song form: every slide gets its own section, so the music changes with what's on screen
// and the page can jump to the right bar when you tap. "+" is the busier version of a section.
const DRUMS = new Set(['groove', 'full', 'drop']);
const SECTION = {
  intro: 'intro', sessions: 'groove', time: 'groove', prompts: 'full', tokens: 'full+', words: 'full', water: 'break', receipt: 'groove',
  model: 'full+', tools: 'full', code: 'full+', projects: 'groove', when: 'groove', vocab: 'full', little: 'break', persona: 'drop', summary: 'full',
};
function storyForm(ids, durationsMs, ending = false) {
  const cyc = ['Fsm', 'D', 'A', 'E'], bars = [];
  ids.forEach((id, i) => {
    const n = Math.max(1, Math.round(durationsMs[i] / 1000 / BAR)), want = SECTION[id] || 'groove';
    for (let k = 0; k < n; k++) {
      let sec = want.replace('+', ''), chord = cyc[k % 4];
      if (sec === 'intro') chord = k === n - 1 ? 'E' : k % 2 ? 'D' : 'A';
      else if (id === 'little') { if (k === n - 1) { sec = 'build'; chord = 'E'; } else chord = k % 2 ? 'A' : 'D'; }
      else if (ending && i === ids.length - 1 && k === n - 1) { sec = 'outro'; chord = 'A'; }
      const prev = bars[bars.length - 1];
      bars.push({ sec, chord, alt: want.endsWith('+'), drums: DRUMS.has(sec), crash: sec === 'full' && !!prev && prev.sec !== 'full' });
    }
  });
  return bars;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Andrew Simper's state-variable filter
function svf() {
  let ic1 = 0, ic2 = 0, g = 0, k = 1, a1 = 0, a2 = 0, a3 = 0, lastF = -1, lastQ = -1;
  const f = {
    low: 0, band: 0, high: 0,
    set(fc, q, sr) {
      if (fc === lastF && q === lastQ) return;
      lastF = fc; lastQ = q;
      g = Math.tan(Math.PI * Math.min(fc, sr * 0.45) / sr); k = 1 / q;
      a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
    },
    run(x) {
      const v3 = x - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
      f.low = v2; f.band = v1; f.high = x - k * v1 - v2;
      return v2;
    },
  };
  return f;
}

const blep = (t, dt) => {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
};

// Render the track. seconds: output length. offset: how far into the music the output starts
// (the Reel uses 0.4 so the first drop lands on the first slide change). cuts: slide changes, in output seconds.
// form: the bars to play (see storyForm); without one, plan() fits a song to the length. loop: [from, to] in seconds.
function* renderSteps({ seconds, sampleRate = 44100, offset = 0, cuts = [], seed = 7, form = null, loop = null } = {}) {
  const sr = sampleRate, N = Math.ceil(seconds * sr), o = Math.round(offset * sr);
  const bars = form || plan(Math.ceil((seconds + offset) / BAR));
  const introBars = Math.max(1, bars.findIndex((B) => B.sec !== 'intro'));
  const barAt = (tm) => bars[Math.max(0, Math.min(bars.length - 1, Math.floor(tm / BAR)))];
  const L = new Float32Array(N), R = new Float32Array(N), verb = new Float32Array(N), dly = new Float32Array(N);
  const rnd = rng(seed);
  const noise = () => rnd() * 2 - 1;

  // write a mono event into the mix. fn(t) returns a sample for t seconds after the event starts
  const event = (tm, len, fn, { gain = 1, pan = 0.5, send = 0, echo = 0 } = {}) => {
    const start = Math.round(tm * sr) - o, n = Math.round(len * sr);
    const gl = gain * Math.cos(pan * Math.PI / 2) * Math.SQRT2, gr = gain * Math.sin(pan * Math.PI / 2) * Math.SQRT2;
    for (let j = 0; j < n; j++) {
      const v = fn(j / sr);
      const i = start + j;
      if (i < 0) continue;
      if (i >= N) break;
      L[i] += v * gl; R[i] += v * gr;
      if (send) verb[i] += v * gain * send;
      if (echo) dly[i] += v * gain * echo;
    }
  };
  // synthesise a one-shot once, then reuse it
  const bake = (len, fn) => { const n = Math.round(len * sr), buf = new Float32Array(n); for (let j = 0; j < n; j++) buf[j] = fn(j / sr); return buf; };
  const play = (buf, tm, { gain = 1, pan = 0.5, send = 0, echo = 0 } = {}) => {
    const start = Math.round(tm * sr) - o;
    const gl = gain * Math.cos(pan * Math.PI / 2) * Math.SQRT2, gr = gain * Math.sin(pan * Math.PI / 2) * Math.SQRT2;
    const j0 = Math.max(0, -start), j1 = Math.min(buf.length, N - start);
    for (let j = j0; j < j1; j++) {
      const v = buf[j], i = start + j;
      L[i] += v * gl; R[i] += v * gr;
      if (send) verb[i] += v * gain * send;
      if (echo) dly[i] += v * gain * echo;
    }
  };
  const variants = (n, make) => Array.from({ length: n }, make);
  let vi = 0;
  const pick = (arr) => arr[vi++ % arr.length];

  // ---------- drums ----------
  const KICK = (() => { let ph = 0; return bake(0.42, (t) => {
    const f = 52 + 140 * Math.exp(-t / 0.026);
    ph += TAU * f / sr;
    const v = Math.sin(ph) * Math.exp(-t / 0.17) * Math.min(1, t / 0.0015) + noise() * Math.exp(-t / 0.003) * 0.35;
    return Math.tanh(v * 2.2) * 0.42;
  }); })();
  const CLAPS = variants(3, () => { const bp = svf(); bp.set(1350, 1.1, sr); return bake(0.42, (t) => {
    let e = 0;
    for (const d of [0, 0.010, 0.021]) if (t >= d) e = Math.max(e, Math.exp(-(t - d) / 0.0045));
    if (t >= 0.021) e = Math.max(e, 0.75 * Math.exp(-(t - 0.021) / 0.12));
    bp.run(noise()); return bp.band * e * 1.5;
  }); });
  const HATS = variants(4, () => { const hp = svf(); hp.set(8500, 0.8, sr); return bake(0.07, (t) => { hp.run(noise()); return hp.high * Math.exp(-t / 0.03); }); });
  const OPENS = variants(2, () => { const hp = svf(); hp.set(7000, 0.8, sr); return bake(0.32, (t) => { hp.run(noise()); return hp.high * Math.exp(-t / 0.17); }); });
  const SNARES = variants(3, () => { const bp = svf(); bp.set(3200, 0.7, sr); let ph = 0; return bake(0.3, (t) => {
    ph += TAU * 190 / sr; bp.run(noise());
    return Math.sin(ph) * Math.exp(-t / 0.05) * 0.6 + bp.band * 1.4 * Math.exp(-t / 0.11);
  }); });
  const BELLS = {};
  const bellBuf = (midi) => BELLS[midi] || (BELLS[midi] = (() => { const f = mtof(midi); let p = 0; return bake(1.2, (t) => {
    p += TAU * f / sr;
    const v = Math.sin(p) + 0.45 * Math.sin(2 * p) * Math.exp(-t / 0.25) + 0.18 * Math.sin(3.01 * p) * Math.exp(-t / 0.12);
    return v * Math.exp(-t / 0.55) * Math.min(1, t / 0.003);
  }); })());

  const kick = (tm, amp = 1) => play(KICK, tm, { gain: amp });
  const clap = (tm, amp = 1) => play(pick(CLAPS), tm, { gain: 0.36 * amp, send: 0.35 });
  const hat = (tm, open, amp = 1, pan = 0.6) => play(open ? pick(OPENS) : pick(HATS), tm, { gain: 0.16 * amp, pan, send: open ? 0.1 : 0 });
  const snare = (tm, amp = 1) => play(pick(SNARES), tm, { gain: 0.32 * amp, send: 0.25 });
  const bell = (tm, midi, amp = 1) => play(bellBuf(midi), tm, { gain: 0.085 * amp, pan: 0.45, send: 0.3, echo: 0.35 });
  const crash = (tm, amp = 1) => { const hl = svf(), hr = svf(); hl.set(4200, 0.7, sr); hr.set(4600, 0.7, sr);
    const start = Math.round(tm * sr) - o, n = Math.round(2.6 * sr);
    for (let j = 0; j < n; j++) {
      const i = start + j; if (i >= N) break;
      hl.run(noise()); hr.run(noise());
      if (i < 0) continue;
      const e = Math.exp(-j / sr / 0.85) * Math.min(1, j / sr / 0.004) * 0.1 * amp;
      L[i] += hl.high * e; R[i] += hr.high * e; verb[i] += (hl.high + hr.high) * e * 0.2;
    }
  };
  const boom = (tm) => { let ph = 0; event(tm, 1.6, (t) => {
    ph += TAU * (36 + 30 * Math.exp(-t / 0.12)) / sr;
    return Math.sin(ph) * Math.exp(-t / 0.6) * Math.min(1, t / 0.003);
  }, { gain: 0.3 }); };
  // rising noise sweep, ending at tm + len
  const riser = (tm, len, amp = 1) => { const bp = svf(); let j = 0; event(tm, len, (t) => {
    const x = t / len;
    if ((j++ & 7) === 0) bp.set(350 * Math.pow(22, x), 2.2, sr);
    bp.run(noise());
    return bp.band * x * x * amp;
  }, { gain: 0.32, send: 0.5 }); };
  // short swish into a slide change
  const whoosh = (tc) => { const bp = svf(); const len = 0.42; let j = 0; event(tc - 0.34, len, (t) => {
    const x = t / len;
    if ((j++ & 7) === 0) bp.set(700 * Math.pow(9, x), 1.4, sr);
    bp.run(noise());
    const e = t < 0.34 ? Math.pow(Math.sin((t / 0.34) * Math.PI / 2), 2) : Math.exp(-(t - 0.34) / 0.03);
    return bp.band * e;
  }, { gain: 0.11, pan: 0.5, send: 0.4 }); };

  // ---------- schedule events ----------
  const lastIdx = bars.length - 1;
  for (let b = 0; b <= lastIdx; b++) {
    const B = bars[b], t0 = b * BAR, next = bars[b + 1];
    if (B.drums) {
      for (let q = 0; q < 4; q++) kick(t0 + q * BEAT);
      clap(t0 + BEAT); clap(t0 + 3 * BEAT);
      const busy = B.sec === 'drop' || B.alt;
      for (let s = 0; s < 16; s++) {
        const ts = t0 + s * STEP;
        if (s % 4 === 2) hat(ts, B.sec !== 'groove', 1, 0.62);
        else if (busy || s % 2 === 0) hat(ts, false, s % 2 ? 0.45 : 0.7, 0.4);
      }
      if (B.sec === 'drop') { const hook = HOOK[B.chord]; for (const [pos, m] of hook) bell(t0 + pos * BEAT / 2, m); }
      if (next && next.sec !== B.sec && next.sec !== 'outro') for (let s = 12; s < 16; s++) snare(t0 + s * STEP, 0.35 + (s - 12) * 0.15);
    }
    if (B.sec === 'intro' && b === introBars - 1) { for (let s = 0; s < 8; s++) hat(t0 + s * BEAT / 2, false, 0.25 + s * 0.08, 0.55); riser(t0, BAR, 0.9); }
    if (B.sec === 'build') {
      for (let s = 0; s < 16; s++) { if (s >= 15) break; if (s < 8 && s % 2) continue; snare(t0 + s * STEP, 0.25 + 0.6 * (s / 15)); }
      riser(t0, BAR * 0.94, 1.1);
    }
    if (B.sec === 'outro') kick(t0, 0.9);
    const prev = bars[b - 1];
    if (b > 0 && (B.sec === 'groove' || B.sec === 'drop') && prev.sec !== B.sec) { crash(t0, 1); boom(t0); }
    else if (B.crash) crash(t0, 0.7);
    yield;
  }
  for (const c of cuts) {
    const tm = c + offset, B = barAt(tm), onBar = Math.abs(tm / BAR - Math.round(tm / BAR)) < 0.01;
    const prevSec = barAt(tm - 0.01).sec;
    if (!(onBar && B.sec !== prevSec)) whoosh(tm);
  }

  // ---------- sidechain pump from the kick ----------
  const duck = (tm) => {
    const B = barAt(tm);
    if (!B.drums && B.sec !== 'outro') return 1;
    const dt = tm - Math.floor(tm / BEAT) * BEAT;
    if (B.sec === 'outro' && tm - Math.floor(tm / BAR) * BAR >= BEAT) return 1;
    const x = 1 - Math.min(1, dt / 0.3);
    return 1 - 0.62 * x * x;
  };

  // ---------- pad, bass and arp, in one pass ----------
  const DET = [-0.0085, -0.0035, 0, 0.0035, 0.0085];
  const FREQ = {};
  for (const k in CHORDS) {
    const C = CHORDS[k];
    FREQ[k] = { pad: C.pad.map(mtof), root: mtof(C.root), root8: mtof(C.root + 12), arp: C.arp.map(mtof), arp8: C.arp.map((m) => mtof(m + 12)) };
  }
  const padPh = new Float64Array(15).map(() => rnd());
  const padInc = new Float64Array(15);
  const padL = svf(), padR = svf(), bassF = svf(), arpF = svf();
  const st = { bassPh: 0, subPh: 0, arpPh: 0, arpPh2: 0, bassAmp: 0, arpAmp: 0, padAmp: 0, curChord: '' };
  const smooth = 1 - Math.exp(-1 / (0.0015 * sr));
  const mainChunk = (i0, i1) => {
  let { bassPh, subPh, arpPh, arpPh2, bassAmp, arpAmp, padAmp, curChord } = st;
  for (let i = i0; i < i1; i++) {
    const tm = (i + o) / sr;
    const b = Math.min(lastIdx, Math.floor(tm / BAR)), B = bars[b], F = FREQ[B.chord];
    const tb = tm - b * BAR, xb = tb / BAR;
    const d = duck(tm);
    const ctl = (i & 7) === 0; // filter coefficients update every 8 samples

    if (B.chord !== curChord) {
      curChord = B.chord;
      for (let n = 0; n < 3; n++) for (let v = 0; v < 5; v++) padInc[n * 5 + v] = (F.pad[n] * (1 + DET[v])) / sr;
    }
    if (ctl) {
      let cutoff;
      switch (B.sec) {
        case 'intro': cutoff = 320 * Math.pow(9, (b + xb) / introBars); break;
        case 'groove': cutoff = 2400; break;
        case 'full': cutoff = B.alt ? 3600 : 3000; break;
        case 'break': cutoff = 1500 + 700 * xb; break;
        case 'build': cutoff = 1000 * Math.pow(5, xb); break;
        case 'drop': cutoff = 4200; break;
        default: cutoff = 300 + 2500 * Math.exp(-tb / 1.2);
      }
      padL.set(cutoff, 0.8, sr); padR.set(cutoff, 0.8, sr);
    }
    // pad: five detuned saws per note, pumped by the kick
    const legato = B.sec === 'break' || B.sec === 'intro' || B.sec === 'outro';
    const padTarget = Math.min(1, tb / 0.05) * (legato ? 1 : Math.min(1, (BAR - tb) / 0.04 + 0.25));
    padAmp += (padTarget - padAmp) * smooth;
    let pl = 0, pr = 0;
    for (let k = 0; k < 15; k++) {
      const dt = padInc[k];
      let p = padPh[k] + dt; if (p >= 1) p -= 1; padPh[k] = p;
      const s = 2 * p - 1 - blep(p, dt), v = k % 5;
      if (v === 2) { pl += s * 0.7; pr += s * 0.7; } else if (v & 1) pl += s; else pr += s;
    }
    const padGain = (B.sec === 'break' ? 0.075 : 0.062) * padAmp * d;
    const pL = padL.run(pl) * padGain, pR = padR.run(pr) * padGain;

    // bass: rolling 8ths, octave pops in the drop
    let bass = 0;
    const bassOn = B.drums;
    const st8 = Math.floor(tb / (BEAT / 2)), t8 = tb - st8 * BEAT / 2;
    const bTarget = bassOn ? Math.min(1, t8 / 0.004) * (t8 < 0.2 ? 1 : Math.max(0, 1 - (t8 - 0.2) / 0.03)) : 0;
    bassAmp += (bTarget - bassAmp) * smooth;
    if (bassAmp > 1e-4 || bassOn) {
      const f = B.sec === 'drop' && st8 % 2 ? F.root8 : F.root, dt = f / sr;
      bassPh += dt; if (bassPh >= 1) bassPh -= 1;
      subPh += dt; if (subPh >= 1) subPh -= 1;
      const saw = 2 * bassPh - 1 - blep(bassPh, dt);
      if (ctl) bassF.set(260 + 1400 * Math.exp(-t8 / 0.08), 1.1, sr);
      bass = (bassF.run(saw) * 0.8 + Math.sin(TAU * subPh) * 0.5) * bassAmp * d * 0.4;
    }

    // arp: 16th-note pluck over the chord
    let arp = 0;
    const arpOn = B.sec === 'full' || B.sec === 'drop' || B.sec === 'break' || B.sec === 'build';
    const s16 = Math.floor(tb / STEP), ts = tb - s16 * STEP;
    const aTarget = arpOn ? Math.min(1, ts / 0.002) * Math.exp(-ts / 0.15) : 0;
    arpAmp += (aTarget - arpAmp) * smooth;
    if (arpAmp > 1e-4 || arpOn) {
      const f = (B.alt || B.sec === 'drop' ? F.arp8 : F.arp)[ARP[s16 % 16]], dt = f / sr;
      arpPh += dt; if (arpPh >= 1) arpPh -= 1;
      arpPh2 += dt * 1.004; if (arpPh2 >= 1) arpPh2 -= 1;
      const sq = (arpPh < 0.5 ? 1 : -1) * 0.6 + (2 * arpPh2 - 1 - blep(arpPh2, dt)) * 0.5;
      if (ctl) {
        const dim = B.sec === 'break' ? 0.6 : B.sec === 'build' ? 0.45 + 0.55 * xb : 1;
        arpF.set((500 + 3800 * Math.exp(-ts / 0.05)) * dim, 1.3, sr);
      }
      arp = arpF.run(sq) * arpAmp * (B.sec === 'break' ? 0.16 : 0.12);
    }

    L[i] += pL + bass + arp * 0.8; R[i] += pR + bass + arp * 1.1;
    verb[i] += (pL + pR) * 0.22 + arp * 0.3;
    dly[i] += arp * 0.45;
  }
  Object.assign(st, { bassPh, subPh, arpPh, arpPh2, bassAmp, arpAmp, padAmp, curChord });
  };
  for (let i = 0; i < N; i += 8192) { mainChunk(i, Math.min(N, i + 8192)); yield; }

  // ---------- ping-pong delay (dotted 8th) ----------
  ((D) => {
    const bl = new Float32Array(D), br = new Float32Array(D);
    let lpL = 0, lpR = 0, j = 0;
    for (let i = 0; i < N; i++) {
      const oL = bl[j], oR = br[j];
      lpL += (dly[i] + oR * 0.42 - lpL) * 0.35; lpR += (oL * 0.42 - lpR) * 0.35;
      bl[j] = lpL; br[j] = lpR;
      if (++j >= D) j = 0;
      L[i] += oL * 0.55; R[i] += oR * 0.55; verb[i] += (oL + oR) * 0.1;
    }
  })(Math.round(3 * STEP * sr));
  yield;

  // ---------- reverb (Freeverb-style), one tight loop per filter ----------
  {
    const scale = sr / 44100, pre = Math.round(0.018 * sr);
    const x = verb; // pre-delay in place
    for (let i = N - 1; i >= 0; i--) x[i] = i >= pre ? x[i - pre] * 0.03 : 0;
    const fb = 0.84, damp = 0.3;
    const combPass = (len, acc) => {
      const buf = new Float32Array(Math.round(len * scale)), n = buf.length;
      let j = 0, f = 0;
      for (let i = 0; i < N; i++) {
        const y = buf[j]; f = y * (1 - damp) + f * damp; buf[j] = x[i] + f * fb;
        if (++j >= n) j = 0;
        acc[i] += y;
      }
    };
    const allPass = (len, acc) => {
      const buf = new Float32Array(Math.round(len * scale)), n = buf.length;
      let j = 0;
      for (let i = 0; i < N; i++) {
        const y = buf[j], v = acc[i]; buf[j] = v + y * 0.5;
        if (++j >= n) j = 0;
        acc[i] = y - v;
      }
    };
    const addInto = (out, acc) => { for (let i = 0; i < N; i++) out[i] += acc[i]; };
    const acc = dly; // the delay send is finished with, so reuse its memory
    const side = function* (combs, alls, out) {
      acc.fill(0);
      for (const len of combs) { combPass(len, acc); yield; }
      for (const len of alls) { allPass(len, acc); yield; }
      addInto(out, acc);
    };
    yield* side([1116, 1188, 1277, 1356, 1422, 1491], [556, 441, 341, 225], L);
    yield* side([1139, 1211, 1300, 1379, 1445, 1514], [579, 464, 364, 248], R);
  }
  yield;

  // ---------- master: gentle saturation, then normalise to -1 dBFS ----------
  const sat = (buf) => { let pk = 0; for (let i = 0; i < N; i++) { const v = Math.tanh(buf[i] * 1.25); buf[i] = v; const a = v < 0 ? -v : v; if (a > pk) pk = a; } return pk; };
  const peakL = sat(L); yield;
  const peak = Math.max(peakL, sat(R));
  const norm = peak > 0 ? 0.89 / peak : 1;
  const scaleBuf = (buf) => { for (let i = 0; i < N; i++) buf[i] *= norm; };
  scaleBuf(L); scaleBuf(R);
  // blend the end of the loop into the moment before it starts, so it comes round without a click
  if (loop) {
    const from = Math.round(loop[0] * sr), to = Math.min(N, Math.round(loop[1] * sr)), n = Math.min(from, Math.round(0.04 * sr));
    for (let k = 1; k <= n; k++) { const x = k / n; for (const buf of [L, R]) buf[to - k] = buf[to - k] * x + buf[from - k] * (1 - x); }
  }
  return { left: L, right: R, sampleRate: sr, bars: bars.length, loopStart: Math.max(0, 2 * BAR - offset), loopEnd: Math.max(0, (bars.length - 1) * BAR - offset) };
}

// Render in one go (Node).
function render(opts) {
  const it = renderSteps(opts);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

// Render in small slices so the page stays smooth (browser). Resolves with the result.
function renderAsync(opts, sliceMs = 8) {
  const it = renderSteps(opts);
  return new Promise((resolve, reject) => {
    const step = () => {
      try {
        const end = Date.now() + sliceMs;
        for (;;) { const r = it.next(); if (r.done) return resolve(r.value); if (Date.now() >= end) break; }
        setTimeout(step, 0);
      } catch (e) { reject(e); }
    };
    step();
  });
}

// 16-bit stereo WAV, for ffmpeg
function toWav({ left, right, sampleRate }) {
  const n = left.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0, p = 44; i < n; i++, p += 4) {
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(left[i] * 32767))), p);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(right[i] * 32767))), p + 2);
  }
  return buf;
}

// Score a video: line the first drop up with the first slide change, and swish into every cut.
// With slide ids it uses the story's song form instead: sections per slide, looping on the last one unless it's a video.
function scoreOptions(durationsMs, sampleRate = 44100, { ids = null, ending = false } = {}) {
  const seconds = durationsMs.reduce((a, b) => a + b, 0) / 1000;
  const first = (durationsMs[0] || 0) / 1000;
  const offset = (((2 * BAR - first) % BAR) + BAR) % BAR;
  const cuts = [];
  let acc = 0;
  for (let i = 0; i < durationsMs.length - 1; i++) { acc += durationsMs[i] / 1000; cuts.push(acc); }
  if (!ids) return { seconds, sampleRate, offset, cuts };
  return { seconds, sampleRate, offset: 0, cuts, form: storyForm(ids, durationsMs, ending), loop: ending ? null : [acc, seconds] };
}
const scoreFor = (durationsMs, sampleRate, opts) => render(scoreOptions(durationsMs, sampleRate, opts));

const api = { render, renderAsync, toWav, scoreFor, scoreOptions, plan, storyForm, BPM, tools: { svf, rng, mtof } };
if (typeof module === 'object' && module.exports) module.exports = api;
else root.WrappedMusic = api;
})(typeof self !== 'undefined' ? self : this);
