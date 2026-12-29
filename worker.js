import { run, FIBRE } from './nerve.js';
onmessage = ({ data: { id, temp, lesion, kOpen } }) => {
  const r = run({ temp, lesion, dt: 0.001, tMax: 3, frames: 240, fibre: { ...FIBRE, kOpen } });
  postMessage({ id, through: r.through, peak: [...r.peak], arrive: [...r.arrive], shots: r.shots });
};
