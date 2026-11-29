// v0.7.15: the comfort fit's automatic glass, and recentring from the keyboard (lepoly.com, 2026-11-28).
// The harness turns comfortFit / autoGlass off for every other case (run.mjs: those assert the fixed
// rig); these turn them on. Page: pages/three-orbit.html, camera at (0, 1, 8) looking at the controls'
// target (0, 1, 3), 5 units away — in front of every mesh, as lepoly's orbit target sat behind its car.
//
// The glass goes where the subject spends the front and behind budgets in proportion:
//   g = (1/bf + 1/bb) / (1/(zn·bf) + 1/(zf·bb)), bf 0.14 %, bb 0.42 % (core.js T.budgetFront / Back).
const BF = 0.0014, BB = 0.0042;
const glassFor = (zn, zf) => (1 / BF + 1 / BB) / (1 / (zn * BF) + 1 / (zf * BB));
const GLASS_RE = /glass placed for the comfort budget: ([\d.]+) units \(subject ([\d.]+) to ([\d.]+)/;

function glassCase(id, name, query, zn, zf, extra) {
  return {
    id, name, url: 'P' + query, expect: 'convert', fovDeg: 40, ready: 'window.__frozen',
    cfg: { comfortFit: true, autoGlass: true }, ...(extra || {}),
    // The glass eases in (half the way every 15 session frames): wait for its line.
    probe: new Function(`return new Promise((res) => { const t0 = performance.now(); (function w() {
      if (window.__dxrGlassSeen || performance.now() - t0 > 6000) return res(true); setTimeout(w, 200); })(); });`),
    check(r, t) {
      t('converted within 60 s', r.ok, `${r.ms} ms`);
      const lines = r.log.filter((l) => GLASS_RE.test(l));
      const m = lines.length ? GLASS_RE.exec(lines[lines.length - 1]) : null;
      if (!m) { t('a "glass placed" line', false, r.log.filter((l) => /dxr-auto3d/.test(l)).slice(-6).join(' | ')); return; }
      const [g, a, b] = [+m[1], +m[2], +m[3]];
      t(`subject span measured from the meshes' boxes: ${zn} to ${zf} (±3 %)`, Math.abs(a - zn) < 0.03 * zn && Math.abs(b - zf) < 0.03 * zf, `${a} to ${b}`);
      const want = glassFor(zn, zf);
      t(`glass inside the subject, at the budget split ${want.toFixed(2)} (±5 %)`, g > a && g < b && Math.abs(g - want) < 0.05 * want, `glass ${g}`);
    },
  };
}

// Enter with the pointer on the ball nearest the camera (z 1.8, r 0.35: its front at 5.85 units on the
// view axis): that point goes on the glass. First with focus in a text field: Enter is the field's, no pick.
const keyProbe = new Function(`return (async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const cv = document.querySelector('canvas:not([data-dxr-auto3d-cover])'), b = cv.getBoundingClientRect();
  const x = b.left + b.width / 2, y = b.top + b.height / 2;
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true }));
  const inp = document.createElement('input'); document.body.appendChild(inp); inp.focus();
  inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
  await wait(300);
  const marker = performance.now(); console.info('[dxr-auto3d] TEST: field Enter done');
  inp.blur(); inp.remove();
  const ev = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true });
  document.body.dispatchEvent(ev);
  await wait(300);
  return { consumed: ev.defaultPrevented, marker };
})()`);

export default function cases({ P, NEW }) {
  const fix = (c) => ({ ...c, shim: NEW, url: c.url.replace(/^P/, P) });
  return [
    // Nearest: the ball at z 1.8 (front 5.85); farthest: the ball at z -1.8 (back 10.15).
    glassCase('glass-orbit', 'comfort fit: an orbit target in front of every mesh: the glass moves into the subject at the budget split',
      'three-orbit.html', 5.85, 10.15),
    // One sphere r 4.5 at 8 units: over half the target distance, the size a floor is dropped at — but
    // the only thing in view, so it is the subject (lepoly's lion scan: no glass, no fit before the fix).
    glassCase('glass-single-big', 'comfort fit: ONE mesh bigger than half the target distance is the subject, not a floor',
      'three-orbit.html?single=1', 3.5, 12.5),
    {
      id: 'glass-off', name: 'comfort fit, autoGlass off (A/B): the glass stays on the orbit target, no "glass placed" line',
      url: 'P' + 'three-orbit.html', expect: 'convert', fovDeg: 40, ready: 'window.__frozen', cfg: { comfortFit: true, autoGlass: false },
      probe: new Function('return new Promise((r) => setTimeout(() => r(true), 2500));'),
      check(r, t) {
        t('converted within 60 s', r.ok, `${r.ms} ms`);
        t('no "glass placed" line', !r.log.some((l) => GLASS_RE.test(l)), r.log.filter((l) => GLASS_RE.test(l)).join(' | '));
      },
    },
    {
      id: 'recentre-enter', name: 'Enter recentres on the object under the pointer; not while a text field has focus',
      url: 'P' + 'three-orbit.html', expect: 'convert', fovDeg: 40, ready: 'window.__frozen', probe: keyProbe,
      check(r, t) {
        t('converted within 60 s', r.ok, `${r.ms} ms`);
        const at = r.log.findIndex((l) => /TEST: field Enter done/.test(l));
        const focus = (from, to) => r.log.slice(from, to).filter((l) => /\] focus: /.test(l));
        t('Enter in a text field: no pick', at >= 0 && focus(0, at).length === 0, at < 0 ? 'marker missing' : focus(0, at).join(' | '));
        const after = at < 0 ? [] : focus(at + 1);
        const m = after.length ? /on the glass \(([\d.]+) units/.exec(after[0]) : null;
        t('Enter on the page: the ball under the pointer goes on the glass (5.85 ±3 %), the key consumed',
          !!m && Math.abs(+m[1] - 5.85) < 0.03 * 5.85 && r.probe && r.probe.consumed, after.join(' | ') || 'no focus line');
      },
    },
  ].map(fix);
}
