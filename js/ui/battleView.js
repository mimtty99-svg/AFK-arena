// 턴제 전투 화면: 헤드리스 Battle 엔진을 한 턴씩 진행하며 연출한다
import { h, img, A, clear, rewardList, toast } from './dom.js';
import { openOverlay } from './router.js';
import { Battle } from '../core/battle.js';
import { S, save } from '../core/state.js';
import { ELEMENTS } from '../data/config.js';
import { fmt } from '../core/util.js';
import { tbText } from '../data/skills.js';
import { sfx, playBgm, currentBgm } from './audio.js';

const STATUS_TXT = { stun: '기절', silence: '침묵', burn: '화상', bleed: '출혈', curse: '저주', cleanse: '정화', regen: '지속 회복' };
const STAT_TXT = { atk: '공격력', def: '방어력', haste: '속도', crit: '치명타', dodge: '회피', dmgRed: '피해 감소', dmgTaken: '받는 피해', lifesteal: '흡혈', critDmg: '치명 피해' };
const EL_FX = { blaze: 'fx_fire', gale: 'fx_wind', terra: 'fx_earth', tide: 'fx_water', radiant: 'fx_holy', void: 'fx_void' };
const ULT_FX = { ...EL_FX, gale: 'fx_lightning' };
const ORB_HUE = { blaze: 175, gale: -75, terra: 195, tide: 0, radiant: 215, void: 65 };
const UNIT_W = 15.5, BOSS_W = 30; // 필드 너비 대비 %

// opts: { title, bg, teamA, teamB, mode, maxRounds, bgm, onEnd(result, battle) -> {got, sub, buttons, title, extra, tips} }
export function openBattle(opts) {
  return new Promise((resolve) => {
    const prevBgm = currentBgm();
    const battle = new Battle(opts.teamA, opts.teamB, { maxRounds: opts.maxRounds, mode: opts.mode });
    const hasBoss = opts.teamB.some(u => u.def.isBoss);
    playBgm(opts.bgm || (hasBoss ? 'boss' : 'battle'));
    const lowfx = S.settings.lowfx;
    let skipping = false, pending = null, finished = false;
    const spd = () => (skipping ? 1000 : S.settings.speed || 1);
    const W = (ms) => new Promise(r => setTimeout(r, skipping ? 0 : ms / spd()));

    // ───── 화면 구성 ─────
    const field = h('div.b-field');
    const roundEl = h('span.b-round');
    const queueEl = h('div.b-queue');
    const speedBtn = h('button.btn.dark.sm', { onClick: () => { S.settings.speed = S.settings.speed >= 3 ? 1 : S.settings.speed + 1; speedBtn.textContent = '▶ x' + S.settings.speed; save(); } }, '▶ x' + S.settings.speed);
    const autoBtn = h('button.btn.sm' + (S.settings.auto ? '' : '.dark'), { onClick: () => {
      S.settings.auto = !S.settings.auto; save();
      autoBtn.classList.toggle('dark', !S.settings.auto); autoBtn.textContent = S.settings.auto ? 'AUTO ON' : 'AUTO OFF';
      toast(S.settings.auto ? '자동 전투: 스킬과 궁극기를 자동으로 사용합니다.' : '수동 전투: 아군 차례에 스킬과 대상을 직접 고릅니다.');
      if (S.settings.auto && pending) pending.auto();
    } }, S.settings.auto ? 'AUTO ON' : 'AUTO OFF');
    const skipBtn = h('button.btn.dark.sm', { onClick: () => { if (finished) return; skipping = true; if (pending) pending.auto(); } }, '건너뛰기 ⏭');
    const portraits = h('div.b-portraits');
    const skillbar = h('div.b-skillbar');
    const bottom = h('div.b-bottom', skillbar, portraits, h('div.b-controls', autoBtn, speedBtn, skipBtn));
    const root = h('div.battle.tb',
      h('div.b-bg', { style: { backgroundImage: `url(${A(opts.bg || 'bg/grass')})` } }), h('div.b-shade'),
      h('div.b-top', roundEl, h('span.b-title', opts.title || '전투'), h('span.b-spacer')),
      queueEl,
      synergyBox(battle.synA.labels, 'left'), synergyBox(battle.synB.labels, 'right'),
      field, bottom);
    const ov = openOverlay(root, { refreshOnClose: false });
    const setRound = () => { roundEl.textContent = `라운드 ${Math.min(battle.round, battle.maxRounds)}/${battle.maxRounds}`; };
    setRound();

    // ───── 유닛 배치 ─────
    const U = {};
    const sideBoss = [battle.units.some(u => u.side === 0 && u.isBoss), battle.units.some(u => u.side === 1 && u.isBoss)];
    const sideIdx = [0, 0];
    for (const u of battle.units) {
      const p = posOf(u, sideBoss[u.side], sideIdx[u.side]++, battle.units.filter(x => x.side === u.side).length === 1);
      const hpI = h('i'), hpS = h('s'), shU = h('u'), enI = h('i');
      const st = h('div.st-icons');
      const el = h('div.b-unit.side' + u.side + (u.isBoss ? '.boss' : ''), {
        style: { left: p.x + '%', top: p.y + '%', zIndex: Math.round(p.y) },
        onClick: () => pickTarget(u.uid),
      },
        h('div.u-ring'),
        h('div.bars', h('div.hpb', hpS, hpI, shU), h('div.enb', enI)), st,
        h('div.spr', img(u.img), h('div.shadow')),
        img(ELEMENTS[u.element].icon, 'elmark'));
      field.appendChild(el);
      U[u.uid] = { u, el, hpI, hpS, shU, enI, st, p, hp: u.hp, sh: u.shield };
    }
    for (const u of battle.units.filter(x => x.side === 0)) {
      const en = h('i'), hp = h('i');
      const pe = h('div.b-port', img(u.img), h('div.p-hp', hp), h('div.p-en', en));
      portraits.appendChild(pe);
      U[u.uid].port = { pe, en, hp };
    }
    // 필드 크기에 따른 유닛 높이(%) — 머리 위치 계산용
    let uh = 24, bh = 30;
    const measure = () => {
      const r = field.getBoundingClientRect();
      if (r.width && r.height) { uh = r.width * UNIT_W / 100 * 1.49 / r.height * 100; bh = r.width * BOSS_W / 100 / r.height * 100; }
    };
    measure();
    const headY = (rec) => rec.p.y - (rec.u.isBoss ? bh : uh);
    const midY = (rec) => rec.p.y - (rec.u.isBoss ? bh : uh) * 0.5;

    // ───── 상태 표시 ─────
    function setBar(rec, hp, sh) {
      rec.hp = hp; if (sh != null) rec.sh = sh;
      const f = Math.max(0, Math.min(1, rec.hp / rec.u.maxHp));
      rec.hpI.style.width = (f * 100) + '%';
      rec.hpS.style.width = (f * 100) + '%';
      if (rec.sh > 0) { const sf = Math.min(1, rec.sh / rec.u.maxHp); rec.shU.style.left = (f * 100) + '%'; rec.shU.style.width = Math.min(100 - f * 100, sf * 100) + '%'; }
      else rec.shU.style.width = '0';
      if (rec.port) rec.port.hp.style.width = (f * 100) + '%';
    }
    function syncUnit(rec) {
      const u = rec.u;
      setBar(rec, u.hp, u.shield);
      rec.enI.style.width = u.energy + '%';
      rec.enI.parentNode.classList.toggle('full', u.energy >= 100);
      rec.el.classList.toggle('stunned', u.stun > 0);
      rec.el.classList.toggle('dead', !u.alive);
      const pos = u.buffs.some(b => !b.neg), neg = u.buffs.some(b => b.neg);
      rec.st.textContent = (u.stun > 0 ? '💫' : '') + (u.silence > 0 ? '🔇' : '') + (u.dots.length ? '🔥' : '') + (u.shield > 0 ? '🛡' : '') + (pos ? '▲' : '') + (neg ? '▼' : '');
      if (rec.port) {
        rec.port.en.style.width = u.energy + '%';
        rec.port.pe.classList.toggle('ready', u.alive && u.energy >= 100);
        rec.port.pe.classList.toggle('dead', !u.alive);
      }
    }
    const syncAll = () => { for (const rec of Object.values(U)) syncUnit(rec); };
    syncAll();

    function updateQueue(cur) {
      clear(queueEl);
      const ids = cur ? [cur.uid, ...battle.previewQueue(7)] : battle.previewQueue(8);
      ids.forEach((id, i) => {
        const r = U[id]; if (!r) return;
        queueEl.appendChild(h('div.q-item.side' + r.u.side + (i === 0 && cur ? '.cur' : '') + (r.u.isBoss ? '.boss' : ''), img(r.u.img)));
      });
    }

    // ───── 연출 도구 ─────
    let floats = 0;
    function floatText(uid, text, cls = '', dy = 0) {
      const rec = U[uid]; if (!rec || floats > 40 || skipping) return;
      const f = h('div.float-num' + (cls ? '.' + cls.trim().split(/\s+/).join('.') : ''), { style: { left: (rec.p.x + (Math.random() * 6 - 3)) + '%', top: (headY(rec) - 2 + dy) + '%' } }, text);
      field.appendChild(f); floats++;
      setTimeout(() => { f.remove(); floats--; }, 1000);
    }
    function flash(el, cls, ms) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); }
    function vfx(name, x, y, w, anim = 'pop', dur = 650, o = {}) {
      if (lowfx || skipping) return;
      const e = img('fx/' + name, 'vfx ' + anim);
      e.style.left = x + '%'; e.style.top = y + '%'; e.style.width = w + '%';
      const d = dur / spd();
      e.style.animationDuration = d + 'ms';
      if (o.flip) e.style.setProperty('--sx', '-1');
      if (o.filter) e.style.filter = o.filter;
      if (o.z) e.style.zIndex = o.z;
      field.appendChild(e);
      setTimeout(() => e.remove(), d + 60);
    }
    function shake() {
      if (lowfx || skipping) return;
      root.classList.remove('screen-shake'); void root.offsetWidth; root.classList.add('screen-shake');
    }
    function dashTo(rec, trec) {
      const r = field.getBoundingClientRect();
      const off = trec.u.isBoss ? 16 : 10;
      const tx = trec.p.x + (rec.u.side === 0 ? -off : off);
      const dx = (tx - rec.p.x) / 100 * r.width, dy = (trec.p.y - rec.p.y) / 100 * r.height;
      rec.el.style.transitionDuration = (190 / spd()) + 'ms';
      rec.el.style.zIndex = 140;
      rec.el.style.transform = `translate(calc(-50% + ${dx}px), calc(-100% + ${dy}px))`;
      return W(200);
    }
    function dashBack(rec) {
      rec.el.style.transform = '';
      return W(200).then(() => { rec.el.style.zIndex = Math.round(rec.p.y); });
    }
    async function projectile(rec, trec, kind) {
      if (lowfx || skipping) { await W(150); return; }
      const r = field.getBoundingClientRect();
      const ax = rec.p.x, ay = midY(rec), bx = trec.p.x, by = midY(trec);
      const ang = Math.atan2((by - ay) / 100 * r.height, (bx - ax) / 100 * r.width) * 180 / Math.PI;
      const isArrow = kind === 'arrow';
      const e = img('fx/' + (isArrow ? 'fx_arrow' : 'fx_orb'), 'proj2');
      e.style.width = (isArrow ? 17 : 10) + '%';
      e.style.left = ax + '%'; e.style.top = ay + '%';
      e.style.transform = `translate(-50%,-50%) rotate(${ang}deg)`;
      if (!isArrow) e.style.filter = `hue-rotate(${ORB_HUE[rec.u.element] || 0}deg) saturate(1.3)`;
      const d = 260 / spd();
      e.style.transition = `left ${d}ms linear, top ${d}ms linear`;
      field.appendChild(e);
      requestAnimationFrame(() => requestAnimationFrame(() => { e.style.left = bx + '%'; e.style.top = by + '%'; }));
      await W(260);
      e.remove();
    }
    function label(rec, text, cls = '') {
      if (skipping) return;
      const l = h('div.skill-label' + cls + '.side' + rec.u.side, text);
      root.appendChild(l);
      setTimeout(() => l.remove(), 1100 / spd());
    }
    async function ultCutin(rec, name) {
      if (skipping) return;
      sfx('ult');
      const u = rec.u;
      root.classList.add('ult-dim');
      const cut = h('div.ult-cut.side' + u.side, { style: { '--c': ELEMENTS[u.element].glow } },
        h('div.uc-lines'), h('div.uc-art', img(u.img)),
        h('div.uc-txt', h('div.uc-name', u.name), h('div.uc-skill', name)));
      cut.style.animationDuration = (900 / spd()) + 'ms';
      root.appendChild(cut);
      vfx('fx_burst', rec.p.x, midY(rec), u.isBoss ? 70 : 46, 'pop', 800, { z: 150 });
      await W(820);
      cut.remove();
      root.classList.remove('ult-dim');
    }
    function setActive(u) {
      for (const rec of Object.values(U)) rec.el.classList.remove('active');
      if (u) U[u.uid].el.classList.add('active');
    }

    // ───── 이벤트 연출 ─────
    async function playEvents(events) {
      const hits = {}, fxDone = {};
      const multi = events.filter(e => e.type === 'dmg').length > 1;
      for (const e of events) {
        const tgt = U[e.tgt], src = U[e.src];
        switch (e.type) {
          case 'round': setRound(); if (e.round > 1 && !skipping) label({ u: { side: 'c' } }, `라운드 ${e.round}`, '.round'); break;
          case 'dmg': {
            if (!tgt) break;
            const k = hits[e.tgt] = (hits[e.tgt] || 0) + 1;
            flash(tgt.el, 'hit', 160);
            if (e.kind === 'dot') floatText(e.tgt, fmt(e.val), 'dot', 0);
            else floatText(e.tgt, e.crit ? fmt(e.val) + '!' : fmt(e.val), (e.crit ? 'crit' : '') + (e.adv && !e.crit ? ' adv' : ''), -(k - 1) * 5);
            setBar(tgt, e.hp, e.sh);
            sfx(e.crit ? 'crit' : 'hit');
            if (multi) await W(55);
            break;
          }
          case 'heal':
            if (!tgt || e.val <= 0) break;
            setBar(tgt, e.hp);
            floatText(e.tgt, '+' + fmt(e.val), 'heal', -3);
            if (!fxDone['h' + e.tgt]) { fxDone['h' + e.tgt] = 1; vfx('fx_heal', tgt.p.x, midY(tgt), 22, 'rise', 800); }
            sfx('heal');
            break;
          case 'shield':
            if (!tgt) break;
            setBar(tgt, tgt.hp, e.sh);
            vfx('fx_shield', tgt.p.x, midY(tgt), tgt.u.isBoss ? 34 : 21, 'stay', 750);
            floatText(e.tgt, '보호막', 'txt', -7);
            break;
          case 'buff': case 'debuff':
            if (!tgt) break;
            if (!fxDone[e.type + e.tgt]) {
              fxDone[e.type + e.tgt] = 1;
              vfx(e.type === 'buff' ? 'fx_buff' : 'fx_debuff', tgt.p.x, midY(tgt), tgt.u.isBoss ? 30 : 19, e.type === 'buff' ? 'rise' : 'pop', 700);
              if (STAT_TXT[e.stat]) floatText(e.tgt, STAT_TXT[e.stat] + (e.type === 'buff' ? ' ▲' : ' ▼'), 'txt ' + e.type, -9);
            }
            break;
          case 'status':
            if (!tgt) break;
            if (e.status === 'stun') vfx('fx_stun', tgt.p.x, headY(tgt) + 2, 15, 'spin', 900);
            if (STATUS_TXT[e.status]) floatText(e.tgt, STATUS_TXT[e.status], 'txt', -12);
            break;
          case 'skip':
            if (src) { vfx('fx_stun', src.p.x, headY(src) + 2, 15, 'spin', 800); floatText(e.src, '기절 — 행동 불가', 'txt'); await W(450); }
            break;
          case 'miss': floatText(e.tgt, 'MISS', 'txt'); break;
          case 'death':
            if (!tgt) break;
            sfx('death');
            setTimeout(() => { tgt.el.classList.add('dead'); if (tgt.port) tgt.port.pe.classList.add('dead'); }, 260 / spd());
            break;
          case 'revive':
            if (!tgt) break;
            tgt.el.classList.remove('dead'); if (tgt.port) tgt.port.pe.classList.remove('dead');
            setBar(tgt, e.hp);
            vfx('fx_holy', tgt.p.x, midY(tgt), 24, 'beam', 800);
            floatText(e.tgt, '부활!', 'heal');
            break;
          case 'passive':
            if (src && !e.quiet) floatText(e.src, '✦ ' + e.name, 'txt passive', -16);
            break;
        }
      }
    }

    async function playAction(events) {
      const ci = events.findIndex(e => e.type === 'cast');
      if (ci < 0) { await playEvents(events); return; }
      if (ci > 0) await playEvents(events.slice(0, ci));
      const c = events[ci], rest = events.slice(ci + 1);
      const rec = U[c.src], u = rec.u;
      const tgts = c.targets.map(id => U[id]).filter(Boolean);
      const t0 = tgts[0];
      const enemyTarget = t0 && t0.u.side !== u.side;
      if (c.kind === 'ult') { await ultCutin(rec, c.name); shake(); }
      else if (c.kind === 'skill') {
        label(rec, c.name);
        vfx('fx_circle', rec.p.x, rec.p.y - 1, u.isBoss ? 40 : 24, 'circle', 650, { z: 1 });
        sfx('magic');
        await W(300);
      }
      let dashed = false;
      if (enemyTarget) {
        if (u.melee && (c.kind === 'basic' || tgts.length <= 2) && !u.isBoss) {
          sfx('slash'); await dashTo(rec, t0); dashed = true;
        } else if (c.kind === 'basic' || tgts.length === 1) {
          sfx(u.cls === 'ranger' ? 'shoot' : 'magic');
          await projectile(rec, t0, u.cls === 'ranger' ? 'arrow' : 'orb');
        } else if (u.isBoss) {
          flash(rec.el, 'attack', 260); await W(150);
        }
        // 타격 이펙트
        const big = c.kind === 'ult';
        tgts.forEach((t, i) => {
          const tw = t.u.isBoss ? 1.6 : 1;
          if (c.kind === 'basic') {
            if (u.melee) vfx('fx_slash', t.p.x, midY(t), 20 * tw, 'slash', 420, { flip: u.side === 1 });
            else vfx('fx_hit', t.p.x, midY(t), 15 * tw, 'pop', 380);
          } else {
            const name = (big ? ULT_FX : EL_FX)[u.element] || 'fx_hit';
            const anim = name === 'fx_holy' || name === 'fx_lightning' ? 'beam' : 'pop';
            setTimeout(() => vfx(name, t.p.x, midY(t) - (anim === 'beam' ? 4 : 0), (big ? 30 : 22) * tw, anim, big ? 820 : 650), (i * 70) / spd());
            if (u.melee && dashed && i === 0) vfx('fx_slash', t.p.x, midY(t), 22 * tw, 'slash', 420, { flip: u.side === 1 });
          }
        });
        await W(c.kind === 'basic' ? 110 : 220);
      } else if (tgts.length) {
        // 아군 대상 (치유/강화)
        tgts.forEach(t => vfx('fx_heal', t.p.x, midY(t), 22, 'rise', 800));
        await W(200);
      }
      await playEvents(rest);
      syncAll();
      if (dashed) await dashBack(rec);
      await W(c.kind === 'ult' ? 380 : 200);
    }

    // ───── 수동 조작 ─────
    function clearMarks() { for (const rec of Object.values(U)) rec.el.classList.remove('targetable', 'tsel'); }
    function pickTarget(uid) {
      if (!pending || !U[uid].el.classList.contains('targetable')) return;
      pending.go(uid);
    }
    function askPlayer(u) {
      return new Promise((res) => {
        const o = battle.options(u);
        let kind = battle.autoDecide(u).kind;
        const done = (k, target) => {
          pending = null; clearMarks();
          bottom.classList.remove('choosing'); clear(skillbar);
          res({ kind: k, target });
        };
        pending = {
          auto: () => done(battle.autoDecide(u).kind, null),
          go: (uid) => done(kind, uid),
        };
        const hint = h('div.sb-hint');
        const btn = (k, title, sub, ready, why) => h('button.sk-btn.k-' + k + (k === kind ? '.sel' : '') + (ready ? '' : '.off'), {
          onClick: () => {
            if (!ready) { toast(why); sfx('error'); return; }
            if (kind === k) { const d = battle.defaultTarget(u, k); done(k, d ? d.uid : null); return; }
            kind = k; render();
          },
        }, h('b', title), h('span', sub));
        const render = () => {
          clear(skillbar); clearMarks();
          const tf = battle.targetsFor(u, kind);
          if (tf) {
            for (const t of tf.list) U[t.uid].el.classList.add('targetable');
            const d = battle.defaultTarget(u, kind);
            if (d) U[d.uid].el.classList.add('tsel');
            hint.textContent = tf.side === u.side ? '치유·강화할 아군을 터치하세요' : '공격할 적을 터치하세요 (버튼을 한 번 더 누르면 자동 대상)';
          } else hint.textContent = '자동 대상 스킬 — 버튼을 한 번 더 누르면 사용합니다';
          skillbar.append(
            h('div.sb-head', h('div.sb-face', img(u.img)), h('div', h('div.sb-name', u.name), hint)),
            h('div.sb-btns',
              btn('basic', '일반 공격', '에너지 +30', true),
              btn('skill', o.skill.name, o.skill.ready ? '스킬' : (u.silence > 0 ? '침묵' : `${u.cd}턴 후`), o.skill.ready, u.silence > 0 ? '침묵 상태입니다.' : `재사용까지 ${u.cd}턴 남았습니다.`),
              btn('ult', o.ult.name, o.ult.ready ? '궁극기!' : `에너지 ${Math.floor(u.energy)}/100`, o.ult.ready, u.silence > 0 ? '침묵 상태입니다.' : '에너지가 100이 되어야 사용할 수 있습니다.')));
          const sk = skillbar.querySelector('.k-' + kind + ' span');
          if (sk) sk.title = tbText(kind === 'ult' ? u.ult.desc : kind === 'skill' ? u.skill.desc : '');
        };
        bottom.classList.add('choosing');
        render();
      });
    }

    // ───── 진행 ─────
    async function playTurn() {
      const u = battle.nextActor();
      const pre = battle.drain();
      if (!u) { await playEvents(pre); return false; }
      await playEvents(pre);
      setActive(u); updateQueue(u);
      const can = battle.beginTurn(u);
      const startEv = battle.drain();
      if (startEv.some(e => e.type !== 'turn')) { await playEvents(startEv); syncAll(); await W(220); }
      if (can && !battle.over) {
        let d;
        if (!S.settings.auto && !skipping && u.side === 0) d = await askPlayer(u);
        else { d = battle.autoDecide(u); await W(140); }
        battle.act(u, d.kind, d.target);
        await playAction(battle.drain());
      }
      battle.endTurn(u);
      await playEvents(battle.drain());
      syncAll();
      return !battle.over;
    }
    async function run() {
      const intro = h('div.b-intro', '전투 개시!');
      root.appendChild(intro); sfx('start');
      measure();
      updateQueue(null);
      await W(900); intro.remove();
      measure();
      while (!battle.over) {
        if (skipping) { battle.runToEnd(); battle.drain(); break; }
        const go = await playTurn();
        if (!go) break;
      }
      finished = true;
      setActive(null); syncAll(); setRound();
      await new Promise(r => setTimeout(r, skipping ? 250 : 800));
      showResult();
    }
    run();

    // ───── 결과 ─────
    function showResult() {
      const res = battle.result();
      const win = res.winner === 0;
      sfx(win ? 'win' : 'lose');
      const out = (opts.onEnd && opts.onEnd(res, battle)) || {};
      const box = h('div.result',
        h('div.r-title.' + (win ? 'win' : 'lose'), out.title || (win ? '승 리' : '패 배')),
        h('div.r-sub', out.sub || (win ? `${res.rounds}라운드 · ${res.turns}턴 만에 승리` : (res.timeout ? `${battle.maxRounds}라운드 초과!` : '아군이 모두 쓰러졌습니다'))));
      if (out.got && out.got.length) box.appendChild(h('div', { style: { width: '100%', marginBottom: '12px' } }, rewardList(out.got)));
      if (out.extra) box.appendChild(out.extra);
      const statBox = h('div.dmg-table.panel', { style: { padding: '10px', marginBottom: '12px' } });
      let mode = 'dmgDealt', side = 0;
      const tabs = h('div.row', { style: { gap: '4px', marginBottom: '6px' } });
      const drawStats = () => {
        clear(tabs);
        for (const [k, n] of [['dmgDealt', '가한 피해'], ['dmgTaken', '받은 피해'], ['healDone', '치유량']]) tabs.appendChild(h('button.fchip' + (mode === k ? '.on' : ''), { onClick: () => { mode = k; drawStats(); } }, n));
        tabs.appendChild(h('button.fchip' + (side === 1 ? '.on' : ''), { style: { marginLeft: 'auto' }, onClick: () => { side = 1 - side; drawStats(); } }, side === 0 ? '아군' : '적군'));
        while (statBox.children.length > 1) statBox.removeChild(statBox.lastChild);
        const list = res.units.filter(u => u.side === side);
        const mx = Math.max(1, ...list.map(u => u[mode]));
        const mvp = list.reduce((a, b) => (b.dmgDealt + b.healDone > a.dmgDealt + a.healDone ? b : a), list[0]);
        for (const u of list) {
          statBox.appendChild(h('div.dmg-row', h('div.face' + (u === mvp && side === 0 && win ? '.mvp' : ''), img(u.img)),
            h('div.bar' + (mode === 'healDone' ? '.heal' : ''), h('i', { style: { width: (u[mode] / mx * 100) + '%' } })), h('span.num', fmt(u[mode]))));
        }
      };
      statBox.appendChild(tabs); drawStats();
      box.appendChild(statBox);
      if (!win && out.tips !== false) {
        box.appendChild(h('div.small.muted', { style: { marginBottom: '6px' } }, '강해지는 방법'));
        box.appendChild(h('div.row', { style: { marginBottom: '12px' } },
          h('button.btn.dark.sm', { onClick: () => finish('goto:heroes') }, '영웅 레벨업'),
          h('button.btn.dark.sm', { onClick: () => finish('goto:summon') }, '영웅 소환'),
          h('button.btn.dark.sm', { onClick: () => finish('formation') }, '편성 변경')));
      }
      const btns = h('div.row', { style: { width: '100%' } });
      for (const b of (out.buttons || [{ text: '확인', action: 'close' }])) {
        btns.appendChild(h('button.btn.grow' + (b.cls ? '.' + b.cls : ''), { onClick: () => finish(b.action) }, b.text));
      }
      box.appendChild(btns);
      root.appendChild(box);
      function finish(action) {
        ov.close();
        if (prevBgm) playBgm(prevBgm);
        resolve({ action, result: res, win });
      }
    }
  });
}

function synergyBox(labels, side) {
  const b = h('div.b-synergy.' + side);
  for (const l of labels.slice(0, 2)) b.appendChild(h('span', l.name));
  return b;
}

// 필드 좌표 (x: 너비 %, y: 발 위치 높이 %)
function posOf(u, bossTeam, idx, solo = false) {
  const L = u.side === 0;
  const m = (x) => (L ? x : 100 - x);
  if (u.isBoss) return solo ? { x: m(24), y: 76 } : { x: m(20), y: 88 };
  if (bossTeam) {
    const ys = [30, 58, 86, 44, 72];
    return { x: m(44), y: ys[(idx - 1 + 5) % 5] };
  }
  if (u.slot < 2) return { x: m(34), y: [47, 77][u.slot] };
  return { x: m(13), y: [32, 61, 90][u.slot - 2] };
}
