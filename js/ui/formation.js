// 전투 준비 / 편성 화면 (전열 2 + 후열 3, 원소 공명·직업 시너지 미리보기)
import { h, img, clear, toast, heroCard, elIcon, A } from './dom.js';
import { openOverlay } from './router.js';
import { S, save, changed } from '../core/state.js';
import { HERO_MAP } from '../data/heroes.js';
import { ELEMENTS, CLASSES } from '../data/config.js';
import { heroPower, effectiveLevel } from '../core/content.js';
import { teamSynergy } from '../core/battle.js';
import { powerOf } from '../core/hero.js';
import { fmt } from '../core/util.js';
import { sfx } from './audio.js';

export function getFormation(key) {
  let f = S.formation[key];
  if (!f) f = S.formation[key] = S.formation.campaign.slice();
  // 보유하지 않은 영웅 제거
  for (let i = 0; i < 5; i++) if (f[i] && !S.heroes[f[i]]) f[i] = null;
  return f;
}
export function autoFormation(pool) {
  const ids = pool.slice().sort((a, b) => heroPower(b) - heroPower(a)).slice(0, 5);
  const defs = ids.map(id => HERO_MAP[id]);
  const pref = { guardian: 0, warrior: 1, assassin: 2, mage: 3, ranger: 3, support: 4 };
  defs.sort((a, b) => pref[a.cls] - pref[b.cls]);
  const out = [null, null, null, null, null];
  defs.forEach((d, i) => (out[i] = d.id));
  return out;
}

// opts: { key, title, enemies: [unitSpec], bg, fightText, onFight(ids) , hpOf(id)->0..1 (미궁), exclude: Set, minHeroes }
export function openPrepare(opts) {
  const key = opts.key || 'campaign';
  const form = getFormation(key).slice();
  const hpOf = opts.hpOf || null;
  if (hpOf) for (let i = 0; i < 5; i++) if (form[i] && hpOf(form[i]) <= 0) form[i] = null;
  let elFilter = 'all';
  const el = h('div.page', { style: { zIndex: 55, background: `linear-gradient(180deg, rgba(5,8,24,.75), rgba(5,8,24,.95) 45%), url(${A(opts.bg || 'bg/grass')}) center/cover` } });
  const ov = openOverlay(el, { refreshOnClose: opts.refreshOnClose });
  const close = () => ov.close();

  const enemyPow = (opts.enemies || []).reduce((s, u) => s + powerOf(u.stats), 0);
  const body = h('div.scroll', { style: { flex: 1, minHeight: 0, paddingBottom: '90px' } });
  const head = h('div.title-bar', { style: { flex: 'none' } }, h('button.back-btn', { onClick: close }, '‹'), opts.title || '전투 준비');
  el.append(head, body);

  const slotsBox = h('div.form-slots');
  const synBox = h('div.syn-list');
  const powBox = h('div.power');
  const grid = h('div.hgrid', { style: { padding: '0 10px' } });
  const filterBar = h('div.filter-bar');

  function render() {
    // 적 미리보기
    clear(body);
    if (opts.enemies && opts.enemies.length) {
      const eRow = h('div.row', { style: { gap: '5px', padding: '8px 10px 0', justifyContent: 'center' } });
      for (const u of opts.enemies) {
        const d = u.def;
        eRow.appendChild(h('div', { style: { width: d.isBoss ? '22%' : '17%', position: 'relative' } },
          heroCard(d.id, { state: { level: u.level, tier: u.tier }, level: u.level }),
          d.isBoss ? h('div.tiny.center', { style: { color: '#ff8a9a', fontWeight: 900 } }, 'BOSS') : null));
      }
      body.append(h('div.row', { style: { justifyContent: 'space-between', padding: '8px 12px 0' } },
        h('span.small', { style: { color: '#ff9aa6', fontWeight: 800 } }, '적 진영'), h('span.power', { style: { color: '#ff9aa6' } }, '⚔ ' + fmt(enemyPow))), eRow);
    }
    // 내 편성
    clear(slotsBox);
    const labels = ['전열', '전열', '후열', '후열', '후열'];
    const order = [0, 1, 2, 3, 4];
    slotsBox.style.gridTemplateColumns = 'repeat(5, 1fr)';
    for (const i of order) {
      const id = form[i];
      const s = h('div.fslot', { onClick: () => { if (form[i]) { form[i] = null; sfx('flip'); render(); } } },
        h('span.fslot-label', labels[i]),
        id ? heroCard(id, { level: effectiveLevel(id) }) : '+',
        id && hpOf ? h('div.prog', { style: { position: 'absolute', left: '4px', right: '4px', bottom: '3px', zIndex: 5 } }, h('i', { style: { width: hpOf(id) * 100 + '%', background: '#4be37a' } })) : null);
      if (i < 2) s.style.borderColor = 'rgba(255,140,120,.45)';
      slotsBox.appendChild(s);
    }
    const ids = form.filter(Boolean);
    const syn = teamSynergy(ids.map(id => HERO_MAP[id]));
    clear(synBox);
    if (!syn.labels.length) synBox.appendChild(h('span.syn-chip.off', '시너지 없음 — 같은 원소 3명 / 같은 직업 2명을 편성해 보세요'));
    for (const l of syn.labels) synBox.appendChild(h('span.syn-chip', { title: l.desc }, `${l.name} · ${l.desc}`));
    const myPow = ids.reduce((s, id) => s + heroPower(id), 0);
    powBox.textContent = '⚔ ' + fmt(myPow);
    body.append(
      h('div.row', { style: { justifyContent: 'space-between', padding: '10px 12px 0' } }, h('span.small.gold', { style: { fontWeight: 800 } }, '나의 편성'), powBox),
      slotsBox, synBox);
    // 필터 + 영웅 목록
    clear(filterBar);
    filterBar.appendChild(h('button.fchip' + (elFilter === 'all' ? '.on' : ''), { onClick: () => { elFilter = 'all'; render(); } }, '전체'));
    for (const k of Object.keys(ELEMENTS)) filterBar.appendChild(h('button.fchip' + (elFilter === k ? '.on' : ''), { onClick: () => { elFilter = k; render(); } }, img(ELEMENTS[k].icon)));
    body.append(h('div.sep'), filterBar);
    clear(grid);
    let pool = Object.keys(S.heroes);
    if (opts.exclude) pool = pool.filter(id => !opts.exclude.has(id));
    if (elFilter !== 'all') pool = pool.filter(id => HERO_MAP[id].element === elFilter);
    pool.sort((a, b) => heroPower(b) - heroPower(a));
    for (const id of pool) {
      const inForm = form.includes(id);
      const dead = hpOf && hpOf(id) <= 0;
      const card = heroCard(id, { level: effectiveLevel(id), dim: dead, badge: inForm ? '✔' : null, onClick: () => {
        if (dead) { toast('쓰러진 영웅은 편성할 수 없습니다.'); return; }
        if (inForm) { form[form.indexOf(id)] = null; }
        else {
          const idx = preferredSlot(form, HERO_MAP[id]);
          if (idx < 0) { toast('편성 칸이 가득 찼습니다. 칸을 눌러 영웅을 빼세요.'); return; }
          form[idx] = id;
        }
        sfx('flip'); render();
      } });
      grid.appendChild(h('div', card, h('div.tiny.center', { style: { marginTop: '2px', color: '#c9d0f2' } }, HERO_MAP[id].name)));
    }
    body.appendChild(grid);
  }
  render();

  const footer = h('div', { style: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: '10px 12px 16px', display: 'flex', gap: '8px', background: 'linear-gradient(0deg, rgba(5,8,24,1), rgba(5,8,24,.85) 70%, transparent)' } },
    h('button.btn.dark', { onClick: () => {
      let pool = Object.keys(S.heroes).filter(id => !(opts.exclude && opts.exclude.has(id)) && !(hpOf && hpOf(id) <= 0));
      const af = autoFormation(pool); for (let i = 0; i < 5; i++) form[i] = af[i]; render();
    } }, '자동 편성'),
    h('button.btn.lg.grow.shine', { onClick: () => {
      const ids = form.filter(Boolean);
      if (ids.length < (opts.minHeroes || 1)) { toast('영웅을 1명 이상 편성하세요.'); sfx('error'); return; }
      S.formation[key] = form.slice(); save(); changed('formation');
      close();
      opts.onFight && opts.onFight(form.slice());
    } }, opts.fightText || '⚔ 전투 시작'));
  el.appendChild(footer);
  return { close };
}

function preferredSlot(form, def) {
  const frontFirst = ['guardian', 'warrior'].includes(def.cls);
  const order = frontFirst ? [0, 1, 2, 3, 4] : (def.cls === 'assassin' ? [1, 0, 2, 3, 4] : [2, 3, 4, 1, 0]);
  for (const i of order) if (!form[i]) return i;
  return -1;
}

// 편성만 저장하는 모드 (캠페인 화면의 '편성' 버튼)
export function openFormationEditor(key = 'campaign') {
  return openPrepare({ key, title: '편성 관리', fightText: '저장', onFight: () => toast('편성이 저장되었습니다.') });
}
