// 콘텐츠 생성: 캠페인/탑/투기장/미궁/토벌 적 편성, 방치 보상, 보상표
import { BIOMES, STAGES_PER_CHAPTER, IDLE_MAX_HOURS, MAIN_ELEMENTS, AI_NAMES, GEAR_SLOTS } from '../data/config.js';
import { HEROES, HERO_MAP, BOSSES, BOSS_LIST } from '../data/heroes.js';
import { unitSpec, calcStats, powerOf } from './hero.js';
import { S, heroGear as stateHeroGear } from './state.js';
import { mulberry32, hashStr, pick, shuffle, clamp } from './util.js';

// ───── 캠페인 구조 ─────
export function stageInfo(n) {
  const chapter = Math.floor((n - 1) / STAGES_PER_CHAPTER) + 1;
  const idx = ((n - 1) % STAGES_PER_CHAPTER) + 1;
  const biome = BIOMES[(chapter - 1) % BIOMES.length];
  const loop = Math.floor((chapter - 1) / BIOMES.length);
  const roman = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
  return {
    n, chapter, idx, biome, isBoss: idx === STAGES_PER_CHAPTER,
    label: `${chapter}-${idx}`,
    chapterName: `${chapter}장. ${biome.name}${loop > 0 ? (roman[loop] || ` ${loop + 1}`) : ''}`,
  };
}

// 적 강도 곡선 (끝없는 스테이지)
export function enemyScale(n) {
  const level = clamp(1 + Math.floor((n - 1) * 0.6), 1, 300);
  const tier = clamp(Math.floor(n / 30), 0, 14);
  let mult = 1 + Math.min(0.5, n * 0.001); // 적 장비 대체 보정
  if (n > 500) mult *= Math.pow(1.012, n - 500); // 무한 성장 구간
  return { level, tier, mult };
}

function enemyPool(els) {
  const pool = HEROES.filter(h => els.includes(h.element));
  return pool.length >= 5 ? pool : HEROES;
}

function arrange(defs) {
  // 수호자/전사를 전열에, 나머지를 후열에
  const order = defs.slice().sort((a, b) => rowPref(a) - rowPref(b));
  return order;
}
function rowPref(d) { return { guardian: 0, warrior: 1, assassin: 2, support: 4, mage: 3, ranger: 3 }[d.cls] ?? 3; }

export function campaignEnemies(n) {
  const info = stageInfo(n);
  const r = mulberry32(hashStr('stage' + n));
  const sc = enemyScale(n);
  const count = n <= 2 ? 3 : n <= 5 ? 4 : 5;
  const els = r() < 0.75 ? info.biome.els : MAIN_ELEMENTS;
  let pool = shuffle(enemyPool(els), r);
  if (pool.length < 5) pool = pool.concat(shuffle(HEROES, r));
  const team = [];
  if (info.isBoss) {
    const boss = BOSSES[info.biome.boss];
    const minions = arrange(pool.slice(0, 3));
    team.push(unitSpec(boss, { level: sc.level, tier: sc.tier, statMult: sc.mult * (n < 30 ? 0.75 : 1) }, 0));
    minions.forEach((d, i) => team.push(unitSpec(d, { level: Math.max(1, sc.level - 2), tier: sc.tier, statMult: sc.mult * 0.9 }, [1, 2, 4][i])));
    return team;
  }
  const defs = arrange(pool.slice(0, count));
  const slots = count === 3 ? [0, 2, 3] : count === 4 ? [0, 1, 2, 3] : [0, 1, 2, 3, 4];
  defs.forEach((d, i) => team.push(unitSpec(d, { level: sc.level, tier: sc.tier, statMult: sc.mult * (n <= 3 ? 0.7 : 1) }, slots[i])));
  return team;
}

// ───── 방치 보상 ─────
export function idleRates(cleared) {
  const n = Math.max(1, cleared);
  return {
    gold: 200 + 48 * n,
    exp: 170 + 42 * n,
    essence: 0.8 + 0.2 * n,
    pexp: 2 + 0.1 * n,
    gems: 0.33, // 시간당 20
    crystal: 0.08 + n * 0.0006,
  };
}
export function idleSeconds() {
  const max = IDLE_MAX_HOURS * 3600;
  return Math.min(max, Math.max(0, (Date.now() - S.campaign.idleStart) / 1000));
}
export function idleRewards(sec, cleared, seedKey = '') {
  const min = sec / 60;
  const r = idleRates(cleared);
  const rw = {
    gold: r.gold * min, exp: r.exp * min, essence: r.essence * min, pexp: r.pexp * min,
    gems: r.gems * min, crystal: r.crystal * min,
  };
  const rng = mulberry32(hashStr('idle' + seedKey));
  const hours = sec / 3600;
  // 장비 드랍: 시간당 1개
  const gearN = Math.floor(hours);
  if (gearN > 0) {
    rw.gear = [];
    for (let i = 0; i < gearN; i++) rw.gear.push(rollGear(cleared, rng));
  }
  if (hours >= 1) {
    rw.enhance = Math.floor(hours * 3);
    if (rng() < hours * 0.08) rw.scroll = 1;
    if (cleared >= 30 && rng() < hours * 0.05) rw.soulstone = 1;
    if (rng() < hours * 0.06) rw.escroll = 1;
  }
  return rw;
}
export function gearQualityFor(cleared, rng = Math.random) {
  const base = Math.min(5, Math.floor(cleared / 40));
  const roll = rng();
  let q = base;
  if (roll < 0.15 && q < 5) q++;
  else if (roll > 0.75 && q > 0) q--;
  return q;
}
export function rollGear(cleared, rng = Math.random) {
  const slots = Object.keys(GEAR_SLOTS);
  return { slot: slots[Math.floor(rng() * slots.length)], q: gearQualityFor(cleared, rng), el: rng() < 0.5 ? MAIN_ELEMENTS[Math.floor(rng() * 4)] : null };
}

export function stageFirstReward(n) {
  const info = stageInfo(n);
  const rw = { gold: 300 + 90 * n, exp: 250 + 70 * n, essence: 10 + n * 1.2, pexp: 20 + n * 2, gems: info.isBoss ? 150 : 25 };
  if (info.isBoss) { rw.scroll = 1; rw.gear = [rollGear(n + 15)]; }
  if (n % 5 === 0 && !info.isBoss) rw.crystal = 10 + Math.floor(n / 5);
  return rw;
}

// ───── 시련의 탑 ─────
export function towerEnemies(f) {
  const n = 6 + Math.floor(f * 1.7);
  const r = mulberry32(hashStr('tower' + f));
  const sc = enemyScale(n);
  const isBoss = f % 10 === 0;
  let pool = shuffle(HEROES, r);
  const team = [];
  if (isBoss) {
    const boss = BOSS_LIST[Math.floor(f / 10 - 1) % BOSS_LIST.length];
    team.push(unitSpec(boss.id === 'sovereign' ? BOSSES.lich : boss, { level: sc.level, tier: sc.tier, statMult: sc.mult * 1.05 }, 0));
    arrange(pool.slice(0, 4)).forEach((d, i) => team.push(unitSpec(d, { level: sc.level, tier: sc.tier, statMult: sc.mult }, i + 1)));
  } else {
    arrange(pool.slice(0, 5)).forEach((d, i) => team.push(unitSpec(d, { level: sc.level, tier: sc.tier, statMult: sc.mult * 1.05 }, i)));
  }
  return team;
}
export function towerReward(f) {
  const rw = { gold: 800 + 150 * f, exp: 600 + 120 * f, essence: 20 + f * 2, crystal: 3 + Math.floor(f / 4) };
  if (f % 5 === 0) rw.gems = 100;
  if (f % 10 === 0) { rw.tstone = 3 + Math.floor(f / 20); rw.scroll = 1; rw.soulstone = f % 20 === 0 ? 1 : 0; }
  return rw;
}

// ───── 플레이어 영웅 스펙 ─────
export function playerUnitOpts(id, extra = {}) {
  const h = S.heroes[id];
  return { level: effectiveLevel(id), tier: h.tier, gear: stateHeroGear(id), engrave: h.engrave, key: id, ...extra };
}
export function playerTeam(ids, extraFn) {
  const team = [];
  ids.forEach((id, slot) => {
    if (!id || !S.heroes[id]) return;
    const extra = extraFn ? extraFn(id) : {};
    team.push(unitSpec(HERO_MAP[id], playerUnitOpts(id, extra), slot));
  });
  return team;
}
export function heroPower(id) {
  const h = S.heroes[id];
  if (!h) return 0;
  return powerOf(calcStats(HERO_MAP[id], playerUnitOpts(id)));
}
export function teamPower(ids) { return ids.filter(Boolean).reduce((s, id) => s + heroPower(id), 0); }

// 공명: 상위 5명 레벨 중 최저값 → 나머지 영웅에게 공유
export function resonanceInfo() {
  const ids = Object.keys(S.heroes);
  if (ids.length < 6 || S.campaign.cleared < 16) return { level: 0, top: [] };
  const sorted = ids.slice().sort((a, b) => S.heroes[b].level - S.heroes[a].level);
  const top = sorted.slice(0, 5);
  return { level: S.heroes[top[4]].level, top };
}
let _resCache = { t: 0, v: null };
export function effectiveLevel(id) {
  const h = S.heroes[id];
  const now = performance.now ? performance.now() : Date.now();
  if (!_resCache.v || now - _resCache.t > 300) _resCache = { t: now, v: resonanceInfo() };
  const ri = _resCache.v;
  if (!ri.level || ri.top.includes(id)) return h.level;
  const cap = [20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300][h.tier];
  return Math.max(h.level, Math.min(ri.level, cap));
}
export function invalidateResonance() { _resCache.v = null; }

// ───── 투기장 상대 ─────
export function genArenaOpponents(myPower, rating) {
  const out = [];
  const r = Math.random;
  for (let i = 0; i < 3; i++) {
    const factor = [0.82, 0.98, 1.15][i] * (0.95 + r() * 0.1);
    const target = Math.max(500, myPower * factor);
    const heroes = arrange(shuffle(HEROES).slice(0, 5));
    // 목표 전투력에 맞는 레벨 탐색
    let lv = 1;
    const tier = clamp(Math.floor(target / 9000), 1, 12);
    for (let L = 1; L <= 300; L += 2) {
      const p = heroes.reduce((s, d) => s + powerOf(calcStats(d, { level: L, tier })), 0);
      lv = L; if (p >= target) break;
    }
    out.push({
      name: pick(AI_NAMES) + (Math.floor(r() * 90) + 10),
      rating: Math.max(800, Math.round(rating + [-90, 0, 110][i] + (r() * 60 - 30))),
      heroes: heroes.map(h => h.id), level: lv, tier, avatar: heroes[0].id,
      power: Math.round(heroes.reduce((s, d) => s + powerOf(calcStats(d, { level: lv, tier })), 0)),
    });
  }
  return out;
}
export function arenaTeam(op) {
  return op.heroes.map((id, i) => unitSpec(HERO_MAP[id], { level: op.level, tier: op.tier }, i));
}
export function arenaRank(rating) {
  const ranks = [
    { min: 0, name: '브론즈', color: '#c98a52' }, { min: 1100, name: '실버', color: '#c7d1dc' },
    { min: 1300, name: '골드', color: '#ffcc4d' }, { min: 1550, name: '플래티넘', color: '#5ff0d8' },
    { min: 1800, name: '다이아몬드', color: '#7fc4ff' }, { min: 2100, name: '마스터', color: '#d48cff' },
    { min: 2500, name: '그랜드마스터', color: '#ff6a6a' },
  ];
  let cur = ranks[0];
  for (const rk of ranks) if (rating >= rk.min) cur = rk;
  return cur;
}

// ───── 미궁 ─────
export function labyEnemies(power, depth, kind, seed) {
  const r = mulberry32(hashStr('laby' + seed + depth));
  const scale = kind === 'boss' ? 1.15 : kind === 'elite' ? 1.0 : 0.72 + depth * 0.03;
  const target = power * scale;
  const heroes = arrange(shuffle(HEROES, r).slice(0, kind === 'boss' ? 4 : 5));
  const tier = clamp(Math.floor(target / 9000), 1, 12);
  let lv = 1;
  for (let L = 1; L <= 300; L += 2) {
    const p = heroes.reduce((s, d) => s + powerOf(calcStats(d, { level: L, tier })), 0) * (kind === 'boss' ? 1.6 : 1);
    lv = L; if (p >= target) break;
  }
  const team = [];
  if (kind === 'boss') {
    team.push(unitSpec(BOSSES.minotaur, { level: lv, tier, statMult: 0.55 }, 0));
    heroes.forEach((d, i) => team.push(unitSpec(d, { level: lv, tier }, i + 1)));
  } else heroes.forEach((d, i) => team.push(unitSpec(d, { level: lv, tier }, i)));
  return team;
}

// ───── 토벌 (레이드) ─────
export function raidBoss() {
  const n = Math.max(10, S.campaign.cleared);
  const sc = enemyScale(n + 20);
  const spec = unitSpec(BOSSES.sovereign, { level: sc.level, tier: sc.tier, statMult: sc.mult }, 0);
  spec.stats.hp *= 200; // 사실상 쓰러지지 않는 보스
  spec.stats.def *= 0.8;
  return [spec];
}
export const RAID_TIERS = [
  { dmg: 0.02, reward: { raidcoin: 50, gold: 20000 } },
  { dmg: 0.05, reward: { raidcoin: 80, gems: 50 } },
  { dmg: 0.1, reward: { raidcoin: 120, essence: 500 } },
  { dmg: 0.2, reward: { raidcoin: 180, gems: 100 } },
  { dmg: 0.35, reward: { raidcoin: 250, tstone: 5 } },
  { dmg: 0.5, reward: { raidcoin: 350, scroll: 1 } },
];
