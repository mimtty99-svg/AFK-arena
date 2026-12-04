// 전투 화면 렌더러: 헤드리스 Battle 엔진의 이벤트를 받아 연출
import { h, img, A, clear, rewardList, toast } from './dom.js';
import { openOverlay } from './router.js';
import { Battle } from '../core/battle.js';
import { S, save } from '../core/state.js';
import { ELEMENTS, CLASSES } from '../data/config.js';
import { fmt } from '../core/util.js';
import { sfx, playBgm, currentBgm } from './audio.js';

const STATUS_TXT = { stun: '기절!', silence: '침묵', burn: '화상', bleed: '출혈', curse: '저주', drain: '에너지 감소', cleanse: '정화' };
const STAT_TXT = { atk: '공격력', def: '방어력', haste: '공격 속도', crit: '치명타', dodge: '회피', dmgRed: '피해 감소', dmgTaken: '받는 피해', lifesteal: '흡혈', critDmg: '치명 피해' };

// opts: { title, bg, teamA, teamB, mode, timeLimit, bgm, onEnd(result, battle) -> {got, sub, buttons, title} }
export function openBattle(opts) {
  return new Promise((resolve) => {
    const prevBgm = currentBgm();
    const battle = new Battle(opts.teamA, opts.teamB, { timeLimit: opts.timeLimit ?? 90, manual: !S.settings.auto, mode: opts.mode });
    const hasBoss = opts.teamB.some(u => u.def.isBoss);
    playBgm(opts.bgm || (hasBoss ? 'boss' : 'battle'));
    const lowfx = S.settings.lowfx;

    const field = h('div.b-field');
    const timerEl = h('span.b-timer', '1:30');
    const speedBtn = h('button.btn.dark.sm', { onClick: () => { S.settings.speed = S.settings.speed >= 3 ? 1 : S.settings.speed + 1; speedBtn.textContent = '▶ x' + S.settings.speed; save(); } }, '▶ x' + S.settings.speed);
    const autoBtn = h('button.btn.sm' + (S.settings.auto ? '' : '.dark'), { onClick: () => {
      S.settings.auto = !S.settings.auto; battle.manual = !S.settings.auto;
      autoBtn.classList.toggle('dark', !S.settings.auto); autoBtn.textContent = S.settings.auto ? 'AUTO ON' : 'AUTO OFF';
      toast(S.settings.auto ? '자동 전투: 궁극기를 자동으로 사용합니다.' : '수동 전투: 초상화를 눌러 궁극기를 사용하세요.'); save();
    } }, S.settings.auto ? 'AUTO ON' : 'AUTO OFF');
    const skipBtn = h('button.btn.dark.sm', { onClick: () => skip() }, '건너뛰기 ⏭');
    const portraits = h('div.b-portraits');
    const root = h('div.battle',
      h('div.b-bg', { style: { backgroundImage: `url(${A(opts.bg || 'bg/grass')})` } }), h('div.b-shade'),
      h('div.b-top', h('span.b-title', opts.title || '전투'), timerEl),
      synergyBox(battle.synA.labels, 'left'), synergyBox(battle.synB.labels, 'right'),
      field,
      h('div.b-bottom', portraits, h('div.b-controls', autoBtn, speedBtn, skipBtn)));
    const ov = openOverlay(root, { refreshOnClose: false });

    // ───── 유닛 배치 ─────
    const U = {};
    const sideBoss = [battle.units.some(u => u.side === 0 && u.isBoss), battle.units.some(u => u.side === 1 && u.isBoss)];
    const sideIdx = [0, 0];
    for (const u of battle.units) {
      const p = posOf(u, sideBoss[u.side], sideIdx[u.side]++);
      const hpI = h('i'), hpS = h('s'), shU = h('u'), enI = h('i');
      const st = h('div.st-icons');
      const el = h('div.b-unit.side' + u.side + (u.isBoss ? '.boss' : ''), { style: { left: p.x + '%', top: p.y + '%', zIndex: Math.round(p.y) } },
        h('div.bars', h('div.hpb', hpS, hpI, shU), u.side === 0 || u.isBoss ? h('div.enb', enI) : null), st,
        h('div.spr', img(u.img), h('div.shadow')),
        img(ELEMENTS[u.element].icon, 'elmark'));
      field.appendChild(el);
      U[u.uid] = { u, el, hpI, hpS, shU, enI, st, p, lastPassive: 0, hpShown: 1 };
    }
    // 초상화 (아군)
    for (const u of battle.units.filter(x => x.side === 0)) {
      const en = h('i'), hp = h('i'), tap = h('div.tap.hidden', '궁극기!');
      const pe = h('div.b-port', { onClick: () => { battle.requestUlt(u.uid); } }, img(u.img), h('div.p-hp', hp), h('div.p-en', en), tap);
      portraits.appendChild(pe);
      U[u.uid].port = { pe, en, hp, tap };
    }

    // ───── 이펙트 ─────
    let floats = 0;
    function headPos(rec) {
      const big = rec.u.isBoss;
      return { x: rec.p.x, y: rec.p.y - (big ? 52 : 30) };
    }
    function floatText(uid, text, cls = '', dy = 0) {
      const rec = U[uid]; if (!rec || floats > 36) return;
      const hp = headPos(rec);
      const f = h('div.float-num' + (cls ? '.' + cls.split(' ').join('.') : ''), { style: { left: (hp.x + (Math.random() * 8 - 4)) + '%', top: (hp.y + dy) + '%' } }, text);
      field.appendChild(f); floats++;
      setTimeout(() => { f.remove(); floats--; }, 900);
    }
    function flashClass(el, cls, ms) { el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); }
    function projectile(src, tgt) {
      if (lowfx) return;
      const a = U[src], b = U[tgt]; if (!a || !b) return;
      const ha = headPos(a), hb = headPos(b);
      const color = ELEMENTS[a.u.element].glow;
      const pr = h('div.proj', { style: { left: ha.x + '%', top: (ha.y + 12) + '%', color } });
      field.appendChild(pr);
      requestAnimationFrame(() => { pr.style.left = hb.x + '%'; pr.style.top = (hb.y + 14) + '%'; });
      setTimeout(() => pr.remove(), 240);
    }
    function ultBanner(rec, name) {
      const u = rec.u;
      const b = h('div.ult-banner.side' + u.side, h('div.ub-face', img(u.img)), h('div', h('div.ub-name', u.name), h('div.ub-skill', name)));
      root.appendChild(b); setTimeout(() => b.remove(), 1100);
      if (!lowfx) {
        const fl = h('div.ult-flash', { style: { background: `radial-gradient(circle at ${rec.p.x}% 45%, ${ELEMENTS[u.element].glow}, transparent 60%)` } });
        root.appendChild(fl); setTimeout(() => fl.remove(), 520);
        root.classList.remove('screen-shake'); void root.offsetWidth; root.classList.add('screen-shake');
      }
      flashClass(rec.el, 'ulting', 700);
    }
    const dmgStat = {};
    function handle(e) {
      const src = U[e.src], tgt = U[e.tgt];
      switch (e.type) {
        case 'attack':
          if (src) {
            flashClass(src.el, 'attack', 160);
            const cls = CLASSES[src.u.cls];
            if (!cls.melee) { projectile(e.src, e.tgt); sfx(src.u.cls === 'ranger' ? 'shoot' : 'magic'); }
            else sfx('slash');
          }
          break;
        case 'dmg':
          if (tgt) {
            flashClass(tgt.el, 'hit', 110);
            const n = fmt(e.val);
            if (e.kind === 'dot') floatText(e.tgt, n, 'small', 4);
            else floatText(e.tgt, e.crit ? n + '!' : n, (e.crit ? 'crit' : '') + (e.adv && !e.crit ? ' adv' : ''));
            sfx(e.crit ? 'crit' : 'hit');
          }
          break;
        case 'miss': floatText(e.tgt, 'MISS', 'txt'); break;
        case 'heal': if (tgt && e.val > 0) { floatText(e.tgt, '+' + fmt(e.val), 'heal'); sfx('heal'); } break;
        case 'shield': floatText(e.tgt, '보호막', 'txt'); break;
        case 'ult': if (src) { ultBanner(src, e.name); sfx('ult'); } break;
        case 'death': if (tgt) { tgt.el.classList.add('dead'); sfx('death'); if (tgt.port) tgt.port.pe.classList.add('dead'); } break;
        case 'revive': if (tgt) { tgt.el.classList.remove('dead'); floatText(e.tgt, '부활!', 'heal'); if (tgt.port) tgt.port.pe.classList.remove('dead'); } break;
        case 'status': if (STATUS_TXT[e.status]) floatText(e.tgt, STATUS_TXT[e.status], 'txt', -4); break;
        case 'buff': case 'debuff':
          if (tgt && Math.random() < 0.5 && STAT_TXT[e.stat]) floatText(e.tgt, STAT_TXT[e.stat] + (e.type === 'buff' ? ' ▲' : ' ▼'), 'txt small', -6);
          break;
        case 'passive':
          if (src && battle.t - src.lastPassive > 0.8) { src.lastPassive = battle.t; floatText(e.src, '✦ ' + e.name, 'txt small', -10); }
          break;
      }
    }
    function updateBars() {
      for (const rec of Object.values(U)) {
        const u = rec.u;
        const f = Math.max(0, u.hp / u.maxHp);
        rec.hpI.style.width = (f * 100) + '%';
        rec.hpS.style.width = (f * 100) + '%';
        if (u.shield > 0) { const sf = Math.min(1, u.shield / u.maxHp); rec.shU.style.left = (f * 100) + '%'; rec.shU.style.width = Math.min(100 - f * 100, sf * 100) + '%'; }
        else rec.shU.style.width = '0';
        if (rec.enI.parentNode) { rec.enI.style.width = u.energy + '%'; rec.enI.parentNode.classList.toggle('full', u.energy >= 100); }
        rec.el.classList.toggle('stunned', u.stunT > 0);
        rec.st.textContent = (u.stunT > 0 ? '💫' : '') + (u.silenceT > 0 ? '🔇' : '') + (u.dots.length ? '🔥' : '') + (u.shield > 0 ? '🛡' : '');
        if (rec.port) {
          rec.port.en.style.width = u.energy + '%'; rec.port.hp.style.width = (f * 100) + '%';
          const ready = u.alive && u.energy >= 100 && battle.manual;
          rec.port.pe.classList.toggle('ready', ready); rec.port.tap.classList.toggle('hidden', !ready);
        }
      }
      const left = Math.max(0, battle.timeLimit - battle.t);
      timerEl.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      timerEl.style.color = left < 15 ? '#ff7a8a' : '';
    }

    // ───── 루프 ─────
    let last = performance.now(), acc = 0, raf = 0, ended = false, introT = 0.9;
    const intro = h('div', { style: { position: 'absolute', left: 0, right: 0, top: '40%', textAlign: 'center', zIndex: 25, font: '900 34px var(--serif)', color: '#fff', textShadow: '0 0 16px #ff9d2e, 0 3px 6px #000', letterSpacing: '6px', animation: 'pop .4s both', pointerEvents: 'none' } }, '전투 개시!');
    root.appendChild(intro); sfx('start');
    function frame(t) {
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      if (introT > 0) { introT -= dt; if (introT <= 0) intro.remove(); }
      else if (!battle.over) {
        acc += dt * S.settings.speed;
        while (acc >= 0.05 && !battle.over) { battle.step(0.05); acc -= 0.05; for (const e of battle.drain()) handle(e); }
      }
      updateBars();
      if (battle.over && !ended) { ended = true; for (const e of battle.drain()) handle(e); setTimeout(showResult, 900); }
      if (!ended || battle.over) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    function skip() {
      if (battle.over) return;
      intro.remove(); introT = 0;
      battle.runToEnd();
      battle.drain();
      for (const rec of Object.values(U)) if (!rec.u.alive) rec.el.classList.add('dead');
      updateBars();
    }

    // ───── 결과 ─────
    function showResult() {
      cancelAnimationFrame(raf);
      const res = battle.result();
      const win = res.winner === 0;
      sfx(win ? 'win' : 'lose');
      const out = (opts.onEnd && opts.onEnd(res, battle)) || {};
      const box = h('div.result',
        h('div.r-title.' + (win ? 'win' : 'lose'), out.title || (win ? '승 리' : '패 배')),
        h('div.r-sub', out.sub || (win ? `전투 시간 ${res.time.toFixed(1)}초` : (res.timeout ? '시간 초과!' : '아군이 모두 쓰러졌습니다'))));
      if (out.got && out.got.length) box.appendChild(h('div', { style: { width: '100%', marginBottom: '12px' } }, rewardList(out.got)));
      if (out.extra) box.appendChild(out.extra);
      // 통계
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
  const b = h('div.b-synergy', { style: side === 'right' ? { left: 'auto', right: '8px', alignItems: 'flex-end' } : {} });
  for (const l of labels.slice(0, 3)) b.appendChild(h('span', l.name));
  return b;
}

function posOf(u, bossTeam, idx) {
  const L = u.side === 0;
  const mirror = (x) => (L ? x : 100 - x);
  if (u.isBoss) return { x: mirror(21), y: 80 };
  if (bossTeam) {
    const ys = [34, 62, 92, 50, 78];
    return { x: mirror(43), y: ys[(idx - 1 + 5) % 5] };
  }
  const front = u.slot < 2;
  const x = front ? 37 : 15;
  const y = front ? [50, 82][u.slot] : [36, 64, 92][u.slot - 2];
  return { x: mirror(x), y };
}
