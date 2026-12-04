import { HEROES, BOSSES } from '../js/data/heroes.js';
import { Battle } from '../js/core/battle.js';
import { unitSpec } from '../js/core/hero.js';
const pickN = (n) => { const a = HEROES.slice().sort(() => Math.random() - .5); return a.slice(0, n); };
// 역할 순서대로 전열/후열에 배치 (수호자·전사 앞, 지원가 뒤)
const PREF = { guardian: 0, warrior: 1, assassin: 2, mage: 3, ranger: 3, support: 4 };
function team(heroes, level, tier) { return heroes.slice().sort((a, b) => PREF[a.cls] - PREF[b.cls]).map((h, i) => unitSpec(h, { level, tier }, i)); }
let wins = 0, rounds = [], turns = [], timeouts = 0, N = 300, errs = 0;
for (let i = 0; i < N; i++) {
  try {
    const b = new Battle(team(pickN(5), 50, 4), team(pickN(5), 50, 4));
    const r = b.runToEnd();
    if (r.winner === 0) wins++;
    rounds.push(r.rounds); turns.push(r.turns); if (r.timeout) timeouts++;
  } catch (e) { errs++; if (errs < 3) console.error(e); }
}
rounds.sort((a, b) => a - b); turns.sort((a, b) => a - b);
console.log('mirror lv50 winrate', (wins / N).toFixed(2), 'rounds median', rounds[N >> 1], 'p10', rounds[N / 10 | 0], 'p90', rounds[N * 0.9 | 0], 'turns median', turns[N >> 1], 'timeouts', timeouts, 'errs', errs);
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
