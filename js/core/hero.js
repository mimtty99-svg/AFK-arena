// 영웅 성장 공식: 능력치, 레벨업 비용, 승급, 장비, 전투력
import { CLASSES, RARITY, TIERS, PASSIVE_UNLOCK, GEAR_MAIN, GEAR_SLOTS, ASCEND_COST } from '../data/config.js';
import { HERO_MAP, BOSSES } from '../data/heroes.js';

export function levelMult(lv) {
  const x = lv - 1;
  return 1 + x * 0.07 + x * x * 0.00035;
}

export function tierCap(tier) { return TIERS[Math.min(tier, TIERS.length - 1)].cap; }

export function levelCost(lv) {
  // lv -> lv+1 비용
  return {
    gold: Math.floor(40 * Math.pow(lv, 1.62) + 60),
    exp: Math.floor(55 * Math.pow(lv, 1.66) + 80),
    essence: lv >= 20 ? Math.floor(1.6 * Math.pow(lv - 19, 1.32) + 4) : 0,
  };
}
export function totalLevelCost(from, to) {
  const c = { gold: 0, exp: 0, essence: 0 };
  for (let l = from; l < to; l++) { const k = levelCost(l); c.gold += k.gold; c.exp += k.exp; c.essence += k.essence; }
  return c;
}

export function unlockedPassives(def, tier) {
  if (def.isBoss) return [];
  const req = PASSIVE_UNLOCK[def.rarity] || PASSIVE_UNLOCK.SSR;
  return def.passives.filter((p, i) => tier >= req[i]);
}
export function passiveReqTier(def, i) {
  return (PASSIVE_UNLOCK[def.rarity] || PASSIVE_UNLOCK.SSR)[i];
}

export function skillMultFor(tier, engrave = 0) {
  const star = TIERS[tier]?.star || 0;
  return 1 + star * 0.08 + (tier >= 9 ? 0.05 : 0) + engrave * 0.01;
}

// 장비 아이템 → 보너스
export function gearBonus(items, heroEl) {
  const b = { atk: 0, hp: 0, def: 0, haste: 0 };
  for (const it of items) {
    if (!it) continue;
    const main = GEAR_SLOTS[it.slot].main;
    let v = GEAR_MAIN[main][it.q] * (1 + 0.12 * (it.star || 0));
    if (it.el && it.el === heroEl) v *= 1.25;
    b[main] += v;
    // 보조 능력치
    if (it.slot === 'armor') b.hp += v * 0.5;
    if (it.slot === 'boots') b.hp += GEAR_MAIN.hp[it.q] * 0.4 * (1 + 0.12 * (it.star || 0));
    if (it.slot === 'helmet') b.def += v * 0.3;
  }
  return b;
}
export function gearScore(it, heroEl) {
  if (!it) return 0;
  let s = (it.q + 1) * 100 + (it.star || 0) * 18;
  if (heroEl && it.el === heroEl) s += 45;
  return s;
}

// 핵심: 영웅 능력치 계산
// opts: { level, tier, gear: [items], engrave, extra: {atk,hp,...} }
export function calcStats(def, opts = {}) {
  const c = CLASSES[def.cls];
  const lv = opts.level || 1;
  const tier = opts.tier ?? 0;
  const rar = RARITY[def.rarity] || RARITY.SSR;
  let rmult = rar.mult;
  if (def.element === 'radiant' || def.element === 'void') rmult += 0.04;
  const m = levelMult(lv) * TIERS[Math.min(tier, 14)].mult * rmult * (1 + (opts.engrave || 0) * 0.02);
  const s = {
    hp: c.hp * m, atk: c.atk * m, def: c.def * m,
    aspd: c.aspd, crit: c.crit, critDmg: 0, dodge: c.dodge, haste: 0, lifesteal: 0, dmgRed: 0,
  };
  if (def.isBoss) { s.hp *= def.hpMult; s.atk *= def.atkMult; s.def *= 1.3; }
  // 장비
  if (opts.gear) {
    const g = gearBonus(opts.gear, def.element);
    s.atk *= 1 + g.atk; s.hp *= 1 + g.hp; s.def *= 1 + g.def; s.haste += g.haste;
  }
  // 패시브 상시 능력치
  for (const p of unlockedPassives(def, tier)) {
    if (p.trigger !== 'stat') continue;
    const st = p.stats;
    if (st.atk) s.atk *= 1 + st.atk;
    if (st.hp) s.hp *= 1 + st.hp;
    if (st.def) s.def *= 1 + st.def;
    for (const k of ['crit', 'critDmg', 'dodge', 'haste', 'lifesteal', 'dmgRed']) if (st[k]) s[k] += st[k];
  }
  // 외부 보너스 (미궁 유물 등)
  if (opts.extra) {
    const x = opts.extra;
    if (x.atk) s.atk *= 1 + x.atk;
    if (x.hp) s.hp *= 1 + x.hp;
    if (x.def) s.def *= 1 + x.def;
    for (const k of ['crit', 'critDmg', 'dodge', 'haste', 'lifesteal', 'dmgRed']) if (x[k]) s[k] += x[k];
  }
  if (opts.statMult) { s.hp *= opts.statMult; s.atk *= opts.statMult; s.def *= opts.statMult; }
  return s;
}

export function powerOf(s) {
  const dps = s.atk * (1 + s.crit * (0.5 + s.critDmg)) * (1 + s.haste) / s.aspd;
  return Math.round(dps * 9 + s.hp * 0.55 + s.def * 4.5);
}

// 전투 유닛 스펙 생성
export function unitSpec(def, opts, slot) {
  const tier = opts.tier ?? 0;
  return {
    def, slot, level: opts.level, tier,
    stats: calcStats(def, opts),
    passives: unlockedPassives(def, tier).filter(p => p.trigger !== 'stat'),
    skillMult: skillMultFor(tier, opts.engrave) * (opts.skillMult || 1),
    hpFrac: opts.hpFrac, energy: opts.energy || 0, key: opts.key,
  };
}

export function ascendCost(toTier) { return ASCEND_COST[toTier] || null; }

export function heroDef(id) { return HERO_MAP[id] || BOSSES[id]; }

export const ENGRAVE_MAX = 999;
export function engraveCost(lv) {
  return { tstone: 5 + Math.floor(lv / 2), gold: Math.floor(200000 * Math.pow(1.08, lv)) };
}
