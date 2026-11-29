// Demo 2: front-to-back alpha blending along one ray
(function () {
  const cv = $('b-cv'), ctx = cv.getContext('2d');
  const base = [{ c: [255, 111, 99], z: 1 }, { c: [63, 202, 138], z: 2 }, { c: [125, 155, 255], z: 3 }];
  let al = [0.6, 0.5, 0.9], flipped = false;
  [0, 1, 2].forEach(i => bindRange('b-a' + i, v => { al[i] = v; draw(); }));
  $('b-flip').onclick = () => { flipped = !flipped; draw(); };
  $('b-reset').onclick = () => { al = [0.6, 0.5, 0.9]; flipped = false; [0, 1, 2].forEach(i => $('b-a' + i).value = al[i]); draw(); };
  function draw() {
    const W = cv.width, H = cv.height; ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, W, H);
    const order = flipped ? [2, 1, 0] : [0, 1, 2];
    const xs = [230, 360, 490], ry = 140;
    // camera + ray
    ctx.fillStyle = C.ink; ctx.fillRect(40, ry - 18, 30, 36);
    ctx.strokeStyle = C.muted; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(72, ry); ctx.lineTo(610, ry); ctx.stroke();
    ctx.fillStyle = C.muted; ctx.font = '14px Inter, sans-serif'; ctx.fillText('pixel ray →', 80, ry - 26);
    let T = 1, acc = [0, 0, 0], depth = 0; const Ts = [1], ws = [];
    order.forEach((gi, k) => {
      const g = base[gi], a = al[gi], x = xs[k];
      const grd = ctx.createRadialGradient(x, ry, 2, x, ry, 70);
      grd.addColorStop(0, `rgba(${g.c},${0.25 + 0.7 * a})`); grd.addColorStop(1, `rgba(${g.c},0)`);
      ctx.save(); ctx.translate(x, ry); ctx.scale(0.55, 1.2); ctx.translate(-x, -ry); ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, ry, 70, 0, 7); ctx.fill(); ctx.restore();
      const w = T * a; ws.push([gi, w]); acc = acc.map((v, ch) => v + w * g.c[ch]); depth += w * (k + 1); T *= 1 - a; Ts.push(T);
      ctx.fillStyle = `rgb(${g.c})`; ctx.font = '600 15px Inter, sans-serif'; ctx.fillText(`α=${a.toFixed(2)}`, x - 26, ry - 92);
      ctx.fillText(`w=${w.toFixed(2)}`, x - 26, ry + 108);
    });
    // transmittance plot
    const px0 = 90, px1 = 600, py0 = 380, py1 = 280; ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.strokeRect(px0, py1, px1 - px0, py0 - py1);
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px0, py1);
    const sx = [px0, 230, 360, 490, px1];
    for (let k = 0; k < 3; k++) { ctx.lineTo(sx[k + 1], py1 + (1 - Ts[k]) * (py0 - py1)); ctx.lineTo(sx[k + 1], py1 + (1 - Ts[k + 1]) * (py0 - py1)); }
    ctx.lineTo(px1, py1 + (1 - Ts[3]) * (py0 - py1)); ctx.stroke();
    ctx.fillStyle = C.gold; ctx.font = '14px Inter, sans-serif'; ctx.fillText('T: light left', px0, py1 - 8);
    // pixel swatch
    ctx.fillStyle = `rgb(${acc.map(v => Math.round(v + T * 11))})`; ctx.fillRect(30, 220, 52, 52); ctx.strokeStyle = C.ink; ctx.strokeRect(30, 220, 52, 52);
    ctx.fillStyle = C.ink; ctx.font = '13px Inter, sans-serif'; ctx.fillText('pixel', 37, 290);
    $('b-out').textContent = `weights w = T·α : ${ws.map(([gi, w]) => ['red', 'green', 'blue'][gi] + ' ' + w.toFixed(2)).join(', ')}\nlight left after all three: T = ${T.toFixed(2)}\npixel colour = Σ cᵢ wᵢ\nrendered depth = Σ zᵢ wᵢ = ${depth.toFixed(2)}  (z = 1, 2, 3)\n${flipped ? 'order flipped: the same splats give a different pixel' : 'try “flip order”: order matters'}`;
  }
  draw();
})();
