// ASTERIA — 실시간 자동 전투 엔진 (헤드리스, 렌더러와 분리)
import { hasAdvantage, ADV_BONUS, CLASSES } from '../data/config.js';
import { mulberry32, clamp } from './util.js';

export const ENERGY_PER_ATTACK = 22;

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
    ranger:   { k: 'haste', v: 0.08, d: '공격 속도 +8%' },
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
  // 시너지 적용
  s.atk *= 1 + syn.atk; s.hp *= 1 + syn.hp; s.def *= 1 + syn.def;
  s.crit += syn.crit; s.haste += syn.haste;
  const u = {
    uid: (side === 0 ? 'A' : 'B') + spec.slot + '_' + (UID++),
    side, slot: spec.slot, row: spec.slot < 2 ? 'front' : 'back',
    heroId: d.id, name: d.name, element: d.element, cls: d.cls, img: d.img, isBoss: !!d.isBoss,
    level: spec.level || 1, tier: spec.tier || 0,
    base: s, maxHp: Math.max(1, Math.round(s.hp)),
    hp: 0, shield: 0, energy: clamp(spec.energy || 0, 0, 100),
    timer: 0.3 + Math.random() * 0.6, stunT: 0, silenceT: 0,
    buffs: [], dots: [], hots: [],
    ult: d.ult, passives: spec.passives || [], skillMult: (spec.skillMult || 1) * (1 + syn.skillDmg), healBonus: syn.healBonus,
    basicTarget: d.basic || (d.cls === 'assassin' ? 'back' : 'front'),
    alive: true, once: {}, ptimers: {}, wantUlt: false,
    dmgDealt: 0, dmgTaken: 0, healDone: 0,
    key: spec.key || null,
  };
  u.hp = Math.max(1, Math.round(u.maxHp * (spec.hpFrac == null ? 1 : spec.hpFrac)));
  return u;
}

export class Battle {
  constructor(teamA, teamB, opts = {}) {
    this.rng = mulberry32(opts.seed ?? Math.floor(Math.random() * 1e9));
    this.timeLimit = opts.timeLimit ?? 90;
    this.manual = !!opts.manual;
    this.mode = opts.mode || 'campaign';
    this.t = 0;
    this.events = [];
    this.over = false;
    this.winner = null;
    this.synA = teamSynergy(teamA.map(x => x.def));
    this.synB = teamSynergy(teamB.map(x => x.def));
    this.units = [
      ...teamA.map(sp => makeUnit(sp, 0, this.synA)),
      ...teamB.map(sp => makeUnit(sp, 1, this.synB)),
    ];
    for (const u of this.units) u.timer = 0.3 + this.rng() * 0.7;
    this.started = false;
  }
  emit(e) { e.t = this.t; this.events.push(e); }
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

  start() {
    if (this.started) return;
    this.started = true;
    this.emit({ type: 'start' });
    for (const u of this.units) this.firePassives(u, 'start', {});
  }

  // ───── 대상 선정 ─────
  resolve(caster, target, ctx, n) {
    const en = this.enemiesOf(caster), al = this.alliesOf(caster);
    const r = this.rng;
    const front = (list) => { const f = list.filter(x => x.row === 'front'); return f.length ? f : list; };
    const back = (list) => { const b = list.filter(x => x.row === 'back'); return b.length ? b : list; };
    const one = (list) => list.length ? [list[Math.floor(r() * list.length)]] : [];
    const nOf = (list, k) => { const a = list.slice(); const out = []; while (a.length && out.length < k) out.push(a.splice(Math.floor(r() * a.length), 1)[0]); return out; };
    switch (target) {
      case 'front': {
        const f = front(en); if (!f.length) return [];
        // 같은 라인(위/아래)을 우선
        const lane = caster.slot % 2;
        const same = f.filter(x => x.slot % 2 === lane);
        return one(same.length ? same : f);
      }
      case 'back': return one(back(en));
      case 'random': return one(en);
      case 'randomN': return nOf(en, n || 2);
      case 'lowest': return en.length ? [en.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a))] : [];
      case 'highestAtk': return en.length ? [en.reduce((a, b) => (this.get(b, 'atk') > this.get(a, 'atk') ? b : a))] : [];
      case 'all': return en;
      case 'frontRow': return front(en);
      case 'backRow': return back(en);
      case 'prev': return (ctx.prev || []).filter(x => x.alive);
      case 'attacker': return ctx.attacker && ctx.attacker.alive ? [ctx.attacker] : [];
      case 'self': return caster.alive ? [caster] : [];
      case 'ally': return one(al);
      case 'allyLowest': return al.length ? [al.reduce((a, b) => (b.hp / b.maxHp < a.hp / a.maxHp ? b : a))] : [];
      case 'allyLowestN': return al.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, n || 2);
      case 'allies': return al;
      case 'allyFront': return front(al);
      case 'allyBack': return back(al);
      case 'allyHighestAtk': return al.length ? [al.reduce((a, b) => (this.get(b, 'atk') > this.get(a, 'atk') ? b : a))] : [];
      default: return [];
    }
  }

  // 장기전 방지: 45초 이후 피해량 점증
  enrage() { return this.t > 45 ? 1 + (this.t - 45) * 0.06 : 1; }

  // ───── 피해/회복 ─────
  damage(src, tgt, mult, o = {}) {
    if (!tgt.alive || !src) return 0;
    if (o.dodgeable && this.rng() < this.get(tgt, 'dodge')) {
      this.emit({ type: 'miss', src: src.uid, tgt: tgt.uid });
      return 0;
    }
    const atk = this.get(src, 'atk');
    const def = this.get(tgt, 'def') * (1 - (o.pierce || 0));
    let dmg = atk * mult * (atk / (atk + Math.max(1, def)));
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
    this.emit({ type: 'dmg', src: src?.uid, tgt: tgt.uid, val: dmg, crit: info.crit, adv: info.adv, kind: info.kind });
    // 피격 에너지
    if (tgt.alive && tgt.hp > 0) {
      tgt.energy = Math.min(100, tgt.energy + Math.min(18, 3 + 45 * dmg / tgt.maxHp));
    }
    if (tgt.hp <= 0) { this.kill(src, tgt); return; }
    // 저체력 트리거
    for (const p of tgt.passives) {
      if (p.trigger === 'low' && !tgt.once[p.name] && tgt.hp / tgt.maxHp <= p.threshold) {
        tgt.once[p.name] = true;
        this.emit({ type: 'passive', src: tgt.uid, name: p.name });
        this.applyEffects(tgt, p.effects, { attacker: src });
      }
    }
    if (src && src.side !== tgt.side && info.kind !== 'dot') this.firePassives(tgt, 'hit', { attacker: src });
  }

  kill(src, tgt) {
    // 자기 부활
    for (const p of tgt.passives) {
      if (p.trigger === 'death' && !tgt.once[p.name]) {
        tgt.once[p.name] = true;
        const rv = p.effects.find(e => e.t === 'reviveSelf');
        if (rv) {
          tgt.hp = Math.round(tgt.maxHp * rv.pct); tgt.dots = []; tgt.stunT = 0;
          this.emit({ type: 'revive', tgt: tgt.uid, name: p.name });
          return;
        }
      }
    }
    tgt.hp = 0; tgt.alive = false; tgt.shield = 0; tgt.dots = []; tgt.hots = []; tgt.buffs = [];
    this.emit({ type: 'death', tgt: tgt.uid, src: src?.uid });
    if (src && src.alive && src.side !== tgt.side) this.firePassives(src, 'kill', { prev: [] });
    for (const a of this.alliesOf(tgt)) this.firePassives(a, 'allyDeath', { dead: tgt });
    this.checkEnd();
  }

  heal(src, tgt, amount, silent = false) {
    if (!tgt.alive) return 0;
    amount = Math.round(amount * (1 + (src?.healBonus || 0)));
    const real = Math.min(amount, tgt.maxHp - tgt.hp);
    tgt.hp += real;
    if (src) src.healDone += real;
    if (!silent || real > tgt.maxHp * 0.02) this.emit({ type: 'heal', src: src?.uid, tgt: tgt.uid, val: Math.round(real) });
    return real;
  }

  // ───── 효과 적용 ─────
  applyEffects(caster, effects, ctx = {}) {
    const sm = ctx.isUlt ? caster.skillMult : 1;
    for (const e of effects) {
      if (e.t === 'revive') {
        const dead = this.units.find(u => u.side === caster.side && !u.alive && u !== caster);
        if (dead) {
          dead.alive = true; dead.hp = Math.round(dead.maxHp * e.pct); dead.energy = 0;
          this.emit({ type: 'revive', tgt: dead.uid });
        }
        continue;
      }
      if (e.t === 'reviveSelf') continue;
      const targets = this.resolve(caster, e.target || 'prev', ctx, e.n);
      switch (e.t) {
        case 'dmg':
          for (const t of targets) {
            this.damage(caster, t, e.mult * sm, { pierce: e.pierce, critBonus: e.critBonus, execute: e.execute, lifesteal: e.lifesteal, kind: ctx.isUlt ? 'ult' : 'skill' });
            if (e.fx) this.applyEffects(caster, e.fx, { ...ctx, prev: [t] });
          }
          break;
        case 'heal': {
          const amt = this.get(caster, 'atk') * e.mult * sm;
          for (const t of targets) this.heal(caster, t, amt);
          break;
        }
        case 'healPct':
          for (const t of targets) this.heal(caster, t, t.maxHp * e.pct);
          break;
        case 'hot':
          for (const t of targets) t.hots.push({ per: this.get(caster, 'atk') * e.mult * (1 + (caster.healBonus || 0)), left: e.dur, acc: 0, src: caster });
          break;
        case 'shieldPct':
          for (const t of targets) {
            t.shield = Math.min(t.maxHp, t.shield + t.maxHp * e.pct);
            this.emit({ type: 'shield', tgt: t.uid, val: Math.round(t.maxHp * e.pct) });
          }
          break;
        case 'buff':
        case 'debuff':
          for (const t of targets) {
            let val = e.val;
            if (e.t === 'debuff' && t.isBoss) val *= 0.6;
            t.buffs.push({ stat: e.stat, val, left: e.dur, neg: e.t === 'debuff' });
            this.emit({ type: e.t, tgt: t.uid, stat: e.stat, val });
          }
          break;
        case 'stun':
          for (const t of targets) {
            if (this.rng() > (e.chance ?? 1)) continue;
            const dur = t.isBoss ? e.dur * 0.4 : e.dur;
            t.stunT = Math.max(t.stunT, dur);
            this.emit({ type: 'status', tgt: t.uid, status: 'stun', dur });
          }
          break;
        case 'silence':
          for (const t of targets) {
            const dur = t.isBoss ? e.dur * 0.5 : e.dur;
            t.silenceT = Math.max(t.silenceT, dur);
            this.emit({ type: 'status', tgt: t.uid, status: 'silence', dur });
          }
          break;
        case 'dot':
          for (const t of targets) {
            const adv = hasAdvantage(caster.element, t.element) ? 1 + ADV_BONUS : 1;
            t.dots.push({ per: this.get(caster, 'atk') * e.mult * sm * adv, left: e.dur, acc: 0, src: caster, kind: e.kind });
            this.emit({ type: 'status', tgt: t.uid, status: e.kind || 'burn', dur: e.dur });
          }
          break;
        case 'energy':
          for (const t of targets) {
            t.energy = clamp(t.energy + e.val, 0, 100);
            if (e.val < 0) this.emit({ type: 'status', tgt: t.uid, status: 'drain' });
          }
          break;
        case 'cleanse':
          for (const t of targets) {
            t.buffs = t.buffs.filter(b => !b.neg); t.dots = []; t.stunT = 0; t.silenceT = 0;
            this.emit({ type: 'status', tgt: t.uid, status: 'cleanse' });
          }
          break;
      }
      if (e.t === 'dmg' || e.target !== 'prev') ctx = { ...ctx, prev: targets.length ? targets : ctx.prev };
    }
  }

  firePassives(u, trigger, ctx) {
    if (!u.alive) return;
    for (const p of u.passives) {
      if (p.trigger !== trigger) continue;
      if (p.once && u.once[p.name]) continue;
      if (p.chance && this.rng() > p.chance) continue;
      if (p.once) u.once[p.name] = true;
      if (trigger !== 'basic' && trigger !== 'hit') this.emit({ type: 'passive', src: u.uid, name: p.name });
      this.applyEffects(u, p.effects, ctx);
    }
  }

  castUlt(u) {
    u.energy = 0; u.wantUlt = false;
    this.emit({ type: 'ult', src: u.uid, name: u.ult.name });
    this.applyEffects(u, u.ult.effects, { isUlt: true });
  }

  basicAttack(u) {
    const targets = this.resolve(u, u.basicTarget, {});
    if (!targets.length) return;
    const t = targets[0];
    this.emit({ type: 'attack', src: u.uid, tgt: t.uid });
    this.damage(u, t, 1.0, { dodgeable: true, kind: 'basic' });
    if (u.alive) u.energy = Math.min(100, u.energy + ENERGY_PER_ATTACK);
    this.firePassives(u, 'basic', { prev: [t] });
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

  step(dt) {
    if (this.over) return;
    if (!this.started) this.start();
    this.t += dt;
    for (const u of this.units) {
      if (!u.alive) continue;
      // 상태 지속시간
      if (u.stunT > 0) u.stunT = Math.max(0, u.stunT - dt);
      if (u.silenceT > 0) u.silenceT = Math.max(0, u.silenceT - dt);
      if (u.buffs.length) { for (const b of u.buffs) b.left -= dt; u.buffs = u.buffs.filter(b => b.left > 0); }
      // 지속 피해
      for (const d of u.dots) {
        d.acc += dt; d.left -= dt;
        while (d.acc >= 1 && u.alive) {
          d.acc -= 1;
          let dmg = d.per * (1 - this.get(u, 'dmgRed')) * (1 + this.get(u, 'dmgTaken'));
          this.applyDamage(d.src, u, Math.max(1, Math.round(dmg)), { kind: 'dot' });
        }
      }
      if (!u.alive) continue;
      u.dots = u.dots.filter(d => d.left > 0);
      for (const h of u.hots) {
        h.acc += dt; h.left -= dt;
        while (h.acc >= 1) { h.acc -= 1; this.heal(h.src, u, h.per, true); }
      }
      u.hots = u.hots.filter(h => h.left > 0);
      // 주기형 패시브
      for (const p of u.passives) {
        if (p.trigger !== 'timer') continue;
        u.ptimers[p.name] = (u.ptimers[p.name] || 0) + dt;
        if (u.ptimers[p.name] >= p.every) {
          u.ptimers[p.name] -= p.every;
          this.emit({ type: 'passive', src: u.uid, name: p.name });
          this.applyEffects(u, p.effects, {});
        }
      }
      if (this.over) return;
      if (u.stunT > 0) continue;
      // 궁극기
      if (u.energy >= 100 && u.silenceT <= 0) {
        const auto = u.side === 1 || !this.manual;
        if (auto || u.wantUlt) { this.castUlt(u); if (this.over) return; continue; }
      }
      // 일반 공격
      u.timer -= dt * (1 + this.get(u, 'haste'));
      if (u.timer <= 0) {
        u.timer += u.base.aspd;
        this.basicAttack(u);
        if (this.over) return;
      }
    }
    if (this.t >= this.timeLimit && !this.over) {
      this.timeout = true;
      this.finish(1);
    }
  }

  requestUlt(uid) {
    const u = this.unit(uid);
    if (u && u.alive && u.energy >= 100) u.wantUlt = true;
  }

  runToEnd(maxT = 200) {
    const dt = 0.1;
    while (!this.over && this.t < maxT) { this.step(dt); this.events.length = 0; }
    return this.result();
  }

  result() {
    return {
      winner: this.winner, time: this.t, timeout: !!this.timeout,
      units: this.units.map(u => ({
        uid: u.uid, side: u.side, heroId: u.heroId, key: u.key, name: u.name, img: u.img, element: u.element,
        dmgDealt: Math.round(u.dmgDealt), dmgTaken: Math.round(u.dmgTaken), healDone: Math.round(u.healDone),
        alive: u.alive, hpFrac: u.alive ? u.hp / u.maxHp : 0, isBoss: u.isBoss,
      })),
    };
  }
}
