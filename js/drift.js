// Demo 6: drift accumulates around a loop; loop closure would pull the path shut and move the map with it
(function () {
  const cv = $('d-cv'), ctx = cv.getContext('2d'), S = 88, OX = 320, OY = 240, N = 140, FOV = 60 * Math.PI / 180;
  const P = (x, y) => [OX + x * S, OY - y * S];
  const room = [];
  for (let i = 0; i < 300; i++) { const t = i / 300 * 4, side = Math.floor(t), u = t - side, W = 3.2, H = 2.3; room.push(side === 0 ? [-W + 2 * W * u, H] : side === 1 ? [W, H - 2 * H * u] : side === 2 ? [W - 2 * W * u, -H] : [-W, -H + 2 * H * u]); }
  for (let i = 0; i < 40; i++) { const a = i / 40 * 2 * Math.PI; room.push([0.45 * Math.cos(a) - 0.1, 0.3 * Math.sin(a)]); }   // the "table" in the middle
  const truth = []; for (let k = 0; k <= N; k++) { const a = -Math.PI / 2 + 2 * Math.PI * k / N; truth.push({ x: 1.75 * Math.cos(a), y: 1.25 * Math.sin(a), h: a + 0.3 * Math.sin(2 * a) }); }
  let est = [], obs = [], shown = 0, corr = 0, errScale = 0.6, seed = 7, anim = null;
  const compose = (p, d) => ({ x: p.x + Math.cos(p.h) * d.x - Math.sin(p.h) * d.y, y: p.y + Math.sin(p.h) * d.x + Math.cos(p.h) * d.y, h: p.h + d.h });
  const rel = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, c = Math.cos(-a.h), s = Math.sin(-a.h); return { x: c * dx - s * dy, y: s * dx + c * dy, h: b.h - a.h }; };
  function build() {
    const r = mulberry(seed); est = [Object.assign({}, truth[0])];
    for (let k = 1; k <= N; k++) { const d = rel(truth[k - 1], truth[k]); d.x += errScale * 0.012 * gauss(r) + errScale * 0.004; d.y += errScale * 0.008 * gauss(r); d.h += errScale * 0.006 * gauss(r) + errScale * 0.0022; est.push(compose(est[k - 1], d)); }
    obs = [];   // each observed point stored in its camera's frame
    for (let k = 0; k <= N; k += 4) room.forEach((p, i) => { const c = truth[k], dx = p[0] - c.x, dy = p[1] - c.y; let a = Math.atan2(dy, dx) - c.h; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < FOV / 2 && Math.hypot(dx, dy) < 3.2 && (i * 7 + k) % 3 === 0) obs.push({ k, r: rel(c, { x: p[0], y: p[1], h: 0 }) }); });
  }
  function poseAt(k) { // estimated pose, partially corrected: loop closure spreads the end error back along the path
    const e = est[k]; if (corr <= 0) return e; const end = est[N], f = corr * k / N;
    return { x: e.x + f * (truth[N].x - end.x), y: e.y + f * (truth[N].y - end.y), h: e.h + f * (truth[N].h - end.h) };
  }
  function draw() {
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = 'rgba(154,162,192,.25)'; room.forEach(p => { const q = P(...p); ctx.fillRect(q[0] - 1, q[1] - 1, 2, 2); });
    for (const o of obs) { if (o.k > shown) continue; const p = compose(poseAt(o.k), o.r), q = P(p.x, p.y), late = o.k > N * 0.75, early = o.k < N * 0.3; ctx.fillStyle = late ? 'rgba(255,111,99,.9)' : early ? 'rgba(125,155,255,.9)' : 'rgba(125,155,255,.35)'; ctx.beginPath(); ctx.arc(q[0], q[1], 2.4, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(154,162,192,.7)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); truth.forEach((p, k) => { const q = P(p.x, p.y); k ? ctx.lineTo(...q) : ctx.moveTo(...q); }); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3; ctx.beginPath(); for (let k = 0; k <= shown; k++) { const p = poseAt(k), q = P(p.x, p.y); k ? ctx.lineTo(...q) : ctx.moveTo(...q); } ctx.stroke();
    const c = poseAt(shown), q = P(c.x, c.y); ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(q[0], q[1], 6, 0, 7); ctx.fill();
    ctx.font = '13px Inter, sans-serif'; [['- - true path', C.muted], ['— estimated path', C.gold], ['● map, first visit', C.acc], ['● map, on return', C.bad]].forEach(([s, col], i) => { ctx.fillStyle = col; ctx.fillText(s, 14 + i * 150, 20); });
    const gap = Math.hypot(poseAt(N).x - truth[N].x, poseAt(N).y - truth[N].y);
    $('d-out').textContent = shown < N ? `walking… step ${shown}/${N}` : `back at the start: the loop is ${(100 * gap).toFixed(0)} cm open${corr > 0.99 ? ' → closed' : ''}\n${corr > 0.99 ? 'every map point moved with its corrected pose: no ghost' : 'red points (second visit) form a ghost next to the blue ones'}`;
  }
  function walk() { cancelAnimationFrame(anim); corr = 0; shown = 0; const t = () => { shown = Math.min(N, shown + 1); draw(); if (shown < N) anim = requestAnimationFrame(t); }; t(); }
  function close() { if (shown < N) { shown = N; } cancelAnimationFrame(anim); const t0 = performance.now(); const t = now => { corr = ease(clamp((now - t0) / 1400, 0, 1)); draw(); if (corr < 1) anim = requestAnimationFrame(t); }; anim = requestAnimationFrame(t); }
  $('d-walk').onclick = walk; $('d-close').onclick = close; $('d-reset').onclick = () => { cancelAnimationFrame(anim); corr = 0; shown = 0; build(); draw(); };
  bindRange('d-err', v => { errScale = v; corr = 0; build(); draw(); }); bindRange('d-seed', v => { seed = v; corr = 0; build(); draw(); });
  build(); shown = N; draw();
})();
