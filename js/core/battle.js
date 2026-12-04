// ASTERIA — 턴제 전투 엔진 (헤드리스, 렌더러와 분리)
// 속도 기반 행동 게이지: 게이지가 먼저 가득 찬 유닛부터 한 번씩 행동한다.
// 행동 = 일반 공격 / 스킬(재사용 대기) / 궁극기(에너지 100)
import { hasAdvantage, ADV_BONUS, CLASSES } from '../data/config.js';
import { activeSkill, secToTurns, everyToTurns } from '../data/skills.js';
import { mulberry32, clamp } from './util.js';

export const TB = {
  scale: { basic: 5.0, skill: 5.0, ult: 3.8, passive: 3.2 },
  dotScale: 3.0,          // 지속 피해/회복 총량 = 공격력 × 계수 × 초 × dotScale
  energy: { basic: 30, skill: 20 },
  gauge: 1000,
  roundT: 11.5,           // 속도 87 유닛이 한 번 행동하는 시간 = 1라운드
  maxRounds: 15,
  enrageFrom: 10,
};

const SINGLE_ENEMY = ['front', 'back', 'random', 'lowest', 'highestAtk', 'randomN'];
const SINGLE_ALLY = ['ally', 'allyLowest', 'allyLowestN'];

// 팀 시너지 계산 (원소 공명 + 직업 시너지)
export function teamSynergy(members) {
  const res = { atk: 0, hp: 0, def: 0, crit: 0, haste: 0, skillDmg: 0, healBonus: 0, labels: [] };
  if (!members.length) return res;
  const counts = {};
  let wild = 0;
  for (const m of members) {
    if (m.element === 'radiant' || m.element === 'void') wild++;
    else counts[m.element] = (counts[m.element] || 0) + 1;
  }
  const groups = Object.values(counts).sort((a, b) => b - a);
  const top = (groups[0] || 0) + wild;
  const second = groups[1] || 0;
  let eAtk = 0, eHp = 0, label = '';
  if (top >= 5) { eAtk = 0.18; eHp = 0.22; label = '완전 공명 (5)'; }
  else if (top === 4) { eAtk = 0.12; eHp = 0.15; label = '강한 공명 (4)'; }
  else if (top === 3 && second >= 2) { eAtk = 0.12; eHp = 0.15; label = '이중 공명 (3+2)'; }
  else if (top === 3) { eAtk = 0.08; eHp = 0.10; label = '공명 (3)'; }
  else if (top === 2 && second === 2) { eAtk = 0.05; eHp = 0.06; label = '약한 공명 (2+2)'; }
  if (label) { res.atk += eAtk; res.hp += eHp; res.labels.push({ kind: 'element', name: '원소 ' + label, desc: `공격력 +${Math.round(eAtk * 100)}%, 체력 +${Math.round(eHp * 100)}%` }); }

  const cc = {};
  for (const m of members) cc[m.cls] = (cc[m.cls] || 0) + 1;
  const CLASS_SYN = {
    guardian: { k: 'def', v: 0.15, d: '방어력 +15%' },
    warrior:  { k: 'atk', v: 0.06, d: '공격력 +6%' },
    assassin: { k: 'crit', v: 0.08, d: '치명타 +8%' },
    ranger:   { k: 'haste', v: 0.08, d: '속도 +8%' },
    mage:     { k: 'skillDmg', v: 0.10, d: '궁극기 피해 +10%' },
    support:  { k: 'healBonus', v: 0.15, d: '치유량 +15%' },
  };
  for (const [cls, n] of Object.entries(cc)) {
    if (n >= 2 && CLASS_SYN[cls]) {
      const s = CLASS_SYN[cls];
      res[s.k] += s.v;
      res.labels.push({ kind: 'class', cls, name: `${CLASSES[cls].name} 시너지`, desc: s.d });
    }
  }
  if (Object.keys(cc).length >= 5) {
    res.atk += 0.05; res.hp += 0.05; res.def += 0.05;
    res.labels.push({ kind: 'class', name: '균형의 진형', desc: '공격력·체력·방어력 +5%' });
  }
  return res;
}

let UID = 0;
function makeUnit(spec, side, syn) {
  const d = spec.def;
  const s = { ...spec.stats };
  s.atk *= 1 + syn.atk; s.hp *= 1 + syn.hp; s.def *= 1 + syn.def;
  s.crit += syn.crit; s.haste += syn.haste;
  const u = {
    uid: (side === 0 ? 'A' : 'B') + spec.slot + '_' + (UID++),
    side, slot: spec.slot, row: spec.slot < 2 ? 'front' : 'back',
    heroId: d.id, name: d.name, element: d.element, cls: d.cls, img: d.img, isBoss: !!d.isBoss,
    melee: !!CLASSES[d.cls]?.melee,
    level: spec.level || 1, tier: spec.tier || 0,
    base: s, maxHp: Math.max(1, Math.round(s.hp)),
    hp: 0, shield: 0, energy: clamp(spec.energy || 0, 0, 100),
    spd: 100 / Math.sqrt(s.aspd || 1.3), gauge: 0, turns: 0,
    stun: 0, silence: 0, cd: 1,
    buffs: [], dots: [], hots: [],
    ult: d.ult, skill: activeSkill(d),
    passives: spec.passives || [], skillMult: (spec.skillMult || 1) * (1 + syn.skillDmg), healBonus: syn.healBonus,
    basicTarget: d.basic || (d.cls === 'assassin' ? 'back' : 'front'),
    alive: true, once: {},
    dmgDealt: 0, dmgTaken: 0, healDone: 0,
    key: spec.key || null,
  };
  u.hp = Math.max(1, Math.round(u.maxHp * (spec.hpFrac == null ? 1 : spec.hpFrac)));
  return u;
}

export class Battle {
  constructor(teamA, teamB, opts = {}) {
    this.rng = mulberry32(opts.seed ?? Math.floor(Math.random() * 1e9));
    this.maxRounds = opts.maxRounds ?? TB.maxRounds;
    this.manual = !!opts.manual;
    this.mode = opts.mode || 'campaign';
    this.T = 0; this.round = 1; this.turnCount = 0;
    this.events = [];
    this.over = false;
    this.winner = null;
    this.actor = null;
    this.synA = teamSynergy(teamA.map(x => x.def));
    this.synB = teamSynergy(teamB.map(x => x.def));
    this.units = [
      ...teamA.map(sp => makeUnit(sp, 0, this.synA)),
      ...teamB.map(sp => makeUnit(sp, 1, this.synB)),
    ];
    for (const u of this.units) u.gauge = this.rng() * 220;
    this.started = false;
  }
  emit(e) { e.round = this.round; this.events.push(e); }
  drain() { const e = this.events; this.events = []; return e; }
  alive(side) { return this.units.filter(u => u.side === side && u.alive); }
  enemiesOf(u) { return this.alive(1 - u.side); }
  alliesOf(u) { return this.alive(u.side); }
  unit(uid) { return this.units.find(u => u.uid === uid); }

  get(u, stat) {
    let add = 0;
    for (const b of u.buffs) if (b.stat === stat) add += b.val;
    switch (stat) {
      case 'atk': return u.base.atk * Math.max(0.25, 1 + add);
      case 'def': return u.base.def * Math.max(0.2, 1 + add);
      case 'haste': return clamp((u.base.haste || 0) + add, -0.6, 2.5);
      case 'crit': return clamp((u.base.crit || 0) + add, 0, 1);
      case 'dodge': return clamp((u.base.dodge || 0) + add, 0, 0.6);
      case 'lifesteal': return clamp((u.base.lifesteal || 0) + add, 0, 1);
      case 'dmgRed': return clamp((u.base.dmgRed || 0) + add, -0.5, 0.75);
      case 'dmgTaken': return clamp(add, -0.5, 1.5);
      default: return add;
    }
  }
  speed(u) { return u.spd * (1 + this.get(u, 'haste')); }

  start() {
    if (this.started) return;
    this.started = true;
    this.emit({ type: 'start' });
    for (const u of this.units) this.firePassives(u, 'start', { scale: TB.scale.passive });
  }

  // ───── 턴 순서 ─────
  nextActor() {
    if (this.over) return null;
    if (!this.started) this.start();
    if (this.over) return null;
    const alive = this.units.filter(u => u.alive);
    let best = null, bt = Infinity;
    for (const u of alive) {
      const s = this.speed(u), t = (TB.gauge - u.gauge) / s;
      if (t < bt - 1e-9 || (Math.abs(t - bt) < 1e-9 && s > this.speed(best))) { bt = t; best = u; }
    }
    if (!best) return null;
    bt = Math.max(0, bt);
    for (const u of alive) u.gauge += this.speed(u) * bt;
    this.T += bt;
    const round = Math.floor(this.T / TB.roundT) + 1;
    if (round > this.maxRounds) { this.timeout = true; this.finish(1); return null; }
    if (round !== this.round) { this.round = round; this.emit({ type: 'round', round }); }
    best.gauge = 0;
    this.actor = best;
    this.turnCount++;
    return best;
  }
  // 다가올 행동 순서 미리보기 (현재 상태 기준)
  previewQueue(n = 8) {
    const sim = this.units.filter(u => u.alive).map(u => ({ uid: u.uid, g: u.gauge, s: this.speed(u) }));
    const out = [];
    if (!sim.length) return out;
    for (let k = 0; k < n; k++) {
      let best = null, bt = Infinity;
      for (const x of sim) { const t = (TB.gauge - x.g) / x.s; if (t < bt - 1e-9 || (Math.abs(t - bt) < 1e-9 && x.s > best.s)) { bt = t; best = x; } }
      bt = Math.max(0, bt);
      for (const x of sim) x.g += x.s * bt;
      best.g = 0; out.push(best.uid);
    }
    return out;
  }

  // 턴 시작: 지속 피해/회복, 주기형 패시브, 기절 처리. 행동 가능하면 true
  beginTurn(u) {
    this.emit({ type: 'turn', src: u.uid });
    u.turns++;
    for (const d of u.dots) {
      if (!u.alive) break;
      const dmg = d.per * (1 - this.get(u, 'dmgRed')) * (1 + this.get(u, 'dmgTaken'));
      this.applyDamage(d.src, u, Math.max(1, Math.round(dmg)), { kind: 'dot', status: d.kind });
      d.left--;
    }
    if (!u.alive || this.over) return false;
    u.dots = u.dots.filter(d => d.left > 0);
    for (const ht of u.hots) { this.heal(ht.src, u, ht.per); ht.left--; }
    u.hots = u.hots.filter(ht => ht.left > 0);
    for (const p of u.passives) {
      if (p.trigger !== 'timer') continue;
      if (u.turns % everyToTurns(p.every) === 0) {
        this.emit({ type: 'passive', src: u.uid, name: p.name });
        this.applyEffects(u, p.effects, { scale: TB.scale.passive });
        if (this.over) return false;
      }
    }
    if (u.stun > 0) { u.stun--; this.emit({ type: 'skip', src: u.uid, why: 'stun' }); return false; }
    return u.alive && !this.over;
  }
  endTurn(u) {
    if (u && u.alive) {
      for (const b of u.buffs) b.left--;
      u.buffs = u.buffs.filter(b => b.left > 0);
      if (u.cd > 0) u.cd--;
      if (u.silence > 0) u.silence--;
    }
    this.actor = null;
    this.emit({ type: 'turnEnd', src: u?.uid });
    this.checkEnd();
  }

  options(u) {
    return {
      basic: { ready: true },
      skill: { ready: u.cd <= 0 && u.silence <= 0, cd: u.cd, name: u.skill.name },
      ult: { ready: u.energy >= 100 && u.silence <= 0, name: u.ult.name },
    };
  }
  // 수동 조작: 직접 고를 수 있는 대상 (없으면 자동 대상)
  targetsFor(u, kind) {
    let tgt;
    if (kind === 'basic') tgt = 'front';
    else { const fx = (kind === 'ult' ? u.ult : u.skill).effects[0]; tgt = fx?.target; }
    if (SINGLE_ENEMY.includes(tgt)) return { side: 1 - u.side, list: this.enemiesOf(u) };
    if (SINGLE_ALLY.includes(tgt)) return { side: u.side, list: this.alliesOf(u) };
    return null;
  }
  defaultTarget(u, kind) {
    const t = this.targetsFor(u, kind);
    if (!t) return null;
    let sel;
    if (kind === 'basic') sel = u.basicTarget;
    else sel = (kind === 'ult' ? u.ult : u.skill).effects[0].target;
    if (sel === 'randomN') sel = 'random';
    if (sel === 'allyLowestN') sel = 'allyLowest';
    const r = this.resolve(u, sel, {});
    return r[0] || t.list[0] || null;
  }
  autoDecide(u) {
    const o = this.options(u);
    if (o.ult.ready) return { kind: 'ult' };
    if (o.skill.ready) return { kind: 'skill' };
    return { kind: 'basic' };
  }

  act(u, kind, targetUid) {
    if (this.over || !u.alive) return;
    const chosen = targetUid ? this.unit(targetUid) : null;
    if (kind === 'ult' && !(u.energy >= 100 && u.silence <= 0)) kind = 'basic';
    if (kind === 'skill' && !(u.cd <= 0 && u.silence <= 0)) kind = 'basic';
    if (kind === 'basic') {
      let t = chosen && chosen.alive && chosen.side !== u.side ? chosen : null;
      if (!t) t = this.resolve(u, u.basicTarget, {})[0];
      if (!t) return;
      this.emit({ type: 'cast', src: u.uid, kind: 'basic', name: '일반 공격', targets: [t.uid], ally: false });
      this.damage(u, t, 1.0, { dodgeable: true, kind: 'basic', scale: TB.scale.basic });
      if (u.alive) u.energy = Math.min(100, u.energy + TB.energy.basic);
      this.firePassives(u, 'basic', { prev: [t], scale: TB.scale.passive });
      return;
    }
    const sk = kind === 'ult' ? u.ult : u.skill;
    if (kind === 'ult') u.energy = 0;
    else u.cd = u.skill.cd;
    const first = sk.effects[0];
    const prim = first && first.t !== 'revive' ? this.resolve(u, first.target || 'prev', { chosen }, first.n) : [];
    this.emit({ type: 'cast', src: u.uid, kind, name: sk.name, targets: prim.map(x => x.uid), ally: prim.length > 0 && prim.every(x => x.side === u.side), aoe: prim.length > 1 });
    this.applyEffects(u, sk.effects, { isUlt: kind === 'ult', scale: kind === 'ult' ? TB.scale.ult : TB.scale.skill, chosen, firstTargets: prim });
    if (kind === 'skill' && u.alive) u.energy = Math.min(100, u.energy + TB.energy.skill);
  }

  // ───── 대상 선정 ─────
  resolve(caster, target, ctx, n) {
    const en = this.enemiesOf(caster), al = this.alliesOf(caster);
    const r = this.rng;
    const ch = ctx.chosen && ctx.chosen.alive ? ctx.chosen : null;
    const chE = ch && ch.side !== caster.side ? ch : null;
    const chA = ch && ch.side === caster.side ? ch : null;
    const front = (list) => { const f = list.filter(x => x.row === 'front'); return f.length ? f : list; };
    const back = (list) => { const b = list.filter(x => x.row === 'back'); return b.length ? b : list; };
    const one = (list) => list.length ? [list[Math.floor(r() * list.length)]] : [];
    const nOf = (list, k) => { const a = list.slice(); const out = []; while (a.length && out.length < k) out.push(a.splice(Math.floor(r() * a.length), 1)[0]); return out; };
    switch (target) {
      case 'front': {
        if (chE) return [chE];
        const f = front(en); if (!f.length) return [];
        const lane = caster.slot % 2;
        const same = f.filter(x => x.slot % 2 === lane);
        return one(same.length ? same : f);
      }
      case 'back': return chE ? [chE] : one(back(en));
      case 'random': return chE ? [chE] : one(en);
      case 'randomN': return chE ? [chE, ...nOf(en.filter(x => x !== chE), (n || 2) - 1)] : nOf(en, n || 2);
      case 'lowest': return chE ? [chE] : en.length ? [en.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a))] : [];
      case 'highestAtk': return chE ? [chE] : en.length ? [en.reduce((a, b) => (this.get(b, 'atk') > this.get(a, 'atk') ? b : a))] : [];
      case 'all': return en;
      case 'frontRow': return front(en);
      case 'backRow': return back(en);
      case 'prev': return (ctx.prev || []).filter(x => x.alive);
      case 'attacker': return ctx.attacker && ctx.attacker.alive ? [ctx.attacker] : [];
      case 'self': return caster.alive ? [caster] : [];
      case 'ally': return chA ? [chA] : one(al);
      case 'allyLowest': return chA ? [chA] : al.length ? [al.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a))] : [];
      case 'allyLowestN': {
        const s = al.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
        return chA ? [chA, ...s.filter(x => x !== chA)].slice(0, n || 2) : s.slice(0, n || 2);
      }
      case 'allies': return al;
      case 'allyFront': return front(al);
      case 'allyBack': return back(al);
      case 'allyHighestAtk': return al.length ? [al.reduce((a, b) => (this.get(b, 'atk') > this.get(a, 'atk') ? b : a))] : [];
      default: return [];
    }
  }

  // 장기전 방지: 일정 라운드 이후 피해량 점증
  enrage() { return this.round > TB.enrageFrom ? 1 + (this.round - TB.enrageFrom) * 0.2 : 1; }

  // ───── 피해/회복 ─────
  damage(src, tgt, mult, o = {}) {
    if (!tgt.alive || !src) return 0;
    if (o.dodgeable && this.rng() < this.get(tgt, 'dodge')) {
      this.emit({ type: 'miss', src: src.uid, tgt: tgt.uid });
      return 0;
    }
    const atk = this.get(src, 'atk');
    const def = this.get(tgt, 'def') * (1 - (o.pierce || 0));
    let dmg = atk * mult * (o.scale || 1) * (atk / (atk + Math.max(1, def)));
    let crit = false;
    if (this.rng() < this.get(src, 'crit') + (o.critBonus || 0)) { crit = true; dmg *= 1.5 + (src.base.critDmg || 0); }
    const adv = hasAdvantage(src.element, tgt.element);
    if (adv) dmg *= 1 + ADV_BONUS;
    if (o.execute && tgt.hp / tgt.maxHp <= o.execute.below) dmg *= o.execute.mult;
    dmg *= 0.95 + this.rng() * 0.1;
    dmg *= (1 - this.get(tgt, 'dmgRed')) * (1 + this.get(tgt, 'dmgTaken'));
    dmg *= this.enrage();
    dmg = Math.max(1, Math.round(dmg));
    this.applyDamage(src, tgt, dmg, { crit, adv, kind: o.kind || 'skill' });
    const ls = this.get(src, 'lifesteal') + (o.lifesteal || 0);
    if (ls > 0 && src.alive) this.heal(src, src, dmg * ls, true);
    return dmg;
  }

  applyDamage(src, tgt, dmg, info = {}) {
    if (!tgt.alive) return;
    let rest = dmg;
    if (tgt.shield > 0) {
      const ab = Math.min(tgt.shield, rest);
      tgt.shield -= ab; rest -= ab;
    }
    tgt.hp -= rest;
    tgt.dmgTaken += dmg;
    if (src) src.dmgDealt += dmg;
    this.emit({ type: 'dmg', src: src?.uid, tgt: tgt.uid, val: dmg, crit: info.crit, adv: info.adv, kind: info.kind, status: info.status, hp: Math.max(0, tgt.hp), sh: tgt.shield });
    if (tgt.hp > 0) tgt.energy = Math.min(100, tgt.energy + Math.min(15, 4 + 40 * dmg / tgt.maxHp));
    if (tgt.hp <= 0) { this.kill(src, tgt); return; }
    for (const p of tgt.passives) {
      if (p.trigger === 'low' && !tgt.once[p.name] && tgt.hp / tgt.maxHp <= p.threshold) {
        tgt.once[p.name] = true;
        this.emit({ type: 'passive', src: tgt.uid, name: p.name });
        this.applyEffects(tgt, p.effects, { attacker: src, scale: TB.scale.passive });
      }
    }
    if (src && src.side !== tgt.side && info.kind !== 'dot') this.firePassives(tgt, 'hit', { attacker: src, scale: TB.scale.passive });
  }

  kill(src, tgt) {
    for (const p of tgt.passives) {
      if (p.trigger === 'death' && !tgt.once[p.name]) {
        tgt.once[p.name] = true;
        const rv = p.effects.find(e => e.t === 'reviveSelf');
        if (rv) {
          tgt.hp = Math.round(tgt.maxHp * rv.pct); tgt.dots = []; tgt.stun = 0;
          this.emit({ type: 'revive', tgt: tgt.uid, name: p.name, hp: tgt.hp });
          return;
        }
      }
    }
    tgt.hp = 0; tgt.alive = false; tgt.shield = 0; tgt.dots = []; tgt.hots = []; tgt.buffs = []; tgt.stun = 0;
    this.emit({ type: 'death', tgt: tgt.uid, src: src?.uid });
    if (src && src.alive && src.side !== tgt.side) this.firePassives(src, 'kill', { prev: [], scale: TB.scale.passive });
    for (const a of this.alliesOf(tgt)) this.firePassives(a, 'allyDeath', { dead: tgt, scale: TB.scale.passive });
    this.checkEnd();
  }

  heal(src, tgt, amount, silent = false) {
    if (!tgt.alive) return 0;
    amount = Math.round(amount * (1 + (src?.healBonus || 0)));
    const real = Math.min(amount, tgt.maxHp - tgt.hp);
    tgt.hp += real;
    if (src) src.healDone += real;
    if (!silent || real > tgt.maxHp * 0.02) this.emit({ type: 'heal', src: src?.uid, tgt: tgt.uid, val: Math.round(real), hp: tgt.hp });
    return real;
  }

  // ───── 효과 적용 ─────
  applyEffects(caster, effects, ctx = {}) {
    const sm = ctx.isUlt ? caster.skillMult : 1;
    const sc = ctx.scale || TB.scale.passive;
    effects.forEach((e, i) => {
      if (this.over && e.t !== 'revive') return;
      if (e.t === 'revive') {
        const dead = this.units.find(u => u.side === caster.side && !u.alive && u !== caster);
        if (dead) {
          dead.alive = true; dead.hp = Math.round(dead.maxHp * e.pct); dead.energy = 0; dead.gauge = 0;
          this.emit({ type: 'revive', tgt: dead.uid, hp: dead.hp });
        }
        return;
      }
      if (e.t === 'reviveSelf') return;
      const targets = (i === 0 && ctx.firstTargets) ? ctx.firstTargets.filter(x => x.alive) : this.resolve(caster, e.target || 'prev', ctx, e.n);
      switch (e.t) {
        case 'dmg':
          for (const t of targets) {
            this.damage(caster, t, e.mult * sm, { pierce: e.pierce, critBonus: e.critBonus, execute: e.execute, lifesteal: e.lifesteal, kind: ctx.isUlt ? 'ult' : 'skill', scale: sc });
            if (e.fx) this.applyEffects(caster, e.fx, { ...ctx, firstTargets: null, prev: [t] });
          }
          break;
        case 'heal': {
          const amt = this.get(caster, 'atk') * e.mult * sm * sc;
          for (const t of targets) this.heal(caster, t, amt);
          break;
        }
        case 'healPct':
          for (const t of targets) this.heal(caster, t, t.maxHp * e.pct);
          break;
        case 'hot': {
          const turns = secToTurns(e.dur);
          const per = this.get(caster, 'atk') * e.mult * e.dur * TB.dotScale / turns * (1 + (caster.healBonus || 0));
          for (const t of targets) { t.hots.push({ per, left: turns, src: caster }); this.emit({ type: 'status', tgt: t.uid, status: 'regen', dur: turns }); }
          break;
        }
        case 'shieldPct':
          for (const t of targets) {
            const v = t.maxHp * e.pct;
            t.shield = Math.min(t.maxHp, t.shield + v);
            this.emit({ type: 'shield', tgt: t.uid, val: Math.round(v), sh: t.shield });
          }
          break;
        case 'buff':
        case 'debuff':
          for (const t of targets) {
            let val = e.val;
            if (e.t === 'debuff' && t.isBoss) val *= 0.6;
            const left = secToTurns(e.dur) + (t === this.actor ? 1 : 0);
            t.buffs.push({ stat: e.stat, val, left, neg: e.t === 'debuff' });
            this.emit({ type: e.t, tgt: t.uid, stat: e.stat, val });
          }
          break;
        case 'stun':
          for (const t of targets) {
            if (this.rng() > (e.chance ?? 1) * (t.isBoss ? 0.5 : 1)) continue;
            t.stun = Math.max(t.stun, 1);
            this.emit({ type: 'status', tgt: t.uid, status: 'stun', dur: 1 });
          }
          break;
        case 'silence':
          for (const t of targets) {
            if (t.isBoss && this.rng() < 0.5) continue;
            t.silence = Math.max(t.silence, secToTurns(e.dur) + (t === this.actor ? 1 : 0));
            this.emit({ type: 'status', tgt: t.uid, status: 'silence', dur: t.silence });
          }
          break;
        case 'dot': {
          const turns = secToTurns(e.dur);
          for (const t of targets) {
            const adv = hasAdvantage(caster.element, t.element) ? 1 + ADV_BONUS : 1;
            t.dots.push({ per: this.get(caster, 'atk') * e.mult * e.dur * TB.dotScale / turns * sm * adv, left: turns, src: caster, kind: e.kind || 'burn' });
            this.emit({ type: 'status', tgt: t.uid, status: e.kind || 'burn', dur: turns });
          }
          break;
        }
        case 'energy':
          for (const t of targets) {
            t.energy = clamp(t.energy + e.val, 0, 100);
            this.emit({ type: 'energy', tgt: t.uid, val: e.val });
          }
          break;
        case 'cleanse':
          for (const t of targets) {
            t.buffs = t.buffs.filter(b => !b.neg); t.dots = []; t.stun = 0; t.silence = 0;
            this.emit({ type: 'status', tgt: t.uid, status: 'cleanse' });
          }
          break;
      }
      if (e.t === 'dmg' || e.target !== 'prev') ctx = { ...ctx, prev: targets.length ? targets : ctx.prev };
    });
  }

  firePassives(u, trigger, ctx) {
    if (!u.alive) return;
    for (const p of u.passives) {
      if (p.trigger !== trigger) continue;
      if (p.once && u.once[p.name]) continue;
      if (p.chance && this.rng() > p.chance) continue;
      if (p.once) u.once[p.name] = true;
      this.emit({ type: 'passive', src: u.uid, name: p.name, quiet: trigger === 'hit' });
      this.applyEffects(u, p.effects, { scale: TB.scale.passive, ...ctx });
    }
  }

  checkEnd() {
    if (this.over) return;
    const a = this.alive(0).length, b = this.alive(1).length;
    if (b === 0) this.finish(0);
    else if (a === 0) this.finish(1);
  }
  finish(winner) {
    if (this.over) return;
    this.over = true; this.winner = winner;
    this.emit({ type: 'end', winner });
  }

  // 한 턴을 자동으로 진행 (헤드리스용)
  autoTurn() {
    const u = this.nextActor();
    if (!u) return false;
    if (this.beginTurn(u)) { const d = this.autoDecide(u); this.act(u, d.kind, d.target); }
    this.endTurn(u);
    return !this.over;
  }
  runToEnd(maxTurns = 3000) {
    let n = 0;
    while (!this.over && n++ < maxTurns) { this.autoTurn(); this.events.length = 0; }
    if (!this.over) { this.timeout = true; this.finish(1); }
    return this.result();
  }

  result() {
    return {
      winner: this.winner, rounds: Math.min(this.round, this.maxRounds), turns: this.turnCount, time: this.round, timeout: !!this.timeout,
      units: this.units.map(u => ({
        uid: u.uid, side: u.side, heroId: u.heroId, key: u.key, name: u.name, img: u.img, element: u.element,
        dmgDealt: Math.round(u.dmgDealt), dmgTaken: Math.round(u.dmgTaken), healDone: Math.round(u.healDone),
        alive: u.alive, hpFrac: u.alive ? u.hp / u.maxHp : 0, isBoss: u.isBoss,
      })),
    };
  }
}
