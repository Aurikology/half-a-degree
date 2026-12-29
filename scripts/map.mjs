// Works out the warmest temperature each fibre can take. Writes map.json.
// Runs one process per line so it finishes in a few minutes.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { blockTemp, FIBRE } from '../nerve.js';

const LEFT = [1, 0.7, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.12, 0.1, 0.08, 0.06, 0.05, 0.04, 0.03, 0.02];
const LINES = [[1, 1], [2, 1], [3, 1], [1, 0.5], [2, 0.5], [3, 0.5]]; // [damaged stretches, potassium channels open]
if (process.argv[2]) {
  const [count, kOpen] = process.argv.slice(2).map(Number);
  console.log(JSON.stringify({ count, kOpen, temps: LEFT.map(left => {
    const b = blockTemp({ left, count, at: 10 }, { fibre: { ...FIBRE, kOpen }, step: 0.1 });
    return b === null ? null : +b.toFixed(1);
  }) }));
} else {
  const lines = await Promise.all(LINES.map(l => new Promise(done => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), ...l.map(String)]); let s = '';
    p.stdout.on('data', d => { s += d; }); p.on('close', () => done(JSON.parse(s)));
  })));
  writeFileSync(new URL('../map.json', import.meta.url), JSON.stringify({ left: LEFT, lines }) + '\n');
  for (const l of lines) console.log(l.count, l.kOpen, l.temps.join(' '));
}
