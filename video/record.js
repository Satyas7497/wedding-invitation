// Renders a scene page frame-by-frame with Chrome and encodes an MP4 (with generated music) via ffmpeg.
// Usage: node record.js [scene.html]             -> full video (file name from the scene's VIDEO.out)
//        node record.js [scene.html] --preview   -> still frames at VIDEO.previews into ./preview/
//        node record.js [scene.html] --at 12.5   -> one still frame at t=12.5s into ./preview/
// The scene page must define window.render(t) and
// window.VIDEO = { w, h, duration, melodyStart, bells:[[freq,time],...], previews:[...], out }
const fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');
const puppeteer = require('puppeteer-core'), ffmpeg = require('ffmpeg-static');

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const FPS = 30;
const args = process.argv.slice(2);
const sceneFile = args.find(a => a.endsWith('.html')) || 'scene.html';
const PREVIEW = args.includes('--preview');
const AT = args.includes('--at') ? args[args.indexOf('--at') + 1].split(',').map(Number) : null;

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new',
    args: ['--allow-file-access-from-files', '--hide-scrollbars', '--disable-gpu-vsync'] });
  const page = await browser.newPage();
  await page.goto('file:///' + path.join(__dirname, sceneFile).replace(/\\/g, '/'), { waitUntil: 'networkidle0' });
  const V = await page.evaluate(() => window.VIDEO);
  await page.setViewport({ width: V.w, height: V.h, deviceScaleFactor: 1 });
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); });
  await new Promise(r => setTimeout(r, 400)); // let SVG <image> elements finish loading

  if (PREVIEW || AT) {
    const dir = path.join(__dirname, 'preview'); fs.mkdirSync(dir, { recursive: true });
    for (const t of (AT || V.previews)) {
      await page.evaluate(t => render(t), t);
      await page.screenshot({ path: path.join(dir, `t${String(t).replace('.', '_')}.jpg`), type: 'jpeg', quality: 82 });
    }
    await browser.close(); console.log('preview frames written'); return;
  }

  execFileSync(process.execPath, [path.join(__dirname, 'music.js'), String(V.duration), String(V.melodyStart ?? 3.3),
    JSON.stringify(V.bells || [])], { stdio: 'inherit' });
  const out = path.join(__dirname, V.out || 'video.mp4');
  const ff = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-i', path.join(__dirname, 'music.wav'),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', String(V.crf ?? 20), '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '160k', '-shortest', out], { stdio: ['pipe', 'ignore', 'inherit'] });

  const total = Math.round(V.duration * FPS);
  for (let f = 0; f < total; f++) {
    await page.evaluate(t => render(t), f / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92, optimizeForSpeed: true });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % 300 === 0) console.log(`frame ${f}/${total}`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await browser.close();
  console.log('done ->', out);
})().catch(e => { console.error(e); process.exit(1); });
