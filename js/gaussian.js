// Demo 1: one 3D Gaussian, rendered by projecting its covariance (EWA) to a 2D splat
(function () {
  const main = $('g-main'), camc = $('g-cam'), ctx = main.getContext('2d'), cctx = camc.getContext('2d');
  const ids = ['mx', 'my', 'mz', 'sx', 'sy', 'sz', 'ry', 'rp', 'rr', 'op', 'hue'];
  const def = {}; ids.forEach(k => def[k] = parseFloat($('g-' + k).value));
  const P = Object.assign({}, def);
  let view = { yaw: -0.9, pitch: 0.42, dist: 7 };
  const fixed = { yaw: -Math.PI / 2, pitch: 0.12, dist: 6.5 }; // the "SLAM camera"
  ids.forEach(k => bindRange('g-' + k, v => { P[k] = v; draw(); }));

  const Rz = a => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
  const Ry = a => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
  const Rx = a => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
  const mm = (A, B) => A.map((r, i) => B[0].map((_, j) => r.reduce((s, _, k) => s + A[i][k] * B[k][j], 0)));
  const T = A => A[0].map((_, j) => A.map(r => r[j]));
  const mv = (A, v) => A.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
  const D2R = Math.PI / 180;
  function rot() { return mm(Rz(P.ry * D2R), mm(Ry(P.rp * D2R), Rx(P.rr * D2R))); }
  function camera(v, W, H, F) {
    const eye = [v.dist * Math.cos(v.pitch) * Math.cos(v.yaw), v.dist * Math.cos(v.pitch) * Math.sin(v.yaw), v.dist * Math.sin(v.pitch) + 0.2];
    let f = [-eye[0], -eye[1], 0.2 - eye[2]]; const n = Math.hypot(...f); f = f.map(x => x / n);
    let r = [f[1], -f[0], 0]; const rn = Math.hypot(...r); r = r.map(x => x / rn);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const Rw = [r, u, f];
    const proj = X => { const d = [X[0] - eye[0], X[1] - eye[1], X[2] - eye[2]]; const c = mv(Rw, d); return [W / 2 + F * c[0] / c[2], H / 2 - F * c[1] / c[2], c[2], c]; };
    return { eye, Rw, proj, F, W, H };
  }
  function render(cx2, cam, rings) {
    const { W, H } = cam; const img = cx2.createImageData(W, H); const d = img.data;
    for (let i = 0; i < W * H; i++) { d[4 * i] = 11; d[4 * i + 1] = 16; d[4 * i + 2] = 32; d[4 * i + 3] = 255; }
    const R = rot(), s = [P.sx, P.sy, P.sz], mu = [P.mx, P.my, P.mz];
    const S3 = mm(mm(R, [[s[0] ** 2, 0, 0], [0, s[1] ** 2, 0], [0, 0, s[2] ** 2]]), T(R));
    const [u0, v0, z, c] = cam.proj(mu);
    if (z > 0.1) {
      const F = cam.F, Jc = [[F / z, 0, -F * c[0] / z ** 2], [0, -F / z, F * c[1] / z ** 2]];
      const J = Jc.map(row => [0, 1, 2].map(j => row[0] * cam.Rw[0][j] + row[1] * cam.Rw[1][j] + row[2] * cam.Rw[2][j]));
      const JS = J.map(row => [0, 1, 2].map(j => row[0] * S3[0][j] + row[1] * S3[1][j] + row[2] * S3[2][j]));
      const a = JS[0][0] * J[0][0] + JS[0][1] * J[0][1] + JS[0][2] * J[0][2] + 0.5, b = JS[0][0] * J[1][0] + JS[0][1] * J[1][1] + JS[0][2] * J[1][2], cc = JS[1][0] * J[1][0] + JS[1][1] * J[1][1] + JS[1][2] * J[1][2] + 0.5;
      const det = a * cc - b * b, ia = cc / det, ib = -b / det, ic = a / det;
      const col = hsl2rgb(P.hue, 0.85, 0.66), o = P.op;
      const rad = 3.2 * Math.sqrt(Math.max(a, cc)), x0 = Math.max(0, Math.floor(u0 - rad * 1.6)), x1 = Math.min(W - 1, Math.ceil(u0 + rad * 1.6)), y0 = Math.max(0, Math.floor(v0 - rad * 1.6)), y1 = Math.min(H - 1, Math.ceil(v0 + rad * 1.6));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x - u0, dy = y - v0, e = ia * dx * dx + 2 * ib * dx * dy + ic * dy * dy;
        const al = o * Math.exp(-0.5 * e), halo = 0.22 * o * Math.exp(-0.5 * e / 6), k = 4 * (y * W + x);
        for (let ch = 0; ch < 3; ch++) d[k + ch] = Math.min(255, d[k + ch] * (1 - al) + col[ch] * al + col[ch] * halo);
      }
    }
    cx2.putImageData(img, 0, 0);
    // ground grid
    cx2.lineWidth = 1;
    for (let g = -3; g <= 3; g += 0.5) for (const [A, B] of [[[g, -3, -1], [g, 3, -1]], [[-3, g, -1], [3, g, -1]]]) {
      cx2.strokeStyle = Math.abs(g) < 1e-6 ? 'rgba(90,100,150,.8)' : 'rgba(60,70,105,.55)'; cx2.beginPath();
      for (let t = 0; t <= 20; t++) { const X = [lerp(A[0], B[0], t / 20), lerp(A[1], B[1], t / 20), -1]; const p = cam.proj(X); if (p[2] < 0.1) continue; t ? cx2.lineTo(p[0], p[1]) : cx2.moveTo(p[0], p[1]); }
      cx2.stroke();
    }
    if (rings) {
      cx2.strokeStyle = 'rgba(255,255,255,.55)'; cx2.lineWidth = 1.5;
      for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
        cx2.beginPath();
        for (let t = 0; t <= 64; t++) { const a = t / 64 * 2 * Math.PI; const X = [0, 1, 2].map(k => mu[k] + R[k][i] * s[i] * Math.cos(a) + R[k][j] * s[j] * Math.sin(a)); const p = cam.proj(X); t ? cx2.lineTo(p[0], p[1]) : cx2.moveTo(p[0], p[1]); }
        cx2.stroke();
      }
      const sh = cam.proj([mu[0], mu[1], -1]), tp = cam.proj(mu);
      cx2.strokeStyle = 'rgba(154,162,192,.6)'; cx2.beginPath(); cx2.moveTo(tp[0], tp[1]); cx2.lineTo(sh[0], sh[1]); cx2.stroke();
      cx2.fillStyle = '#fff'; cx2.beginPath(); cx2.arc(tp[0], tp[1], 3, 0, 7); cx2.fill();
    }
    return { R, S3 };
  }
  function drawFixedCamIn(cam) { // draw the fixed SLAM camera as a frustum in the main view
    const fc = camera(fixed, 240, 180, 260); const e = fc.eye, Rw = fc.Rw, d = 0.6;
    const corner = (x, y) => [0, 1, 2].map(k => e[k] + Rw[2][k] * d + Rw[0][k] * x * d * 0.46 + Rw[1][k] * y * d * 0.35);
    const cs = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)].map(cam.proj), pe = cam.proj(e);
    if (pe[2] < 0.1) return;
    ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.beginPath();
    cs.forEach(c => { ctx.moveTo(pe[0], pe[1]); ctx.lineTo(c[0], c[1]); }); ctx.moveTo(cs[3][0], cs[3][1]); cs.forEach(c => ctx.lineTo(c[0], c[1])); ctx.stroke();
  }
  function draw() {
    const cam = camera(view, main.width, main.height, 560);
    const { R, S3 } = render(ctx, cam, true); drawFixedCamIn(cam);
    render(cctx, camera(fixed, camc.width, camc.height, 230), false);
    // quaternion readout
    const tr = R[0][0] + R[1][1] + R[2][2]; let qw = Math.sqrt(Math.max(0, 1 + tr)) / 2;
    const q = qw > 1e-4 ? [qw, (R[2][1] - R[1][2]) / (4 * qw), (R[0][2] - R[2][0]) / (4 * qw), (R[1][0] - R[0][1]) / (4 * qw)] : [0, 1, 0, 0];
    const f = x => (x >= 0 ? ' ' : '') + x.toFixed(2);
    $('g-readout').textContent = `μ = [${f(P.mx)} ${f(P.my)} ${f(P.mz)} ]\nq = [${q.map(f).join(' ')} ]  (4 numbers)\nΣ = R S Sᵀ Rᵀ =\n  [${S3[0].map(f).join(' ')} ]\n  [${S3[1].map(f).join(' ')} ]\n  [${S3[2].map(f).join(' ')} ]\nopacity ${P.op.toFixed(2)} · 14 numbers in total`;
  }
  function set(vals) { Object.assign(P, vals); ids.forEach(k => $('g-' + k).value = P[k]); draw(); }
  let last;
  onDrag(main, (x, y) => last = [x, y], (x, y) => { view.yaw -= (x - last[0]) * 0.008; view.pitch = clamp(view.pitch + (y - last[1]) * 0.006, -0.2, 1.45); last = [x, y]; draw(); });
  // needle: long axis along the fixed camera's viewing direction (world +y), so it looks round from there
  $('g-needle').onclick = () => set({ mx: 0, my: 0, mz: 0.2, sx: 0.3, sy: 0.3, sz: 1.5, ry: 0, rp: 0, rr: 90 });
  $('g-ball').onclick = () => set({ sx: 0.55, sy: 0.55, sz: 0.55 });
  $('g-reset').onclick = () => { view = { yaw: -0.9, pitch: 0.42, dist: 7 }; set(def); };
  let anim = null;
  $('g-anim').onclick = () => {
    if (anim) { cancelAnimationFrame(anim); anim = null; $('g-anim').textContent = 'animate'; return; }
    $('g-anim').textContent = 'stop'; const t0 = performance.now(), base = Object.assign({}, P);
    const step = now => {
      const t = (now - t0) / 1000;
      set({ mx: 0.6 * Math.sin(t * 0.7), my: 0.4 * Math.sin(t * 0.5), sx: 0.7 + 0.45 * Math.sin(t * 0.9), sy: 0.4 + 0.2 * Math.sin(t * 1.3 + 1),
        ry: (base.ry + t * 40) % 360 - 180, rp: 35 * Math.sin(t * 0.6), op: 0.55 + 0.4 * Math.sin(t * 1.1), hue: (base.hue + t * 30) % 360 });
      anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  };
  draw();
})();
