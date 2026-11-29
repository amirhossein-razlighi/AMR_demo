// shared helpers
const C = { bg: [15, 20, 36], ink: '#e6e9f4', muted: '#9aa2c0', acc: '#7d9bff', gold: '#f1ae46', good: '#3fca8a', bad: '#ff6f63', pink: '#e58bd8', line: '#2a3150' };
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
function hsl2rgb(h, s, l) { // h in degrees, s,l in [0,1] -> [r,g,b] 0..255
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [255 * f(0), 255 * f(8), 255 * f(4)];
}
function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
// pointer drag helper (mouse + touch), gives canvas-pixel coordinates
function onDrag(cv, down, move, up) {
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  let active = false;
  cv.addEventListener('pointerdown', e => { active = true; cv.setPointerCapture(e.pointerId); down && down(...pos(e)); e.preventDefault(); });
  cv.addEventListener('pointermove', e => { if (active) { move && move(...pos(e)); e.preventDefault(); } });
  const end = e => { if (active) { active = false; up && up(); } };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}
// run a callback only while the element is on screen (saves phone batteries)
function whenVisible(el, cb) { const io = new IntersectionObserver(es => es.forEach(e => cb(e.isIntersecting)), { threshold: 0.05 }); io.observe(el); }
function bindRange(id, cb) { const el = $(id); el.addEventListener('input', () => cb(parseFloat(el.value))); return el; }
