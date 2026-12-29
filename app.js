const $ = id => document.getElementById(id);
const s = { temp: 37, left: 10, count: 1, drug: false };
const AT = 10, REST = -70, NODES = 21;
const worker = new Worker('worker.js', { type: 'module' });
let id = 0, sim = null, busy = false, queued = false, t0 = 0, raf = 0, map = null;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

function ask() {
  if (busy) { queued = true; return; }
  busy = true;
  worker.postMessage({ id: ++id, temp: s.temp, kOpen: s.drug ? 0.5 : 1, lesion: { left: s.left / 100, count: s.left < 100 ? s.count : 0, at: AT } });
}
worker.onmessage = ({ data }) => {
  busy = false; sim = { ...data, set: { ...s } };
  if (queued) { queued = false; ask(); return; }
  say(); play();
};
worker.onerror = () => { $('headline').textContent = 'The model could not start in this browser.'; };

function say() {
  const h = $('headline'), em = document.createElement('em'), c = sim.set;
  em.textContent = sim.through ? 'gets through' : 'stops';
  if (sim.through) em.className = 'ok';
  h.replaceChildren(`At ${c.temp.toFixed(1)} °C, the signal `, em, sim.through ? '.' : ' where the myelin is thin.');
  $('caption').textContent = 'Each block is a stretch of myelin, and the gaps between them pass the signal on. The orange curve is the voltage at each gap, and the faint line is the highest it reached. '
    + (sim.through ? `The signal took ${sim.arrive[NODES - 2].toFixed(2)} ms to cross 2.7 cm. Shown about 1,000 times slower.` : 'Past the damage, no gap gets enough charge to fire.');
}
function controls() {
  $('temp').value = s.temp; $('left').value = s.left; $('count').value = s.count; $('drug').checked = s.drug;
  $('tempOut').textContent = s.temp.toFixed(1) + ' °C'; $('leftOut').textContent = s.left + '%';
}
function change() { controls(); chart(); ask(); }
$('temp').oninput = e => { s.temp = +e.target.value; change(); };
$('left').oninput = e => { s.left = +e.target.value; change(); };
$('count').onchange = e => { s.count = +e.target.value; change(); };
$('drug').onchange = e => { s.drug = e.target.checked; change(); };
document.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { s.temp = +b.dataset.t; s.left = +b.dataset.l; s.count = 1; s.drug = false; change(); }; });
$('again').onclick = () => sim && play();

function play() {
  cancelAnimationFrame(raf); t0 = performance.now();
  const step = now => {
    const i = calm ? sim.shots.length - 1 : Math.floor(Math.max(0, now - t0) / 3000 * sim.shots.length);
    draw(Math.min(i, sim.shots.length - 1));
    if (i < sim.shots.length - 1) raf = requestAnimationFrame(step);
  };
  step(t0);
}
addEventListener('resize', () => { if (sim) draw(sim.shots.length - 1); });

function draw(frame) {
  const cv = $('fibre'), W = cv.clientWidth, H = cv.clientHeight, k = devicePixelRatio || 1;
  if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
  const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
  const pad = W < 500 ? 14 : 28, gap = (W - 2 * pad) / (NODES - 1), X = i => pad + i * gap;
  const top = 46, base = H * 0.56, y = v => base - (v - REST) / 115 * (base - top), mid = H * 0.78;
  const v = sim.shots[frame].v, { left, count } = sim.set;
  const heat = u => { const f = Math.min(1, Math.max(0, (u - REST) / 105)); return `rgb(${Math.round(110 + 145 * f)},${Math.round(92 + 60 * f)},${Math.round(130 - 65 * f)})`; };
  // damage band
  if (left < 100) {
    c.fillStyle = '#34283f'; c.fillRect(X(AT), 0, gap * count, H);
    c.fillStyle = '#cdbfd4'; c.font = '600 15px Figtree, sans-serif'; c.textAlign = 'center';
    c.fillText(`${left}% myelin`, X(AT) + gap * count / 2, 26);
  }
  // how far the signal has reached: the highest voltage at each gap so far
  const best = new Float32Array(NODES).fill(REST);
  for (let f = 0; f <= frame; f++) for (let i = 0; i < NODES; i++) best[i] = Math.max(best[i], sim.shots[f].v[i]);
  const path = a => { c.beginPath(); for (let i = 0; i < NODES; i++) i ? c.lineTo(X(i), y(a[i])) : c.moveTo(X(i), y(a[i])); };
  c.strokeStyle = '#6b5a7a'; c.lineWidth = 1.5; path(best); c.stroke();
  c.strokeStyle = '#ff7a45'; c.lineWidth = 3; c.lineJoin = 'round'; path(v); c.stroke();
  // axon and myelin
  for (let i = 0; i < NODES - 1; i++) {
    const g = c.createLinearGradient(X(i), 0, X(i + 1), 0); g.addColorStop(0, heat(v[i])); g.addColorStop(1, heat(v[i + 1]));
    c.fillStyle = g; c.fillRect(X(i), mid - 9, gap + 0.5, 18);
    const hurt = i >= AT && i < AT + count, th = 15 * (hurt ? left / 100 : 1), m = gap * 0.11;
    c.fillStyle = hurt && left < 100 ? '#e0a88b' : '#f3dcc8';
    for (const yy of [mid - 9 - th, mid + 9]) { c.beginPath(); c.roundRect(X(i) + m, yy, gap - 2 * m, th, Math.min(5, th / 2)); c.fill(); }
  }
  for (let i = 0; i < NODES; i++) if (v[i] > -20) { c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(X(i), mid, 6.5, 0, 7); c.fill(); }
}

function chart() {
  if (!map) return;
  const W = 900, H = 380, L = 62, R = 150, T = 16, B = 58, lo = 20, hi = 50;
  const x = l => L + (1 - Math.log(l / 0.03) / Math.log(1 / 0.03)) * (W - L - R), yy = t => T + (hi - t) / (hi - lo) * (H - T - B);
  const lines = map.lines.filter(l => l.kOpen === (s.drug ? 0.5 : 1));
  const d = l => map.left.map((m, i) => [m, l.temps[i]]).filter(([m, t]) => m >= 0.03 && t != null && t >= lo).map(([m, t], i) => `${i ? 'L' : 'M'}${x(m).toFixed(1)} ${yy(t).toFixed(1)}`).join('');
  const col = { 1: '#d9481c', 2: '#9a5a87', 3: '#5d5470' };
  $('chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Warmest temperature at which the signal passes, against myelin left" font-size="16" fill="#6a5f73">
   ${[20, 30, 40, 50].map(t => `<path d="M${L} ${yy(t)}H${W - R}" stroke="#e2d6cc"/><text x="${L - 10}" y="${yy(t) + 5}" text-anchor="end">${t}°</text>`).join('')}
   ${[1, 0.5, 0.2, 0.1, 0.05].map(m => `<text x="${x(m)}" y="${H - B + 24}" text-anchor="middle">${m * 100}%</text>`).join('')}
   <text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">Myelin left on the damaged part</text>
   <path d="M${L} ${yy(37)}H${W - R}" stroke="#241a2e" stroke-dasharray="5 5"/><text x="${W - R + 10}" y="${yy(37) + 5}" fill="#241a2e">Body, 37°</text>
   ${lines.map(l => `<path d="${d(l)}" fill="none" stroke="${col[l.count]}" stroke-width="${l.count === s.count ? 4 : 2}" stroke-linejoin="round"/>`).join('')}
   ${lines.map((l, i) => `<path d="M${W - R + 10} ${T + 12 + i * 25}h22" stroke="${col[l.count]}" stroke-width="4"/><text x="${W - R + 40}" y="${T + 17 + i * 25}">${l.count} stretch${l.count > 1 ? 'es' : ''}</text>`).join('')}
   <circle cx="${x(s.left / 100)}" cy="${yy(s.temp)}" r="8" fill="#fff" stroke="#241a2e" stroke-width="3"><title>Your fibre</title></circle></svg>`;
}
controls(); ask();
fetch('map.json').then(r => r.json()).then(m => { map = m; chart(); });
