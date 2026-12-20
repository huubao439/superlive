// Renders the SuperLive logo assets from the design package's SVG ("Logo · App icon & lockups",
// Direction A · Tally S). Needs playwright-core and Chrome; LOGO_SRC = the extracted package folder
// (for the Space Grotesk font file), OUT = where the PNGs go. Not part of the app build.
//   LOGO_SRC=... OUT=... node scripts/render-logo.js
const { chromium } = require('playwright-core');
const path = require('path');
// Space Grotesk (latin, variable weight) from the package, embedded so setContent pages can use it.
const FONT_B64 = require('fs')
  .readFileSync(
    path.join(
      process.env.LOGO_SRC || path.resolve(__dirname, '../logo-src'),
      'vendor/google-fonts/22.woff2',
    ),
  )
  .toString('base64');
const FONT_CSS = `@font-face{font-family:'Space Grotesk';font-weight:300 700;src:url(data:font/woff2;base64,${FONT_B64}) format('woff2')}`;
const OUT = process.env.OUT || path.join(__dirname, 'out');

// The mark, exactly as in AppIcon.dc.html (stroke/dot grow a little at small sizes, as in "SIZES").
const mark = (size, { stroke = '#FFFFFF', dot = '#FF2D2D', sw = 13, r = 7.5 } = {}) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 100 100"><path d="M66 30 A18 18 0 1 0 50 50 A18 18 0 1 1 34 70" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/><circle cx="77" cy="18" r="${r}" fill="${dot}"/></svg>`;
const word = (px, ls) =>
  `<span style="font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:${px}px;letter-spacing:${ls}px;line-height:1;color:#F5F5F7">super<span style="color:#FF3B3B">live</span></span>`;

const jobs = [
  // iOS / default icon: fills the square, no transparency, iOS rounds the corners.
  { file: 'icon.png', w: 1024, h: 1024, bg: '#111114', body: mark(706) },
  // Splash: stacked lockup on transparent (splash background #0B0B0D).
  {
    file: 'splash-icon.png',
    w: 1024,
    h: 1024,
    bg: 'transparent',
    omitBackground: true,
    body: `<div style="display:flex;flex-direction:column;align-items:center;gap:20px">${mark(440)}${word(196, -7.5)}</div>`,
  },
  // Web favicon: the rounded tile, small-size stroke.
  {
    file: 'favicon.png',
    w: 64,
    h: 64,
    bg: 'transparent',
    omitBackground: true,
    body: `<div style="width:64px;height:64px;border-radius:14px;background:#111114;display:flex;align-items:center;justify-content:center">${mark(46, { sw: 15, r: 9 })}</div>`,
  },
  // Android adaptive icon (kept compiling; Android is on hold): mark inside the 66% safe zone.
  {
    file: 'android-icon-foreground.png',
    w: 1024,
    h: 1024,
    bg: 'transparent',
    omitBackground: true,
    body: mark(560),
  },
  { file: 'android-icon-background.png', w: 1024, h: 1024, bg: '#111114', body: '' },
  {
    file: 'android-icon-monochrome.png',
    w: 1024,
    h: 1024,
    bg: 'transparent',
    omitBackground: true,
    body: mark(560, { dot: '#FFFFFF' }),
  },
  // In-app horizontal lockup for the Home header, @3x of 40 pt high.
  {
    file: 'logo-horizontal.png',
    w: 0,
    h: 120,
    bg: 'transparent',
    omitBackground: true,
    fit: true,
    body: `<div id="fit" style="display:inline-flex;align-items:center;gap:30px;padding:0 4px">${mark(120)}${word(102, -4.2)}</div>`,
  },
];

(async () => {
  const b = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  const page = await b.newPage({ deviceScaleFactor: 1 });
  for (const j of jobs) {
    const html = `<!doctype html><html><head><style>${FONT_CSS}html,body{margin:0;background:${j.bg}}</style></head>
      <body><div id="box" style="${j.fit ? 'display:inline-block' : `width:${j.w}px;height:${j.h}px`};display:flex;align-items:center;justify-content:center;background:${j.bg}">${j.body}</div></body></html>`;
    await page.setViewportSize({ width: Math.max(j.w, 1600), height: Math.max(j.h, 200) });
    await page.setContent(html);
    await page.evaluate(async () => {
      await document.fonts.load("700 40px 'Space Grotesk'");
      await document.fonts.ready;
    });
    await page.waitForTimeout(150);
    const el = page.locator(j.fit ? '#fit' : '#box');
    await el.screenshot({ path: path.join(OUT, j.file), omitBackground: !!j.omitBackground });
    const box = await el.boundingBox();
    console.log(j.file, Math.round(box.width), 'x', Math.round(box.height));
  }
  const fontOk = await page.evaluate(() =>
    [...document.fonts].some((f) => f.family.includes('Space Grotesk') && f.status === 'loaded'),
  );
  console.log('Space Grotesk loaded:', fontOk);
  for (const f of [
    'splash-icon.png',
    'logo-horizontal.png',
    'android-icon-foreground.png',
    'favicon.png',
  ]) {
    const data = require('fs').readFileSync(path.join(OUT, f)).toString('base64');
    await page.setViewportSize({ width: 1100, height: 1100 });
    await page.setContent(
      `<body style="margin:0;background:#0B0B0D;padding:20px"><img src="data:image/png;base64,${data}"></body>`,
    );
    await page.waitForTimeout(100);
    await page.locator('img').screenshot({ path: path.join(OUT, 'preview-' + f) });
  }
  await b.close();
})();
