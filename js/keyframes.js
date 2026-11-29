// Demo 5: covisibility-based keyframe selection on a camera walking around a room
(function () {
  const cv = $('k-cv'), ctx = cv.getContext('2d'), S = 88, OX = 320, OY = 240, FOV = 70 * Math.PI / 180, RANGE = 4.2;
  const P = (x, y) => [OX + x * S, OY - y * S];
  const r = mulberry(5), pts = [];
  for (let i = 0; i < 1100; i++) { const t = r() * 4; const side = Math.floor(t), u = t - side; const W = 3.3, H = 2.4; pts.push(side === 0 ? [-W + 2 * W * u, H] : side === 1 ? [W, H - 2 * H * u] : side === 2 ? [W - 2 * W * u, -H] : [-W, -H + 2 * H * u]); }
  for (const [cx, cy, n] of [[-1.6, 1.2, 90], [1.5, 1.0, 80], [0.2, 1.6, 70], [-0.6, 0.3, 60]]) for (let i = 0; i < n; i++) pts.push([cx + 0.3 * gauss(r), cy + 0.3 * gauss(r)]);
  const camAt = t => { const x = -2.2 + 4.4 * t, y = -1.6 + 0.35 * Math.sin(2 * Math.PI * t); return { x, y, h: Math.PI / 2 + 0.35 * Math.sin(2 * Math.PI * t) }; };
  function visible(c) { const s = new Set(); pts.forEach((p, i) => { const dx = p[0] - c.x, dy = p[1] - c.y, d = Math.hypot(dx, dy); let a = Math.atan2(dy, dx) - c.h; a = Math.atan2(Math.sin(a), Math.cos(a)); if (d < RANGE && Math.abs(a) < FOV / 2) s.add(i); }); return s; }
  const iou = (A, B) => { let n = 0; A.forEach(x => { if (B.has(x)) n++; }); return n / (A.size + B.size - n || 1); };
  let t = 0, th = 0.9, playing = false;
  function simulate(upto) {
    const kfs = [], curve = []; let last = null;
    for (let s = 0; s <= upto + 1e-9; s += 0.002) { const c = camAt(s), v = visible(c); const o = last ? iou(v, last.v) : 0; curve.push([s, last ? o : 1]); if (!last || o < th) { last = { c, v, s }; kfs.push(last); } }
    return { kfs, curve };
  }
  function frust(c, col, w) { const [x, y] = P(c.x, c.y), L = 0.5 * S; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (const s of [-1, 1]) { ctx.moveTo(x, y); ctx.lineTo(x + L * Math.cos(c.h + s * FOV / 2), y - L * Math.sin(c.h + s * FOV / 2)); } ctx.moveTo(x + L * Math.cos(c.h - FOV / 2), y - L * Math.sin(c.h - FOV / 2)); ctx.lineTo(x + L * Math.cos(c.h + FOV / 2), y - L * Math.sin(c.h + FOV / 2)); ctx.stroke(); }
  function draw() {
    const { kfs, curve } = simulate(t), cam = camAt(t), vis = visible(cam), lk = kfs[kfs.length - 1];
    ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, cv.width, cv.height);
    // view wedge
    const [cx, cy] = P(cam.x, cam.y); ctx.fillStyle = 'rgba(125,155,255,.08)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, RANGE * S, -(cam.h + FOV / 2), -(cam.h - FOV / 2)); ctx.closePath(); ctx.fill();
    pts.forEach((p, i) => { const both = vis.has(i) && lk.v.has(i); ctx.fillStyle = both ? C.good : vis.has(i) ? C.acc : lk.v.has(i) ? C.gold : 'rgba(154,162,192,.35)'; const q = P(...p); ctx.beginPath(); ctx.arc(q[0], q[1], both || vis.has(i) || lk.v.has(i) ? 2.6 : 1.8, 0, 7); ctx.fill(); });
    ctx.strokeStyle = 'rgba(154,162,192,.4)'; ctx.setLineDash([4, 6]); ctx.beginPath(); for (let s = 0; s <= 1.0001; s += 0.01) { const c = camAt(s), q = P(c.x, c.y); s ? ctx.lineTo(...q) : ctx.moveTo(...q); } ctx.stroke(); ctx.setLineDash([]);
    kfs.forEach((k, i) => frust(k.c, i >= kfs.length - 8 ? C.gold : 'rgba(154,162,192,.45)', i >= kfs.length - 8 ? 2.5 : 1.5));
    frust(cam, C.acc, 3);
    ctx.font = '13px Inter, sans-serif'; [['● now', C.acc], ['● last keyframe', C.gold], ['● both (overlap)', C.good]].forEach(([s, c], i) => { ctx.fillStyle = c; ctx.fillText(s, 14 + i * 120, 470); });
    // plot
    const pc = $('k-plot'), p = pc.getContext('2d'), Wp = pc.width, Hp = pc.height; p.fillStyle = '#0b1020'; p.fillRect(0, 0, Wp, Hp);
    const yv = v => Hp - 10 - v * (Hp - 34); p.strokeStyle = C.bad; p.setLineDash([4, 4]); p.beginPath(); p.moveTo(8, yv(th)); p.lineTo(Wp - 8, yv(th)); p.stroke(); p.setLineDash([]);
    p.strokeStyle = C.acc; p.lineWidth = 2; p.beginPath(); curve.forEach(([s, v], i) => { const x = 8 + s * (Wp - 16); i ? p.lineTo(x, yv(v)) : p.moveTo(x, yv(v)); }); p.stroke();
    p.fillStyle = C.gold; kfs.forEach(k => { p.beginPath(); p.arc(8 + k.s * (Wp - 16), Hp - 6, 3, 0, 7); p.fill(); });
    p.fillStyle = C.muted; p.font = '12px Inter, sans-serif'; p.fillText('overlap with last keyframe (IoU) · red: threshold · gold: keyframes', 8, 13);
    const o = iou(vis, lk.v);
    $('k-out').textContent = `overlap now: ${o.toFixed(2)} (threshold ${th.toFixed(2)})\nkeyframes so far: ${kfs.length} · in the window: ${Math.min(8, kfs.length)} (gold) · frozen: ${Math.max(0, kfs.length - 8)} (grey)\nhigher threshold → more keyframes, more mapping work`;
  }
  bindRange('k-th', v => { th = v; draw(); }); bindRange('k-t', v => { t = v; draw(); });
  $('k-play').onclick = () => { playing = !playing; $('k-play').textContent = playing ? 'pause' : 'play'; if (playing) loop(); };
  $('k-reset').onclick = () => { t = 0; $('k-t').value = 0; draw(); };
  function loop() { if (!playing) return; t += 0.0025; if (t > 1) { t = 1; playing = false; $('k-play').textContent = 'play'; } $('k-t').value = t; draw(); if (playing) requestAnimationFrame(loop); }
  draw();
})();
