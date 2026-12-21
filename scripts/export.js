// Saves the story as PNGs and/or an Instagram-ready MP4 with its soundtrack, using the Chrome already on your computer
// (driven over the DevTools protocol) and ffmpeg. Also saves the share card into the page for its Share button.
// No npm packages needed. Needs Node 22+ for its built-in WebSocket.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execSync } = require('child_process');
const { pathToFileURL } = require('url');

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const mac = ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'].map((n) => `/Applications/${n}.app/Contents/MacOS/${n}`);
  const win = ['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'].flatMap((v) => process.env[v] ? [
    path.join(process.env[v], 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env[v], 'Microsoft', 'Edge', 'Application', 'msedge.exe')] : []);
  for (const p of [...mac, ...win]) if (fs.existsSync(p)) return p;
  for (const bin of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']) {
    try { const p = execSync(`command -v ${bin}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); if (p) return p; } catch {}
  }
  return null;
}

function hasFfmpeg() {
  try { execSync('ffmpeg -version', { stdio: 'ignore' }); return true; } catch { return false; }
}

// --- a tiny DevTools protocol client ---
async function launch(chromePath) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-wrapped-chrome-'));
  const proc = spawn(chromePath, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars', '--mute-audio', '--force-device-scale-factor=1', '--window-size=1080,1920', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('Chrome did not start')), 20000);
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    proc.on('exit', () => reject(new Error('Chrome exited early')));
  });
  const port = new URL(wsUrl).port;
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map(), listeners = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) listeners.get(msg.method).forEach((fn) => fn(msg.params));
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, { resolve, reject });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const once = (method) => new Promise((resolve) => {
    const fn = (p) => { listeners.get(method).splice(listeners.get(method).indexOf(fn), 1); resolve(p); };
    listeners.set(method, [...(listeners.get(method) || []), fn]);
  });
  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + ((r.exceptionDetails.exception || {}).description || ''));
    return r.result.value;
  };
  const close = () => { try { ws.close(); } catch {} proc.kill(); setTimeout(() => fs.rmSync(profile, { recursive: true, force: true }), 500); };
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
  return { send, once, evaluate, close };
}

async function open(page, url) {
  const loaded = page.once('Page.loadEventFired');
  await page.send('Page.navigate', { url });
  await loaded;
  await page.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 300)))');
}

const shot = async (page, format = 'png', quality = 92) => Buffer.from((await page.send('Page.captureScreenshot', { format, quality: format === 'jpeg' ? quality : undefined, captureBeyondViewport: false })).data, 'base64');

// put the share card images (one per colour) into the page, so its Share button can hand them to the share sheet
function embedCards(htmlPath, dataUrls) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const next = html.replace(/window\.CARDS = (?:\/\*__SHARE_CARDS__\*\/null|\[[^\]]*\]);/, () => `window.CARDS = ${JSON.stringify(dataUrls)};`);
  if (next !== html) fs.writeFileSync(htmlPath, next);
}

async function exportSlides({ htmlPath, outDir, png = true, video = false, cut = 'reel', fps = 30, music = null, cards = false }) {
  const onlyCards = !png && !video;
  const chrome = findChrome();
  if (!chrome) {
    console.log(onlyCards ? '  (No Chrome found, so the page\'s Share button will suggest a screenshot instead.)'
      : '\n  Skipping export: no Chrome, Chromium, Edge or Brave found. Set CHROME_PATH to use another one.');
    return;
  }
  if (typeof WebSocket === 'undefined') {
    console.log(onlyCards ? `  (The page's Share button needs Node 22+ to save the card image; you have ${process.version}.)`
      : '\n  Skipping export: it needs Node 22 or newer (you have ' + process.version + ').');
    return;
  }
  const base = pathToFileURL(htmlPath).href;
  const page = await launch(chrome);
  let tmpWav = null;
  try {
    if (png || cards) {
      const dir = path.join(outDir, 'slides');
      await open(page, `${base}?export=1&cut=full`);
      const n = await page.evaluate('window.__count()');
      if (png) {
        fs.mkdirSync(dir, { recursive: true });
        for (let i = 0; i < n; i++) {
          await page.evaluate(`window.__go(${i})`);
          fs.writeFileSync(path.join(dir, `slide-${String(i + 1).padStart(2, '0')}.png`), await shot(page));
          process.stdout.write(`\r  Saving slides  ${i + 1}/${n}`);
        }
      }
      const jpegs = [];
      for (let p = 0; p < 4; p++) {
        await page.evaluate(`window.__palette(${p})`);
        if (png) fs.writeFileSync(path.join(dir, `share-card-${p + 1}.png`), await shot(page));
        if (cards) jpegs.push('data:image/jpeg;base64,' + (await shot(page, 'jpeg', 88)).toString('base64'));
      }
      if (png) console.log(`\n  Saved ${n} slides and 4 share cards to ${dir}`);
      if (cards) embedCards(htmlPath, jpegs);
    }

    if (video) {
      if (!hasFfmpeg()) { console.log('  Skipping video: ffmpeg not found (brew install ffmpeg, or ffmpeg.org).'); return; }
      await open(page, `${base}?record=1&cut=${encodeURIComponent(cut)}`);
      const duration = await page.evaluate('window.__duration()');
      const frames = Math.ceil(duration * fps);
      const mp4 = path.join(outDir, `claude-wrapped-${cut}.mp4`);
      // the built-in soundtrack and sound effects, scored to this video's slides, unless they brought a song or asked for silence
      if (music === null || music === undefined || music === true) {
        const { toWav } = require('../src/music');
        const { scoreVideo } = require('../src/sfx');
        tmpWav = path.join(os.tmpdir(), `claude-wrapped-track-${process.pid}.wav`);
        fs.writeFileSync(tmpWav, toWav(scoreVideo(await page.evaluate('window.__cues()'), await page.evaluate('window.__durs()'), { story: cut !== 'reel' })));
        music = tmpWav;
      }
      const args = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-'];
      if (music) args.push('-i', music, '-af', `afade=t=out:st=${Math.max(0, duration - 2)}:d=2`, '-shortest', '-c:a', 'aac', '-b:a', '192k');
      // Chrome's JPEG frames are full-range BT.601. Convert to limited-range BT.709 and tag it, so phones and Instagram show the true colours.
      args.push('-vf', 'scale=out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
        '-c:v', 'libx264', '-crf', '18', '-preset', 'medium',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
        '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709:range=tv',
        '-movflags', '+faststart', mp4);
      const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'inherit'] });
      const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg failed')))));
      const t0 = Date.now();
      for (let f = 0; f < frames; f++) {
        await page.evaluate(`window.__seek(${(f / fps).toFixed(4)})`);
        const buf = await shot(page, 'jpeg');
        if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
        if (f % 15 === 0 || f === frames - 1) {
          const eta = ((Date.now() - t0) / (f + 1)) * (frames - f - 1) / 1000;
          process.stdout.write(`\r  Rendering video  ${Math.round(((f + 1) / frames) * 100)}%  (${Math.ceil(eta)}s left)   `);
        }
      }
      ff.stdin.end();
      await done;
      console.log(`\n  Saved a ${Math.round(duration)}s video to ${mp4}${tmpWav ? ' (with the built-in soundtrack)' : music ? ' (with your song)' : ''}`);
    }
  } finally {
    page.close();
    if (tmpWav) fs.rmSync(tmpWav, { force: true });
  }
}

module.exports = { exportSlides, findChrome };

// run on its own: node scripts/export.js <path/to/index.html> [--png] [--video] [--cut reel|full] [--music song.mp3 | --no-music]
if (require.main === module) {
  const a = process.argv.slice(2);
  const html = a.find((x) => !x.startsWith('--'));
  if (!html) { console.log('usage: node scripts/export.js <index.html> [--png] [--video] [--cut reel|full] [--music file.mp3 | --no-music]'); process.exit(1); }
  const flag = (f) => a.includes(f);
  const val = (f) => (a.includes(f) ? a[a.indexOf(f) + 1] : null);
  exportSlides({ htmlPath: path.resolve(html), outDir: path.dirname(path.resolve(html)), png: flag('--png') || !flag('--video'), video: flag('--video'), cut: val('--cut') || 'reel', music: flag('--no-music') ? false : val('--music'), cards: true })
    .catch((e) => { console.error(e); process.exit(1); });
}
