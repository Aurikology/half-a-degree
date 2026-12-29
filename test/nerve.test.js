import test from 'node:test';
import assert from 'node:assert/strict';
import { run, blockTemp, speed, rates, sheath, FIBRE, REST } from '../nerve.js';

const hurt = (left = 0.1, count = 1) => ({ left, count, at: 10 });
const between = (x, lo, hi, what) => assert.ok(x >= lo && x <= hi, `${what}: ${x} not in ${lo}..${hi}`);

test('gates at rest match the published starting values', () => {
  const r = rates(0), inf = j => r[j] / (r[j] + r[j + 1]);
  between(inf(0), 0.0004, 0.0006, 'm'); between(inf(2), 0.82, 0.83, 'h');
  between(inf(4), 0.026, 0.028, 'n'); between(inf(6), 0.0045, 0.0053, 'p');
});

test('with no push, nothing happens', () => {
  for (const temp of [20, 37, 41]) for (const v of run({ temp, stim: 0, tMax: 1 }).peak) between(v, REST - 0.01, REST + 0.01, 'rest');
});

test('a healthy fibre carries a full-size signal at a steady speed', () => {
  const r = run({ temp: 20, dt: 0.001 });
  assert.ok(r.through);
  between(r.peak[10] - REST, 100, 120, 'spike height, mV');
  between(speed(r, 4, 9) / speed(r, 9, 14), 0.97, 1.03, 'steady speed');
});

test('losing myelin raises capacitance and leak, up to bare membrane', () => {
  let last = sheath(1);
  assert.ok(Math.abs(last.c / FIBRE.cMyelin - 1) < 0.01);
  for (const left of [0.5, 0.2, 0.05, 0]) { const s = sheath(left); assert.ok(s.c > last.c && s.g > last.g); last = s; }
});

test('half a degree: a damaged fibre works at 37.0 and fails at 37.5', () => {
  assert.ok(run({ temp: 37, lesion: hurt(), dt: 0.001 }).through);
  const hot = run({ temp: 37.5, lesion: hurt(), dt: 0.001 });
  assert.equal(hot.through, false);
  assert.ok(hot.peak[10] > 0 && hot.peak[12] < -20, 'stops at the damage, not before it');
});

test('the healthy fibre is fine at both, and in a high fever', () => {
  for (const temp of [37, 37.5, 41]) assert.ok(run({ temp, dt: 0.001 }).through);
});

test('heat speeds up healthy stretches and slows badly damaged ones', () => {
  const t = (temp, left) => { const r = run({ temp, lesion: hurt(left), dt: 0.001 }); return r.arrive[12] - r.arrive[9]; };
  assert.ok(t(37, 1) < t(33, 1)); assert.ok(t(37, 0.5) < t(33, 0.5)); assert.ok(t(37, 0.1) > t(33, 0.1));
});

test('a finer time step or finer grid moves the limit by less than 0.1 C', () => {
  const limit = (dt, segments) => { let lo = 36, hi = 38.5; while (hi - lo > 0.02) { const m = (lo + hi) / 2; if (run({ temp: m, lesion: hurt(), dt, fibre: { ...FIBRE, segments }, tMax: 2.5 }).through) lo = m; else hi = m; } return lo; };
  const base = limit(0.001, 8);
  between(limit(0.0005, 8) - base, -0.1, 0.1, 'time step'); between(limit(0.001, 16) - base, -0.1, 0.1, 'grid');
});

test('damage lowers the limit even when the uncertain constants change', () => {
  for (const change of [{ q10: 2.5 }, { q10: 3.5 }, { q10P: 1.3 }, { cMyelin: 1.2e-5 }, { cMyelin: 2e-5 }, { internode: 0.1 }]) {
    const fibre = { ...FIBRE, ...change }, at = left => blockTemp(hurt(left), { fibre, step: 0.5 });
    assert.ok(at(1) > at(0.1) + 5, JSON.stringify(change));
  }
});
