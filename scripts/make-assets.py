#!/usr/bin/env python3
"""Regenerates the README and social images in assets/ from the built site.

Needs: Python 3, Playwright for Python, Google Chrome, ffmpeg.
Run `node scripts/build.mjs && node scripts/serve.mjs` first, then `python3 scripts/make-assets.py`.
"""
import os, shutil, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright

URL = os.environ.get('OPENSWAP_URL', 'http://localhost:4173/openswap/')
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'assets')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')

CURSOR_JS = """
(() => {
  const c = document.createElement('div');
  c.id = 'demo-cursor';
  c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 3l14 8-6.2 1.6L9.6 19z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px)';
  document.documentElement.appendChild(c);
  window.__cursor = (x, y) => { c.style.transform = `translate(${x - 4}px, ${y - 2}px)`; };
  const d = document.createElement('div');
  d.id = 'demo-tap';
  d.style.cssText = 'position:fixed;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(244,183,64,.45);border:2px solid rgba(244,183,64,.9);z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .25s';
  document.documentElement.appendChild(d);
  window.__tap = (x, y, on) => { d.style.transform = `translate(${x}px, ${y}px)`; d.style.opacity = on ? 1 : 0; };
})();
"""


class Rec:
    """Collects frames; each frame is one screenshot held for 1/fps seconds."""

    def __init__(self, page, fps=12):
        self.page, self.fps, self.dir, self.n = page, fps, tempfile.mkdtemp(prefix='osdemo_'), 0
        self.pos = (0, 0)

    def frame(self, hold=1):
        path = os.path.join(self.dir, f'f{self.n:05d}.png')
        self.page.screenshot(path=path)
        self.n += 1
        for _ in range(hold - 1):
            shutil.copy(path, os.path.join(self.dir, f'f{self.n:05d}.png'))
            self.n += 1

    def hold(self, seconds):
        self.frame(max(1, round(seconds * self.fps)))

    def settle(self, seconds=0.35):
        for _ in range(max(1, round(seconds * self.fps))):
            self.page.wait_for_timeout(1000 / self.fps)
            self.frame()

    def move(self, x, y, seconds=0.5):
        steps = max(2, round(seconds * self.fps))
        x0, y0 = self.pos
        for i in range(1, steps + 1):
            t = i / steps
            t = t * t * (3 - 2 * t)
            px, py = x0 + (x - x0) * t, y0 + (y - y0) * t
            self.page.mouse.move(px, py)
            self.page.evaluate('([x,y]) => window.__cursor(x,y)', [px, py])
            self.page.wait_for_timeout(1000 / self.fps)
            self.frame()
        self.pos = (x, y)

    def gif(self, out, width):
        pal = os.path.join(self.dir, 'pal.png')
        src = os.path.join(self.dir, 'f%05d.png')
        vf = f'fps={self.fps},scale={width}:-1:flags=lanczos'
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(self.fps), '-i', src, '-vf', f'{vf},palettegen=max_colors=96:stats_mode=diff', pal], check=True)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(self.fps), '-i', src, '-i', pal, '-lavfi', f'{vf}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', out], check=True)
        shutil.rmtree(self.dir, ignore_errors=True)
        print(os.path.basename(out), f'{os.path.getsize(out) / 1e6:.2f} MB, {self.n / self.fps:.1f} s')


def center(page, sel):
    b = page.locator(sel).first.bounding_box()
    return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2


def desktop_demo(browser):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
    pg = ctx.new_page()
    pg.goto(URL); pg.wait_for_timeout(600); pg.evaluate(CURSOR_JS)
    r = Rec(pg)
    r.pos = (900, 520); r.move(640, 420, 0.1); r.hold(0.8)
    x, y = center(pg, '#q'); r.move(x - 120, y, 0.6)
    pg.mouse.click(x - 120, y); r.settle(0.2)
    for ch in 'abaqus':
        pg.keyboard.type(ch); pg.wait_for_timeout(90); r.frame(2)
    r.hold(0.5)
    pg.evaluate("document.querySelector('.tile[data-id=abaqus]').scrollIntoView({block:'center'})"); r.settle(0.3)
    x, y = center(pg, '.tile[data-id="abaqus"]'); r.move(x, y - 10, 0.7); r.settle(0.4); r.hold(1.6)
    x, y = center(pg, '.tile[data-id="abaqus"] .more'); r.move(x, y, 0.5); r.hold(0.3)
    pg.mouse.click(x, y); r.settle(0.5); r.hold(1.4)
    x, y = center(pg, '#panel-list .card:first-child .btn-solid'); r.move(x, y, 0.7); r.hold(1.6)
    r.gif(os.path.join(OUT, 'demo.gif'), 960)
    ctx.close()


def mobile_demo(browser):
    ctx = browser.new_context(viewport={'width': 390, 'height': 780}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = ctx.new_page()
    pg.goto(URL); pg.wait_for_timeout(600); pg.evaluate(CURSOR_JS)
    r = Rec(pg)

    def tap(sel, dx=0):
        x, y = center(pg, sel); x += dx
        pg.evaluate('([x,y]) => window.__tap(x,y,true)', [x, y]); r.frame(3)
        pg.touchscreen.tap(x, y)
        pg.evaluate('([x,y]) => window.__tap(x,y,false)', [x, y]); r.settle(0.45)

    r.hold(0.9)
    tap('#q', -60)
    for ch in 'fusion':
        pg.keyboard.type(ch); pg.wait_for_timeout(90); r.frame(2)
    r.hold(0.5)
    pg.evaluate("document.activeElement.blur(); document.querySelector('.tile[data-id=\"fusion-360\"]').scrollIntoView({block:'center'})"); r.settle(0.3)
    tap('.tile[data-id="fusion-360"] .face'); r.hold(1.6)
    tap('.tile[data-id="fusion-360"] .more'); r.hold(2.0)
    r.gif(os.path.join(OUT, 'demo-mobile.gif'), 390)
    ctx.close()


def stills(browser):
    # Desktop, 1920x1080: the grid with one tile showing its alternative.
    ctx = browser.new_context(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)
    pg = ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(600)
    pg.hover('.tile[data-id="abaqus"]'); pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(OUT, 'screenshot-desktop.png'))
    ctx.close()
    # Phone, 1080x1920: search result with the alternative open.
    ctx = browser.new_context(viewport={'width': 360, 'height': 640}, device_scale_factor=3, has_touch=True, is_mobile=True)
    pg = ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(600)
    pg.fill('#q', 'fusion'); pg.wait_for_timeout(200)
    pg.evaluate('document.activeElement.blur()')
    pg.tap('.tile[data-id="fusion-360"] .face'); pg.wait_for_timeout(500)
    pg.evaluate("window.scrollTo(0, document.querySelector('.search').getBoundingClientRect().top + scrollY - 76)")
    pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(OUT, 'screenshot-mobile.png'))
    ctx.close()
    # Link preview image, 1200x630.
    ctx = browser.new_context(viewport={'width': 1200, 'height': 630}, device_scale_factor=1)
    pg = ctx.new_page(); pg.goto(URL + 'legal/'); pg.wait_for_timeout(400)
    pg.evaluate("""() => {
      document.body.innerHTML = `
      <div style="height:630px;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between;background:var(--bg)">
        <div style="display:flex;align-items:center;gap:12px;font-weight:700;font-size:30px;letter-spacing:-.01em">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#f4b740" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4"/></svg>OpenSwap</div>
        <div style="font-size:74px;line-height:1.03;letter-spacing:-.035em;font-weight:600;max-width:17ch">Free, open-source alternatives to the software you already use.</div>
        <div style="display:flex;gap:14px;font-size:24px;color:var(--muted)">
          <span>Abaqus</span><span style="color:#f4b740">CalculiX</span><span style="opacity:.4">/</span>
          <span>Fusion 360</span><span style="color:#f4b740">FreeCAD</span><span style="opacity:.4">/</span>
          <span>Photoshop</span><span style="color:#f4b740">GIMP</span><span style="opacity:.4">/</span>
          <span>MATLAB</span><span style="color:#f4b740">GNU Octave</span>
        </div>
      </div>`;
    }""")
    pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(OUT, 'og.png'))
    ctx.close()


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    which = sys.argv[1:] or ['stills', 'desktop', 'mobile']
    if 'stills' in which: stills(b)
    if 'desktop' in which: desktop_demo(b)
    if 'mobile' in which: mobile_demo(b)
    b.close()
