// Demo 4: mapping in 2D (top view). Gaussians start at guessed depths along K0's rays; K1's photo pulls them to the right depth
(function () {
  const cv = $('m-cv'), ctx = cv.getContext('2d');
  const S = 100, OX = 320, OY = 368, N = 48, FOV = 62 * Math.PI / 180;
  const P = (x, y) => [OX + x * S, OY - y * S];
  // ---------- scene: textured segments
  const segs = [];
  const add = (a, b, colf) => segs.push({ a, b, colf });
  // non-repeating colour ramps, so each surface point has one matching colour (no ambiguity)
  add([-4.5, 3.1], [4.5, 3.1], t => hsl2rgb(150 + 190 * t / 9, 0.6, 0.5 + 0.1 * Math.sin(1.7 * t)));                 // back wall
  add([-1.2, 1.35], [0.45, 1.35], t => hsl2rgb(5 + 50 * t / 1.65, 0.65, 0.35 + 0.2 * t / 1.65));                     // table front
  add([-1.2, 1.35], [-1.2, 1.85], () => hsl2rgb(0, 0.5, 0.25)); add([0.45, 1.35], [0.45, 1.85], () => hsl2rgb(60, 0.5, 0.3)); add([-1.2, 1.85], [0.45, 1.85], () => hsl2rgb(30, 0.5, 0.3));
  add([-2.05, 2.1], [-1.55, 2.1], t => hsl2rgb(100 + 40 * t / 0.5, 0.6, 0.4)); add([-1.55, 2.1], [-1.55, 2.5], () => hsl2rgb(140, 0.6, 0.35)); add([-2.05, 2.1], [-2.05, 2.5], () => hsl2rgb(90, 0.6, 0.35)); // plant
  function cast(o, d) {
    let best = 1e9, col = [11, 16, 32];
    for (const s of segs) {
      const ex = s.b[0] - s.a[0], ey = s.b[1] - s.a[1], den = d[0] * ey - d[1] * ex; if (Math.abs(den) < 1e-9) continue;
      const wx = s.a[0] - o[0], wy = s.a[1] - o[1], t = (wx * ey - wy * ex) / den, u = (wx * d[1] - wy * d[0]) / den;
      if (t > 1e-4 && u >= 0 && u <= 1 && t < best) { best = t; col = s.colf(u * Math.hypot(ex, ey)); }
    }
    return [best, col];
  }
  const camTrue = [{ x: -0.45, y: -1.15, h: Math.PI / 2 }, { x: 1.25, y: -1.0, h: 1.876 }];
  let k1est = Object.assign({}, camTrue[1]);
  const rayAng = (cam, i) => cam.h + FOV * (0.5 - (i + 0.5) / N);
  function photo(cam) {
    const img = [], dep = [];
    for (let i = 0; i < N; i++) { let acc = [0, 0, 0], dsum = 0; for (let s = 0; s < 4; s++) { const a = cam.h + FOV * (0.5 - (i + (s + 0.5) / 4) / N); const [t, c] = cast([cam.x, cam.y], [Math.cos(a), Math.sin(a)]); acc = acc.map((v, k) => v + c[k] / 4); dsum += t / 4; } img.push(acc.map(v => v / 255)); dep.push(dsum); }
    return { img, dep };
  }
  const I0 = photo(camTrue[0]), I1 = photo(camTrue[1]);
  function blurred(img, sig) { if (sig < 0.3) return img; const out = []; for (let i = 0; i < N; i++) { let w = 0, a = [0, 0, 0]; for (let j = 0; j < N; j++) { const k = Math.exp(-0.5 * ((i - j) / sig) ** 2); w += k; for (let c = 0; c < 3; c++) a[c] += k * img[j][c]; } out.push(a.map(v => v / w)); } return out; }
  function projI(cam, p) { // continuous pixel coordinate, or null if outside the view
    let a = Math.atan2(p[1] - cam.y, p[0] - cam.x) - cam.h; a = Math.atan2(Math.sin(a), Math.cos(a));
    const u = (0.5 - a / FOV) * N - 0.5; return (u < -0.5 || u > N - 0.5 || Math.hypot(p[0] - cam.x, p[1] - cam.y) < 0.1) ? null : u;
  }
  const sample = (img, u) => { const i = clamp(Math.floor(u), 0, N - 1), j = clamp(i + 1, 0, N - 1), f = clamp(u - i, 0, 1); return img[i].map((v, k) => v * (1 - f) + img[j][k] * f); };
  // ---------- Gaussians
  let G = [], iter = 0, running = false, freezeMap = false, optPose = false, perr = 0;
  function newGuess() {
    const r = mulberry(1 + (Math.random() * 1e6 | 0)); G = [];
    for (let i = 0; i < N; i++) G.push({ i, d: clamp(2.9 + 0.8 * gauss(r), 0.6, 5.6), c: I0.img[i], cost: 0, dead: 0 });
    iter = 0; setPoseErr(perr); draw();
  }
  const pos = g => { const a = rayAng(camTrue[0], g.i); return [camTrue[0].x + g.d * Math.cos(a), camTrue[0].y + g.d * Math.sin(a)]; };
  function cost(g, cam, img) { const u = projI(cam, pos(g)); if (u === null) return 0.12; const s = sample(img, u); return (s[0] - g.c[0]) ** 2 + (s[1] - g.c[1]) ** 2 + (s[2] - g.c[2]) ** 2; }
  function setPoseErr(e) { perr = e; k1est = { x: camTrue[1].x + 0.45 * e, y: camTrue[1].y - 0.25 * e, h: camTrue[1].h + 0.16 * e }; }
  function optimise() {
    if (running) { running = false; return; }
    running = true; $('m-go').textContent = 'stop'; let n = 0;
    const tick = () => {
      if (!running || n >= 220) { running = false; $('m-go').textContent = 'optimise map'; draw(); return; }
      for (let r = 0; r < 4; r++, n++, iter++) {
        const sig = Math.max(0.6, 5 * (1 - n / 150));             // coarse to fine: blurry first, sharp later
        const B = blurred(I1.img, sig);
        if (!freezeMap) for (const g of G) {
          if (g.dead) continue; const d0 = g.d, e = 0.02;
          g.d = d0 + e; const cp = cost(g, k1est, B); g.d = d0 - e; const cm = cost(g, k1est, B); g.d = d0;
          g.d = clamp(d0 - clamp(1.2 * (cp - cm) / (2 * e), -0.06, 0.06), 0.3, 6);
        }
        if (optPose) { // joint: also nudge K1's pose to lower the total error
          const tot = c => G.reduce((s, g) => s + (g.dead ? 0 : cost(g, c, B)), 0);
          for (const [k, e, lr] of [['x', 0.01, 0.002], ['y', 0.01, 0.002], ['h', 0.004, 0.0006]]) {
            const a = Object.assign({}, k1est), b = Object.assign({}, k1est); a[k] += e; b[k] -= e;
            k1est[k] -= clamp(lr * (tot(a) - tot(b)) / (2 * e), -0.01, 0.01);
          }
        }
      }
      G.forEach(g => g.cost = cost(g, k1est, I1.img)); draw(); requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function prune() { let n = 0; G.forEach(g => { if (!g.dead && (g.cost > 0.012 || projI(k1est, pos(g)) === null)) { g.dead = 1; n++; } }); fade(); }
  function fade() { let k = 0; const t = () => { k++; G.forEach(g => { if (g.dead && g.dead < 30) g.dead++; }); draw(); if (k < 30) requestAnimationFrame(t); }; t(); }
  function renderStrip(cam) {
    const out = [];
    for (let i = 0; i < N; i++) {
      const a = rayAng(cam, i), dx = Math.cos(a), dy = Math.sin(a), hits = [];
      for (const g of G) { if (g.dead) continue; const p = pos(g), vx = p[0] - cam.x, vy = p[1] - cam.y, t = vx * dx + vy * dy; if (t < 0.1) continue; const r = Math.abs(vx * dy - vy * dx), sg = Math.max(0.035, t * FOV / N * 0.75); hits.push([t, 0.95 * Math.exp(-0.5 * (r / sg) ** 2), g.c]); }
      hits.sort((p, q) => p[0] - q[0]); let T = 1, c = [0, 0, 0]; for (const [, al, col] of hits) { const w = T * al; c = c.map((v, k) => v + w * col[k]); T *= 1 - al; }
      out.push(c.map((v, k) => v + T * [0.04, 0.06, 0.12][k]));
    }
    return out;
  }
  function strip(id, ph, rd) { const c = $(id), x = c.getContext('2d'), im = x.createImageData(N, 2); for (let i = 0; i < N; i++) for (let row = 0; row < 2; row++) { const v = row ? rd[i] : ph[i]; for (let k = 0; k < 3; k++) im.data[4 * (row * N + i) + k] = Math.min(255, v[k] * 255); im.data[4 * (row * N + i) + 3] = 255; } x.putImageData(im, 0, 0); }
  function camDraw(cam, col, dash, label) {
    const [x, y] = P(cam.x, cam.y), L = 0.55 * S;
    ctx.setLineDash(dash || []); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
    for (const s of [-1, 1]) { const a = cam.h + s * FOV / 2; ctx.moveTo(x, y); ctx.lineTo(x + L * Math.cos(a), y - L * Math.sin(a)); }
    ctx.moveTo(x + L * Math.cos(cam.h - FOV / 2), y - L * Math.sin(cam.h - FOV / 2)); ctx.lineTo(x + L * Math.cos(cam.h + FOV / 2), y - L * Math.sin(cam.h + FOV / 2)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = col; ctx.font = '600 15px Inter, sans-serif'; ctx.fillText(label, x - 10, y + 22);
  }
  function draw() {
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, cv.width, cv.height);
    for (const s of segs) { const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); for (let k = 0; k < 40; k++) { const u0 = k / 40, u1 = (k + 1) / 40, c = s.colf((u0 + 0.0125) * L); ctx.strokeStyle = `rgba(${c.map(v => v | 0)},0.35)`; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(...P(lerp(s.a[0], s.b[0], u0), lerp(s.a[1], s.b[1], u0))); ctx.lineTo(...P(lerp(s.a[0], s.b[0], u1), lerp(s.a[1], s.b[1], u1))); ctx.stroke(); } }
    ctx.fillStyle = C.muted; ctx.font = '14px Inter, sans-serif'; ctx.fillText('faint: the real room (unknown to the system)', 12, 22);
    ctx.lineWidth = 1;
    for (const g of G) { if (g.dead >= 30) continue; const p = P(...pos(g)), o = P(camTrue[0].x, camTrue[0].y); ctx.strokeStyle = 'rgba(125,155,255,0.10)'; ctx.beginPath(); ctx.moveTo(...o); ctx.lineTo(...p); ctx.stroke(); }
    for (const g of G) {
      if (g.dead >= 30) continue; const p = P(...pos(g)), a = g.dead ? 1 - g.dead / 30 : 1;
      ctx.fillStyle = `rgba(${g.c.map(v => v * 255 | 0)},${a})`; ctx.beginPath(); ctx.arc(p[0], p[1], 6.5, 0, 7); ctx.fill();
      ctx.strokeStyle = g.dead ? `rgba(255,111,99,${a})` : (g.cost > 0.012 ? 'rgba(255,111,99,.8)' : 'rgba(255,255,255,.5)'); ctx.lineWidth = 1.5; ctx.stroke();
    }
    camDraw(camTrue[0], C.acc, null, 'K0');
    if (perr > 0.005) camDraw(camTrue[1], 'rgba(154,162,192,.8)', [5, 5], 'K1 true');
    camDraw(k1est, C.gold, null, perr > 0.005 ? 'K1 estimate' : 'K1');
    strip('m-k0', I0.img, renderStrip(camTrue[0])); strip('m-k1', I1.img, renderStrip(k1est));
    const live = G.filter(g => !g.dead), dErr = live.reduce((s, g) => s + Math.abs(g.d - I0.dep[g.i]), 0) / Math.max(1, live.length);
    const pe = Math.hypot(k1est.x - camTrue[1].x, k1est.y - camTrue[1].y);
    $('m-out').textContent = `iteration ${iter}${freezeMap ? ' · map frozen' : ''}${optPose ? ' · K1 pose optimised' : ''}\nGaussians: ${live.length}/${N} · mean depth error ${dErr.toFixed(2)} m\nred outline = K1 disagrees with this Gaussian\nK1 pose error: ${pe.toFixed(2)} m, ${(Math.abs(k1est.h - camTrue[1].h) * 180 / Math.PI).toFixed(1)}°`;
  }
  $('m-go').onclick = optimise; $('m-prune').onclick = prune; $('m-reset').onclick = newGuess;
  bindRange('m-perr', v => { setPoseErr(v); G.forEach(g => g.cost = cost(g, k1est, I1.img)); draw(); });
  $('m-freeze-map').onclick = () => { freezeMap = !freezeMap; $('m-freeze-map').classList.toggle('on', freezeMap); draw(); };
  $('m-opt-pose').onclick = () => { optPose = !optPose; $('m-opt-pose').classList.toggle('on', optPose); draw(); };
  newGuess(); G.forEach(g => g.cost = cost(g, k1est, I1.img)); draw();
})();
