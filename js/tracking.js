// Demo 3: photometric tracking in 2D. The map (2D Gaussians) is frozen; the camera pose (x, y, θ) is optimised
(function () {
  const map = $('t-map'), mctx = map.getContext('2d');
  const OW = 48, OH = 36, VW = 96, VH = 72;          // optimisation and display resolutions
  const HX = 0.9, HY = 0.675;                         // half-size of the camera window in world units
  const S = 150, MX = 320, MY = 240;                  // map view: px per unit, origin
  const rnd = mulberry(11);
  // ---------- scene: textured objects made of Gaussians
  const objs = [[-1.15, 0.65, 0.75, 0.5, 220], [0.45, 0.75, 0.95, 0.38, 35], [1.35, -0.25, 0.35, 0.85, 130], [-0.3, -0.75, 1.5, 0.28, 22], [0.65, -0.35, 0.2, 0.22, 0], [-1.45, -0.2, 0.3, 0.45, 280]];
  const G = [];
  for (const [cx, cy, w, h, hue] of objs) {
    for (let x = -w / 2; x <= w / 2 + 1e-6; x += 0.11) for (let y = -h / 2; y <= h / 2 + 1e-6; y += 0.11) {
      const l = hue === 0 ? 0.85 : 0.45 + 0.22 * rnd(), s = hue === 0 ? 0.05 : 0.65;
      G.push({ x: cx + x + 0.02 * gauss(rnd), y: cy + y + 0.02 * gauss(rnd), s: 0.085 + 0.03 * rnd(), c: hsl2rgb((hue + 30 * gauss(rnd) + 360) % 360, s, l).map(v => v / 255), o: 0.9 });
    }
  }
  for (let i = 0; i < 90; i++) G.push({ x: -2 + 4 * rnd(), y: -1.5 + 3 * rnd(), s: 0.09 + 0.05 * rnd(), c: hsl2rgb(40, 0.15, 0.3 + 0.25 * rnd()).map(v => v / 255), o: 0.7 });
  G.sort(() => rnd() - 0.5);
  let soft = true;
  const scaleOf = () => soft ? 1.0 : 0.32;
  // spatial bins for speed
  const CELL = 0.42, bins = new Map();
  const key = (i, j) => i * 1000 + j;
  G.forEach((g, n) => { const k = key(Math.floor(g.x / CELL), Math.floor(g.y / CELL)); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(n); });
  function gather(x, y) {
    const i = Math.floor(x / CELL), j = Math.floor(y / CELL), out = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = bins.get(key(i + a, j + b)); if (l) for (const n of l) out.push(n); }
    return out.sort((a, b) => a - b);
  }
  function render(pose, W, H, out) {
    const [tx, ty, th] = pose, c = Math.cos(th), s = Math.sin(th), k = scaleOf();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = ((i + 0.5) / W * 2 - 1) * HX, v = (1 - (j + 0.5) / H * 2) * HY;
      const x = tx + c * u - s * v, y = ty + s * u + c * v;
      let T = 1, r = 0, g = 0, b = 0;
      for (const n of gather(x, y)) {
        const q = G[n], sg = q.s * k, dx = x - q.x, dy = y - q.y, e = (dx * dx + dy * dy) / (sg * sg);
        if (e > 16) continue;
        const a = q.o * Math.exp(-0.5 * e), w = T * a; r += w * q.c[0]; g += w * q.c[1]; b += w * q.c[2]; T *= 1 - a; if (T < 0.01) break;
      }
      const p = 3 * (j * W + i); out[p] = r + T * 0.04; out[p + 1] = g + T * 0.06; out[p + 2] = b + T * 0.12;
    }
    return out;
  }
  let photoS, photoV;
  const bufS = new Float32Array(OW * OH * 3), bufV = new Float32Array(VW * VH * 3);
  function retarget() { photoS = render([0, 0, 0], OW, OH, new Float32Array(OW * OH * 3)); photoV = render([0, 0, 0], VW, VH, new Float32Array(VW * VH * 3)); mapImg = null; }
  function loss(pose) { render(pose, OW, OH, bufS); let L = 0; for (let i = 0; i < bufS.length; i++) L += Math.abs(bufS[i] - photoS[i]); return L / bufS.length; }
  // ---------- optimiser (finite-difference gradient + Adam), 3 pose numbers
  let pose = [0.32, -0.18, 8 * Math.PI / 180], hist = [], running = false, it = 0, adam;
  const resetAdam = () => adam = { m: [0, 0, 0], v: [0, 0, 0], t: 0 };
  resetAdam();
  function step(p, A) {
    const eps = [0.008, 0.008, 0.006], g = [0, 0, 0];
    for (let k = 0; k < 3; k++) { const a = p.slice(), b = p.slice(); a[k] += eps[k]; b[k] -= eps[k]; g[k] = (loss(a) - loss(b)) / (2 * eps[k]); }
    A.t++; const lr = [0.02, 0.02, 0.015], b1 = 0.85, b2 = 0.99;
    for (let k = 0; k < 3; k++) { A.m[k] = b1 * A.m[k] + (1 - b1) * g[k]; A.v[k] = b2 * A.v[k] + (1 - b2) * g[k] * g[k]; const mh = A.m[k] / (1 - b1 ** A.t), vh = A.v[k] / (1 - b2 ** A.t); p[k] -= lr[k] * mh / (Math.sqrt(vh) + 1e-8); }
    return p;
  }
  const err = p => Math.hypot(p[0], p[1]);
  const ok = p => err(p) < 0.035 && Math.abs(p[2]) < 1.5 * Math.PI / 180;
  // ---------- drawing
  let mapImg = null;
  function drawMapImage() {
    const off = document.createElement('canvas'); off.width = map.width; off.height = map.height; const o = off.getContext('2d');
    o.fillStyle = '#0b1020'; o.fillRect(0, 0, off.width, off.height); const k = scaleOf();
    for (const g of G) { const x = MX + g.x * S, y = MY - g.y * S, r = g.s * k * S * 2.2; const gr = o.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${g.c.map(v => v * 255 | 0)},${g.o})`); gr.addColorStop(1, `rgba(${g.c.map(v => v * 255 | 0)},0)`); o.fillStyle = gr; o.beginPath(); o.arc(x, y, r, 0, 7); o.fill(); }
    mapImg = off;
  }
  function win(p, col, dash) {
    const [tx, ty, th] = p, c = Math.cos(th), s = Math.sin(th);
    const pts = [[-HX, -HY], [HX, -HY], [HX, HY], [-HX, HY]].map(([u, v]) => [MX + (tx + c * u - s * v) * S, MY - (ty + s * u + c * v) * S]);
    mctx.setLineDash(dash || []); mctx.strokeStyle = col; mctx.lineWidth = 3; mctx.beginPath(); pts.forEach((q, i) => i ? mctx.lineTo(...q) : mctx.moveTo(...q)); mctx.closePath(); mctx.stroke(); mctx.setLineDash([]);
    mctx.fillStyle = col; mctx.beginPath(); mctx.arc(MX + tx * S, MY - ty * S, 4, 0, 7); mctx.fill();
  }
  function blit(id, data, W, H, diff) {
    const cv = $(id), cx = cv.getContext('2d'), im = cx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      if (diff) { const d = (Math.abs(data[3 * i] - photoV[3 * i]) + Math.abs(data[3 * i + 1] - photoV[3 * i + 1]) + Math.abs(data[3 * i + 2] - photoV[3 * i + 2])) * 1.6; im.data[4 * i] = Math.min(255, 15 + d * 226); im.data[4 * i + 1] = Math.min(255, 20 + d * 154); im.data[4 * i + 2] = Math.min(255, 36 + d * 34); }
      else for (let c = 0; c < 3; c++) im.data[4 * i + c] = Math.min(255, data[3 * i + c] * 255);
      im.data[4 * i + 3] = 255;
    }
    cx.putImageData(im, 0, 0);
  }
  let tally = { soft: [0, 0], sharp: [0, 0] }, status = '';
  function draw() {
    if (!mapImg) drawMapImage();
    mctx.drawImage(mapImg, 0, 0); win([0, 0, 0], C.acc, [8, 6]); win(pose, C.gold);
    mctx.fillStyle = C.muted; mctx.font = '15px Inter, sans-serif'; mctx.fillText('top view of the frozen map · drag the gold window', 14, 24);
    render(pose, VW, VH, bufV); blit('t-photo', photoV, VW, VH); blit('t-render', bufV, VW, VH); blit('t-diff', bufV, VW, VH, true);
    // loss sparkline
    const lc = $('t-loss'), l = lc.getContext('2d'); l.fillStyle = '#0b1020'; l.fillRect(0, 0, lc.width, lc.height);
    if (hist.length > 1) { const mx = Math.max(...hist); l.strokeStyle = C.gold; l.lineWidth = 2; l.beginPath(); hist.forEach((v, i) => { const x = 8 + i / Math.max(60, hist.length - 1) * (lc.width - 16), y = lc.height - 10 - v / mx * (lc.height - 24); i ? l.lineTo(x, y) : l.moveTo(x, y); }); l.stroke(); }
    l.fillStyle = C.muted; l.font = '12px Inter, sans-serif'; l.fillText('photometric error per iteration', 8, 14);
    const f = (a, b) => `${a}/${b}${b ? ` (${Math.round(100 * a / b)}%)` : ''}`;
    $('t-out').textContent = `iteration ${it} · error ${(hist[hist.length - 1] ?? loss(pose)).toFixed(4)}\nposition error ${err(pose).toFixed(3)} · angle error ${(pose[2] * 180 / Math.PI).toFixed(1)}°   ${status}\nconverged: soft ${f(...tally.soft)} · sharp ${f(...tally.sharp)}`;
  }
  function run() {
    if (running) { running = false; return; }
    running = true; it = 0; hist = [loss(pose)]; resetAdam(); status = ''; $('t-go').textContent = 'stop';
    const tick = () => {
      if (!running) { $('t-go').textContent = 'optimise pose'; draw(); return; }
      for (let r = 0; r < 2; r++) { step(pose, adam); it++; hist.push(loss(pose)); }
      const done = it >= 160 || (it > 20 && Math.abs(hist[hist.length - 1] - hist[hist.length - 11]) < 1e-5);
      if (done) { running = false; const s = ok(pose); status = s ? '✓ converged' : '✗ stuck in a local minimum'; const t = tally[soft ? 'soft' : 'sharp']; t[1]++; if (s) t[0]++; }
      $('t-rot').value = pose[2] * 180 / Math.PI; draw(); requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function randomStart() { const a = 2 * Math.PI * Math.random(), r = 0.15 + 0.45 * Math.random(); pose = [r * Math.cos(a), r * Math.sin(a), (Math.random() * 2 - 1) * 12 * Math.PI / 180]; $('t-rot').value = pose[2] * 180 / Math.PI; hist = []; it = 0; status = ''; draw(); }
  async function trials() {
    const b = $('t-trial'); b.disabled = true; const t = tally[soft ? 'soft' : 'sharp'];
    for (let n = 0; n < 20; n++) {
      randomStart(); b.textContent = `trial ${n + 1}/20…`; await new Promise(r => setTimeout(r, 0));
      const A = { m: [0, 0, 0], v: [0, 0, 0], t: 0 }; for (let k = 0; k < 110; k++) step(pose, A);
      t[1]++; if (ok(pose)) t[0]++; status = ok(pose) ? '✓ converged' : '✗ stuck'; draw(); await new Promise(r => setTimeout(r, 0));
    }
    b.disabled = false; b.textContent = 'run 20 trials';
  }
  function setMode(s) { soft = s; $('t-soft').classList.toggle('on', s); $('t-sharp').classList.toggle('on', !s); retarget(); hist = []; status = ''; draw(); }
  $('t-soft').onclick = () => setMode(true); $('t-sharp').onclick = () => setMode(false);
  $('t-go').onclick = run; $('t-rand').onclick = randomStart; $('t-trial').onclick = trials;
  bindRange('t-rot', v => { pose[2] = v * Math.PI / 180; draw(); });
  let grab = null;
  onDrag(map, (x, y) => { if (!running) grab = [x, y, pose[0], pose[1]]; }, (x, y) => { if (!grab) return; pose[0] = grab[2] + (x - grab[0]) / S; pose[1] = grab[3] - (y - grab[1]) / S; hist = []; it = 0; status = ''; draw(); }, () => grab = null);
  retarget(); draw();
})();
