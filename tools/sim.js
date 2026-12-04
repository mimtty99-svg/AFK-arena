import { HEROES, BOSSES } from '../js/data/heroes.js';
import { Battle } from '../js/core/battle.js';
import { unitSpec } from '../js/core/hero.js';
const pickN = (n) => { const a = HEROES.slice().sort(() => Math.random() - .5); return a.slice(0, n); };
function team(heroes, level, tier) { return heroes.map((h, i) => unitSpec(h, { level, tier }, i)); }
let wins = 0, times = [], N = 300, errs = 0;
for (let i = 0; i < N; i++) {
  try {
    const b = new Battle(team(pickN(5), 50, 4), team(pickN(5), 50, 4));
    const r = b.runToEnd();
    if (r.winner === 0) wins++;
    times.push(r.time);
  } catch (e) { errs++; if (errs < 3) console.error(e); }
}
times.sort((a, b) => a - b);
console.log('mirror lv50 winrate', (wins / N).toFixed(2), 'median time', times[N >> 1].toFixed(1), 'p10', times[N / 10 | 0].toFixed(1), 'p90', times[N * 0.9 | 0].toFixed(1), 'timeouts', times.filter(t => t >= 90).length, 'errs', errs);
// level advantage
for (const [la, lb] of [[50, 55], [50, 60], [50, 45], [100, 110]]) {
  let w = 0; for (let i = 0; i < 200; i++) { const b = new Battle(team(pickN(5), la, 4), team(pickN(5), lb, 4)); if (b.runToEnd().winner === 0) w++; }
  console.log(`lv${la} vs lv${lb}: ${(w / 200).toFixed(2)}`);
}
// per-hero winrate (hero in team A, random rest), equal level
const stats = {};
for (const h of HEROES) {
  let w = 0; const n = 60;
  for (let i = 0; i < n; i++) {
    const others = pickN(6).filter(x => x.id !== h.id).slice(0, 4);
    const tA = [h, ...others]; 
    const b = new Battle(team(tA, 60, 5), team(pickN(5), 60, 5));
    if (b.runToEnd().winner === 0) w++;
  }
  stats[h.id] = w / n;
}
const sorted = Object.entries(stats).sort((a, b) => b[1] - a[1]);
console.log('TOP', sorted.slice(0, 8).map(([k, v]) => k + ':' + v.toFixed(2)).join(' '));
console.log('BOT', sorted.slice(-8).map(([k, v]) => k + ':' + v.toFixed(2)).join(' '));
