// Shared by the portal walkthroughs: the browser, a fake cursor and a caption bar (in the product's own colour), pacing,
// scrolling and the chapter marks the encoder turns into the site's chapter list.
import { chromium } from 'playwright-core';
import fs from 'fs';

export async function startRecording({ name, accent }) {
  const W = 1600, H = 1000;
  const SHOTS = process.env.SHOTS === '1';
  const REC_DIR = `/tmp/${name}-demo-rec`;
  const SHOT_DIR = `/tmp/${name}-shots`;
  const BASE = process.env.BASE ?? 'http://127.0.0.1:5174';
  const GREEN = accent;

  if (SHOTS) { fs.rmSync(SHOT_DIR, { recursive: true, force: true }); fs.mkdirSync(SHOT_DIR, { recursive: true }); }
  if (!SHOTS) fs.rmSync(REC_DIR, { recursive: true, force: true });

  const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium' });
  const ctx = await browser.newContext({
    viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: 'dark', timezoneId: process.env.TZ_ID ?? 'America/Vancouver', locale: 'en-US',
    ...(SHOTS ? {} : { recordVideo: { dir: REC_DIR, size: { width: W, height: H } } }),
  });
  const page = await ctx.newPage();
  const V0 = Date.now();
  let T0 = Date.now();
  const marks = [];
  const chapters = [];
  const errs = new Set();
  page.on('pageerror', e => errs.add(e.message.slice(0, 200)));
  page.on('console', m => { if (m.type() === 'error' && !/404|findDOMNode/.test(m.text())) errs.add('console: ' + m.text().slice(0, 200)); });

  // Overlay: a fake cursor and a caption bar, both kept across page loads.
  await ctx.addInitScript(green => {
    window.addEventListener('DOMContentLoaded', () => {
      const c = document.createElement('div');
      c.id = '__cursor';
      c.style.cssText = 'position:fixed;left:-40px;top:-40px;width:22px;height:22px;z-index:2147483647;pointer-events:none;transition:transform .12s;';
      c.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2 L3 18 L7.5 13.8 L10.5 20 L13 19 L10.2 12.8 L16 12.8 Z" fill="#fff" stroke="#0B0D10" stroke-width="1.4" stroke-linejoin="round"/></svg>';
      document.body.appendChild(c);
      const pos = sessionStorage.getItem('__cur');
      if (pos) { const [x, y] = pos.split(',').map(Number); c.style.left = x - 3 + 'px'; c.style.top = y - 2 + 'px'; }
      document.addEventListener('mousemove', e => { c.style.left = e.clientX - 3 + 'px'; c.style.top = e.clientY - 2 + 'px'; sessionStorage.setItem('__cur', e.clientX + ',' + e.clientY); }, true);
      document.addEventListener('mousedown', () => { c.style.transform = 'scale(.8)'; }, true);
      document.addEventListener('mouseup', () => { c.style.transform = 'scale(1)'; }, true);
      const cap = document.createElement('div');
      cap.id = '__cap';
      cap.style.cssText = `position:fixed;left:50%;bottom:28px;transform:translateX(-50%);max-width:980px;z-index:2147483646;pointer-events:none;background:rgba(11,13,16,.93);border:1px solid ${green}88;color:#E9ECEF;font:500 19px/1.4 "IBM Plex Sans",sans-serif;padding:12px 22px;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.5);opacity:0;transition:opacity .35s;text-align:center`;
      document.body.appendChild(cap);
      const s = sessionStorage.getItem('__cap');
      const top = sessionStorage.getItem('__capTop') === '1';
      cap.style.top = top ? '64px' : 'auto'; cap.style.bottom = top ? 'auto' : '28px';
      if (s) { cap.innerHTML = s; cap.style.opacity = '1'; }
    });
  }, GREEN);

  let shotN = 0;
  const PACE = Number(process.env.PACE ?? 0.85);
  const wait = ms => page.waitForTimeout(SHOTS ? Math.min(ms, 700) : ms * PACE);
  const now = () => (Date.now() - T0) / 1000;
  async function caption(html, top = false) {
    if (html) marks.push([now().toFixed(1), html.replace(/<[^>]+>/g, '')]);
    await page.evaluate(([h, top]) => {
      sessionStorage.setItem('__cap', h || '');
      sessionStorage.setItem('__capTop', top ? '1' : '0');
      const cap = document.getElementById('__cap'); if (!cap) return;
      if (!h) { cap.style.opacity = '0'; return; }
      cap.style.opacity = '0';
      setTimeout(() => { cap.style.top = top ? '64px' : 'auto'; cap.style.bottom = top ? 'auto' : '28px'; cap.innerHTML = h; cap.style.opacity = '1'; }, 250);
    }, [html, top]);
    await page.waitForTimeout(350);
  }
  const g = t => `<b style="color:${GREEN}">${t}</b>`;
  function chapter(title) { chapters.push({ t: now(), title }); }
  let mx = W / 2, my = H / 2;
  async function moveTo(x, y, steps = 22) { await page.mouse.move(x, y, { steps: SHOTS ? 2 : steps }); mx = x; my = y; }
  async function clickEl(loc, pause = 450) {
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    await moveTo(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(SHOTS ? 50 : pause);
    await page.mouse.down(); await page.mouse.up();
  }
  async function hover(loc, dx = 0, dy = 0) {
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    await moveTo(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy);
  }
  async function typeInto(loc, text) {
    await clickEl(loc, 250);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(text, { delay: SHOTS ? 0 : 38 });
  }
  async function smoothScroll(dy, ms = 1400) {
    await page.evaluate(([dy, ms]) => new Promise(res => {
      const y0 = window.scrollY, t0 = performance.now();
      const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const f = now => { const t = Math.min(1, (now - t0) / ms); window.scrollTo(0, y0 + dy * ease(t)); t < 1 ? requestAnimationFrame(f) : res(); };
      requestAnimationFrame(f);
    }), [dy, SHOTS ? 10 : ms]);
  }
  async function scrollToEl(loc, offset = 120, ms = 1300) {
    const b = await loc.boundingBox();
    await smoothScroll(b.y - offset, ms);
  }
  const toTop = () => smoothScroll(-20000, 800);
  async function snap(name) { if (SHOTS) await page.screenshot({ path: `${SHOT_DIR}/${String(++shotN).padStart(2, '0')}-${name}.png` }); }
  async function finish() {
    await caption('');
    await wait(800);
    const total = now();
    if (!SHOTS) {
      const offset = (T0 - V0) / 1000;
      await page.close();
      await ctx.close();
      fs.writeFileSync(`${REC_DIR}/chapters.raw.json`, JSON.stringify({ offset, total, chapters, marks }, null, 2));
    }
    await browser.close();
    console.log(`total ${total.toFixed(1)} s, ${chapters.length} chapters`);
    for (const [t, m] of marks) console.log(t.padStart(6), m);
    if (errs.size) { console.log('errors:'); for (const e of errs) console.log(' ', e); }
  }
  /** Click an entry in Backstage's left nav. */
  async function sidebar(label) {
    await clickEl(page.locator('nav a', { hasText: new RegExp(`^${label}$`) }).first());
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(700);
  }
  async function open(path) {
    await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
    await page.mouse.move(mx, my);
    await page.waitForTimeout(1500);
    T0 = Date.now();
  }
  const tab = label => page.getByRole('tab', { name: new RegExp(`^${label}`) }).first();
  async function go(label) {
    await clickEl(tab(label));
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(600);
  }
  return { page, SHOTS, wait, caption, chapter, hl: g, moveTo, clickEl, hover, typeInto, smoothScroll, scrollToEl, toTop, snap, open, go, tab, sidebar, finish };
}
