// A myelinated nerve fibre: Frankenhaeuser-Huxley (1964) nodes joined by
// leaky, capacitive internodes. No DOM, so tests, scripts and page share it.
// Units: mV, ms, uA, uF, mS, cm.

const F = 96485.33, R = 8314.46; // C/mol, mJ/(mol K)
export const REST = -70;

export const FIBRE = {
  axon: 10e-4, outer: 14e-4,   // diameters, cm
  internode: 0.14,             // 100 outer diameters
  node: 2.5e-4,                // node length, cm
  rho: 0.11,                   // axoplasm, kOhm cm
  cNode: 2,                    // uF/cm2
  cMyelin: 1.6e-5,             // uF per cm of healthy fibre
  gMyelin: 3.4e-5,             // mS per cm of healthy fibre
  cAxon: 1, gAxon: 1,          // bare axon membrane under the myelin, uF/cm2, mS/cm2
  q10: 3,                      // gates (as in the NEURON version of this model)
  q10P: 1,                     // permeability; raised in the sensitivity check
  kOpen: 1,                    // share of potassium channels not blocked by a drug
  segments: 8, nodes: 21,
};

const ION = { nao: 114.5, nai: 13.74, ko: 2.5, ki: 120 };
const P = { na: 8e-3, k: 1.2e-3, p: 0.54e-3 };     // cm/s
const GL = 30.3, EL = -69.74;                      // mS/cm2, mV

const lin = (x, y) => Math.abs(x / y) < 1e-6 ? y * (1 - x / y / 2) : x / (Math.exp(x / y) - 1);

// Rate constants at 20 C, per ms, v measured from rest.
export function rates(v) {
  return [
    0.36 * lin(22 - v, 3), 0.4 * lin(v - 13, 20),
    0.1 * lin(v + 10, 6), 4.5 / (Math.exp((45 - v) / 10) + 1),
    0.02 * lin(35 - v, 10), 0.05 * lin(v - 10, 10),
    0.006 * lin(40 - v, 10), 0.09 * lin(v + 25, 20),
  ];
}

// Goldman-Hodgkin-Katz current per unit permeability, uA/cm2 per cm/s.
function ghk(E, ci, co, T) {
  const z = (F * E) / (R * T);
  const f = x => Math.abs(x) < 1e-6 ? 1 - x / 2 : x / (Math.exp(x) - 1);
  return F * (ci * f(-z) - co * f(z)) * 1e-3; // mM is 1e-6 mol/cm3, A is 1e3 mA
}

export function ionic(E, m, h, n, p, T, pf = 1, kOpen = 1) {
  // ghk() above is mA/cm2; the 1e3 here makes it uA/cm2
  const na = ghk(E, ION.nai, ION.nao, T);
  return 1e3 * pf * ((P.na * m * m * h + P.p * p * p) * na + kOpen * P.k * n * n * ghk(E, ION.ki, ION.ko, T)) + GL * (E - EL);
}

// Myelin left as a share of its healthy thickness, 0..1 -> C and G per cm.
export function sheath(left, f = FIBRE) {
  const healthy = Math.log(f.outer / f.axon);
  const now = Math.log((f.axon + left * (f.outer - f.axon)) / f.axon);
  const series = (a, b) => (a * b) / (a + b);
  const per = Math.PI * f.axon;
  return {
    c: now > 0 ? series((f.cMyelin * healthy) / now, f.cAxon * per) : f.cAxon * per,
    g: now > 0 ? series((f.gMyelin * healthy) / now, f.gAxon * per) : f.gAxon * per,
  };
}

// lesion: { left: myelin remaining 0..1, count: damaged internodes, at: first one }
// Returns peak and arrival time at every node, and frames if asked for.
export function run({ temp = 37, lesion = { left: 1, count: 0, at: 10 }, fibre = FIBRE, dt = 0.0005, tMax = 4, frames = 0, stim = 1 } = {}) {
  const f = fibre, S = f.segments, N = f.nodes, T = temp + 273.15;
  const n = (N - 1) * (S + 1) + 1, isNode = i => i % (S + 1) === 0;
  const C = new Float64Array(n), G = new Float64Array(n), V = new Float64Array(n).fill(REST), I = new Float64Array(n);
  const area = Math.PI * f.axon * f.node, dx = f.internode / S;
  const gSeg = (Math.PI * f.axon ** 2) / (4 * f.rho * dx);      // mS between segment centres
  const ga = new Float64Array(n - 1);
  for (let i = 0; i < n; i++) {
    if (isNode(i)) { C[i] = f.cNode * area; continue; }
    const k = Math.floor(i / (S + 1)), hurt = k >= lesion.at && k < lesion.at + lesion.count;
    const s = sheath(hurt ? lesion.left : 1, f);
    C[i] = s.c * dx; G[i] = s.g * dx;
  }
  for (let i = 0; i < n - 1; i++) ga[i] = isNode(i) || isNode(i + 1) ? 2 * gSeg : gSeg;

  const q = f.q10 ** ((temp - 20) / 10), pf = f.q10P ** ((temp - 20) / 10);
  const gate = Array.from({ length: N }, () => { const r = rates(0); return [0, 2, 4, 6].map(j => r[j] / (r[j] + r[j + 1])); });
  // The published leak balances at 20 C. Hold every node at the same rest at other temperatures.
  const hold = ionic(REST, ...gate[0], T, pf, f.kOpen);

  const steps = Math.round(tMax / dt), peak = new Float64Array(N).fill(-Infinity), arrive = new Float64Array(N).fill(NaN);
  const every = frames ? Math.max(1, Math.round(steps / frames)) : 0, shots = [];
  const a = new Float64Array(n), d = new Float64Array(n);
  for (let s = 0; s < steps; s++) {
    const t = s * dt;
    for (let k = 0, i = 0; k < N; k++, i += S + 1) {
      const g = gate[k], r = rates(V[i] - REST);
      for (let j = 0; j < 4; j++) {
        const A = r[2 * j] * q, B = r[2 * j + 1] * q, inf = A / (A + B);
        g[j] = inf + (g[j] - inf) * Math.exp(-dt * (A + B));
      }
      const i0 = ionic(V[i], ...g, T, pf, f.kOpen), i1 = ionic(V[i] + 0.01, ...g, T, pf, f.kOpen);
      G[i] = ((i1 - i0) / 0.01) * area;                          // linearised, solved implicitly
      I[i] = G[i] * V[i] - (i0 - hold) * area;
    }
    // stim is in units of 5 nA for 0.05 ms at the first node
    const push = t < 0.05 ? 5e-3 * stim : 0;
    for (let i = 0; i < n; i++) {
      const L = i ? ga[i - 1] : 0, Rr = i < n - 1 ? ga[i] : 0;
      const b = C[i] / dt + G[i] + L + Rr;
      const rhs = (C[i] / dt) * V[i] + (isNode(i) ? I[i] : G[i] * REST) + (i === 0 ? push : 0);
      const w = i ? b + L * a[i - 1] : b;
      a[i] = -Rr / w; d[i] = (rhs + (i ? L * d[i - 1] : 0)) / w;
    }
    V[n - 1] = d[n - 1];
    for (let i = n - 2; i >= 0; i--) V[i] = d[i] - a[i] * V[i + 1];
    for (let k = 0, i = 0; k < N; k++, i += S + 1) {
      if (V[i] > peak[k]) peak[k] = V[i];
      if (Number.isNaN(arrive[k]) && V[i] > -20) arrive[k] = t + dt;
    }
    if (every && s % every === 0) shots.push({ t, v: Float32Array.from({ length: N }, (_, k) => V[k * (S + 1)]) });
  }
  const far = N - 2;
  return { peak, arrive, shots, through: peak[far] > 0, nodeCount: N };
}

// m/s between two nodes.
export const speed = (r, a, b, f = FIBRE) => ((b - a) * (f.internode + f.node) * 10) / (r.arrive[b] - r.arrive[a]);

// Warmest temperature, to 0.05 C, at which the signal still gets through.
// null when it is already blocked at `lo`.
export function blockTemp(lesion, { lo = 15, hi = 60, fibre = FIBRE, step = 0.05 } = {}) {
  const ok = temp => run({ temp, lesion, fibre, dt: 0.001, stim: 2, tMax: temp < 25 ? 8 : 4 }).through;
  if (!ok(lo)) return null;
  if (ok(hi)) return Infinity;
  while (hi - lo > step) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
  return lo;
}
