// Renders card.html into print files for the 23.7 × 18.5 cm folded card (fold at the centre):
//   Satya-weds-Lakshmi-Card-Print.pdf   page 1 = outside (back | front), page 2 = inside
//   Satya-weds-Lakshmi-Card-Outside.jpg 300 DPI, 2799 × 2185 px
//   Satya-weds-Lakshmi-Card-Inside.jpg  300 DPI, 2799 × 2185 px
// Usage: npm install && node render.js
const fs = require('fs'), path = require('path'), puppeteer = require('puppeteer-core');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const DPI = 300, SCALE = DPI / 96;

// mark a JPEG as 300 DPI (JFIF density) so printers read the right physical size
function setJpegDpi(buf, dpi) {
  if (buf.toString('ascii', 6, 11) === 'JFIF\0') { buf[13] = 1; buf.writeUInt16BE(dpi, 14); buf.writeUInt16BE(dpi, 16); }
  return buf;
}

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1000, height: 1600, deviceScaleFactor: SCALE });
  await page.goto('file:///' + path.join(__dirname, 'card.html').replace(/\\/g, '/'), { waitUntil: 'networkidle0' });
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); });

  for (const id of ['outside', 'inside']) {
    const el = await page.$('#' + id);
    const buf = await el.screenshot({ type: 'jpeg', quality: 95 });
    const name = `Satya-weds-Lakshmi-Card-${id[0].toUpperCase() + id.slice(1)}.jpg`;
    fs.writeFileSync(path.join(__dirname, name), setJpegDpi(Buffer.from(buf), DPI));
    console.log('wrote', name);
  }
  await page.addStyleTag({ content: 'html,body{background:none}.sheet+.sheet{margin-top:0}' });
  await page.pdf({ path: path.join(__dirname, 'Satya-weds-Lakshmi-Card-Print.pdf'), width: '237mm', height: '185mm', printBackground: true, preferCSSPageSize: true });
  console.log('wrote Satya-weds-Lakshmi-Card-Print.pdf');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
