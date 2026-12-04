import { drawNames } from '../src/lib/exchanges-core.js';
for (let n = 2; n <= 12; n++) for (let k = 0; k < 2000; k++) {
  const pairs = drawNames([...Array(n).keys()]);
  const givers = new Set(pairs.map(p => p[0])), recv = new Set(pairs.map(p => p[1]));
  if (pairs.some(([g, r]) => g === r) || givers.size !== n || recv.size !== n) throw new Error('bad draw');
}
console.log('✓ draw: 22,000 draws, no self-picks, everyone gives & receives once');
