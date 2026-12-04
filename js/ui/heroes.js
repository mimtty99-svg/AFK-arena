// 영웅 목록 + 영웅 상세 (레벨업, 승급, 장비, 스킬, 각인)
import { h, img, A, clear, toast, modal, confirmBox, heroCard, elIcon, clIcon, tierBadge, costRow, gearItem, gearName, holdRepeat, tierOf } from './dom.js';
import { register, openOverlay, refresh } from './router.js';
import { S, save, spend, canAfford, track, changed, equip, unequip, heroGear, grant } from '../core/state.js';
import { HEROES, HERO_MAP } from '../data/heroes.js';
import { ELEMENTS, CLASSES, RARITY, TIERS, GEAR_SLOTS, GEAR_QUALITY, ADVANTAGE, RESOURCES } from '../data/config.js';
import { calcStats, powerOf, levelCost, tierCap, ascendCost, passiveReqTier, unlockedPassives, engraveCost, gearScore, totalLevelCost } from '../core/hero.js';
import { heroPower, effectiveLevel, playerUnitOpts, invalidateResonance, resonanceInfo } from '../core/content.js';
import { fmt } from '../core/util.js';
import { sfx } from './audio.js';
import { activeSkill, tbText } from '../data/skills.js';

let filt = { el: 'all', cls: 'all', sort: 'power' };

register('heroes', {
  tab: true, nav: 'heroes', bgm: 'town', backdrop: 'bg/celestial',
  render(root) {
    const page = h('div.page');
    root.appendChild(page);
    const owned = Object.keys(S.heroes);
    page.appendChild(h('div.page-head', h('div.title-bar', '영웅', h('span.small.muted', { style: { position: 'absolute', right: '12px', fontFamily: 'var(--font)' } }, `보유 ${owned.length}/${HEROES.length}`))));
    const bar = h('div.filter-bar');
    bar.appendChild(h('button.fchip' + (filt.el === 'all' && filt.cls === 'all' ? '.on' : ''), { onClick: () => { filt.el = 'all'; filt.cls = 'all'; refresh(); } }, '전체'));
    for (const k of Object.keys(ELEMENTS)) bar.appendChild(h('button.fchip' + (filt.el === k ? '.on' : ''), { onClick: () => { filt.el = filt.el === k ? 'all' : k; refresh(); } }, img(ELEMENTS[k].icon)));
    bar.appendChild(h('span', { style: { width: '6px', flex: 'none' } }));
    for (const k of Object.keys(CLASSES)) bar.appendChild(h('button.fchip' + (filt.cls === k ? '.on' : ''), { onClick: () => { filt.cls = filt.cls === k ? 'all' : k; refresh(); } }, img(CLASSES[k].icon)));
    page.appendChild(bar);
    const sortRow = h('div.row', { style: { padding: '0 12px 6px', justifyContent: 'space-between' } },
      h('div.row', { style: { gap: '4px' } }, ...[['power', '전투력'], ['level', '레벨'], ['rarity', '등급']].map(([k, n]) => h('button.fchip' + (filt.sort === k ? '.on' : ''), { onClick: () => { filt.sort = k; refresh(); } }, n))),
      resonanceInfo().level ? h('span.tag', { style: { color: '#9ff6ff' } }, `✦ 공명 Lv.${resonanceInfo().level}`) : null);
    page.appendChild(sortRow);
    const body = h('div.page-body.scroll');
    page.appendChild(body);
    let ids = owned.filter(id => (filt.el === 'all' || HERO_MAP[id].element === filt.el) && (filt.cls === 'all' || HERO_MAP[id].cls === filt.cls));
    const rarN = { R: 0, SR: 1, SSR: 2 };
    if (filt.sort === 'power') ids.sort((a, b) => heroPower(b) - heroPower(a));
    else if (filt.sort === 'level') ids.sort((a, b) => effectiveLevel(b) - effectiveLevel(a) || S.heroes[b].tier - S.heroes[a].tier);
    else ids.sort((a, b) => rarN[HERO_MAP[b].rarity] - rarN[HERO_MAP[a].rarity] || S.heroes[b].tier - S.heroes[a].tier);
    const grid = h('div.hgrid.g4');
    for (const id of ids) {
      grid.appendChild(h('div', heroCard(id, { level: effectiveLevel(id), isNew: S.heroes[id].isNew, onClick: () => openHeroDetail(id, ids) }),
        h('div.tiny.center', { style: { marginTop: '3px', fontWeight: 700 } }, HERO_MAP[id].name),
        h('div.tiny.center', { style: { color: '#ffe27a' } }, '⚔ ' + fmt(heroPower(id)))));
    }
    if (!ids.length) body.appendChild(h('div.empty', '조건에 맞는 영웅이 없습니다.'));
    body.appendChild(grid);
    const unowned = HEROES.filter(d => !S.heroes[d.id] && (filt.el === 'all' || d.element === filt.el) && (filt.cls === 'all' || d.cls === filt.cls));
    if (unowned.length) {
      body.appendChild(h('div.small.muted', { style: { margin: '16px 2px 8px' } }, `미보유 영웅 (${unowned.length})`));
      const g2 = h('div.hgrid');
      for (const d of unowned) g2.appendChild(h('div', heroCard(d.id, { dim: true, noLevel: true, onClick: () => heroInfoModal(d.id) }), h('div.tiny.center.muted', d.name)));
      body.appendChild(g2);
    }
  },
});

// ───── 미보유 영웅 정보 ─────
export function heroInfoModal(id) {
  const d = HERO_MAP[id];
  modal({ title: d.name, body: h('div',
    h('div.row', h('div', { style: { width: '34%' } }, heroCard(id, { noLevel: true })),
      h('div.col', { style: { gap: '4px' } }, h('div.small.muted', d.title),
        h('div.row', elIcon(d.element), ELEMENTS[d.element].name, clIcon(d.cls), CLASSES[d.cls].name),
        h('div', { style: { color: RARITY[d.rarity].color, fontWeight: 900 } }, RARITY[d.rarity].name + ' 등급'))),
    h('div.sep'), skillList(d, RARITY[d.rarity].maxTier), h('div.lore', d.lore)), buttons: [{ text: '닫기' }] });
}

function skillList(d, tier) {
  const box = h('div');
  const sk = activeSkill(d);
  box.appendChild(h('div.skill', h('div.sk-ic', { style: { '--sc': ELEMENTS[d.element].color } }, '✦'),
    h('div', h('div.sk-name', d.ult.name, h('span.sk-type', '궁극기 · 에너지 100')), h('div.sk-desc', tbText(d.ult.desc)))));
  box.appendChild(h('div.skill', h('div.sk-ic', { style: { '--sc': '#4f8dff' } }, '✧'),
    h('div', h('div.sk-name', sk.name, h('span.sk-type', `스킬 · 재사용 ${sk.cd}턴`)), h('div.sk-desc', sk.desc))));
  d.passives.forEach((p, i) => {
    const req = passiveReqTier(d, i);
    const locked = tier < req;
    box.appendChild(h('div.skill' + (locked ? '.locked' : ''), h('div.sk-ic', { style: { '--sc': '#6b7bb8' } }, locked ? '🔒' : '◆'),
      h('div', h('div.sk-name', p.name, h('span.sk-type', '패시브')), h('div.sk-desc', tbText(p.desc)),
        locked ? h('div.tiny', { style: { color: '#ff9aa6', marginTop: '2px' } }, req >= 99 ? '해금 불가' : `${TIERS[req].name} 승급 시 해금`) : null)));
  });
  return box;
}

// ───── 레벨업/승급 로직 ─────
export function levelUp(id, times = 1) {
  const hs = S.heroes[id]; let done = 0;
  for (let i = 0; i < times; i++) {
    if (hs.level >= tierCap(hs.tier)) break;
    const c = levelCost(hs.level);
    if (!canAfford(c)) break;
    for (const [k, v] of Object.entries(c)) S.res[k] -= v;
    hs.level++; done++;
  }
  if (done) { S.stats.levelups += done; track('levelup', done); invalidateResonance(); save(); changed('res'); }
  return done;
}
function ascendNeeds(id) {
  const hs = S.heroes[id], d = HERO_MAP[id];
  const to = hs.tier + 1;
  if (to > RARITY[d.rarity].maxTier) return null;
  const c = ascendCost(to);
  const useCopies = Math.min(hs.copies, c.copies);
  const stones = d.rarity === 'R' ? 0 : c.copies - useCopies;
  return { to, copies: c.copies, useCopies, stones, res: { crystal: c.crystal || 0, tstone: c.tstone || 0, soulstone: stones } };
}
function canAscend(id) {
  const n = ascendNeeds(id); if (!n) return false;
  if (HERO_MAP[id].rarity === 'R' && n.useCopies < n.copies) return false;
  return canAfford(n.res);
}

// ───── 영웅 상세 오버레이 ─────
export function openHeroDetail(id, list = null) {
  let cur = id; let tab = 'grow';
  list = list && list.length ? list : [id];
  const el = h('div.hero-detail');
  const ov = openOverlay(el, { refreshOnClose: true });
  function render() {
    const d = HERO_MAP[cur], hs = S.heroes[cur];
    if (hs.isNew) { hs.isNew = false; save(); changed('heroes'); }
    const elx = ELEMENTS[d.element];
    el.style.setProperty('--hd-c', elx.color + '66');
    el.style.setProperty('--hd-glow', elx.glow);
    clear(el);
    const st = calcStats(d, playerUnitOpts(cur));
    const pw = powerOf(st);
    el.append(
      h('div.hd-art', h('div.aura'), img(d.img)),
      h('button.back-btn', { style: { top: '10px' }, onClick: () => ov.close() }, '‹'),
      h('div.hd-head', h('div', h('div.hd-name', d.name), h('div.hd-title', d.title)), h('div.power', { style: { fontSize: '18px' } }, '⚔ ' + fmt(pw))),
      h('div.hd-info',
        h('span.tag', elIcon(d.element, 16), ' ' + elx.name),
        h('span.tag', clIcon(d.cls, 16), ' ' + CLASSES[d.cls].name),
        h('span.tag', { style: { color: RARITY[d.rarity].color } }, RARITY[d.rarity].name),
        tierBadge(hs.tier),
        hs.engrave ? h('span.tag', { style: { color: '#ff8af0' } }, `각인 ${hs.engrave}`) : null),
      list.length > 1 ? h('div.nav-arrows', h('button', { onClick: () => move(-1) }, '‹'), h('button', { onClick: () => move(1) }, '›')) : null);
    const panel = h('div.hd-panel');
    const tabs = h('div.hd-tabs');
    for (const [k, n] of [['grow', '성장'], ['gear', '장비'], ['skill', '스킬'], ['info', '정보']]) tabs.appendChild(h('button.hd-tab' + (tab === k ? '.on' : ''), { onClick: () => { tab = k; sfx('tab'); render(); } }, n));
    const body = h('div.hd-body.scroll');
    panel.append(tabs, body);
    el.appendChild(panel);
    if (tab === 'grow') growTab(body, cur, st);
    else if (tab === 'gear') gearTab(body, cur);
    else if (tab === 'skill') body.appendChild(skillList(d, hs.tier));
    else infoTab(body, cur);
  }
  function move(dx) { const i = list.indexOf(cur); cur = list[(i + dx + list.length) % list.length]; sfx('flip'); render(); }

  function growTab(body, id, st) {
    const hs = S.heroes[id], d = HERO_MAP[id];
    const cap = tierCap(hs.tier);
    const eff = effectiveLevel(id);
    const resonated = eff > hs.level;
    body.appendChild(h('div.lvl-row',
      h('span.lvl-big', 'Lv.' + eff), h('span.lvl-cap', `/ ${cap}`),
      resonated ? h('span.tag', { style: { color: '#9ff6ff' } }, '✦ 공명 중') : null,
      h('span.grow'),
      h('div.row.tiny', { style: { gap: '6px' } }, img('icons/gold', '', { style: 'width:18px' }), fmt(S.res.gold), img('icons/exp', '', { style: 'width:18px' }), fmt(S.res.exp), img('icons/essence', '', { style: 'width:18px' }), fmt(S.res.essence))));
    body.appendChild(h('div.stat-grid', { style: { margin: '8px 0' } },
      h('div', h('span.muted', '체력'), h('b', fmt(st.hp))), h('div', h('span.muted', '공격력'), h('b', fmt(st.atk))),
      h('div', h('span.muted', '방어력'), h('b', fmt(st.def))), h('div', h('span.muted', '속도'), h('b', Math.round(100 / Math.sqrt(st.aspd || 1.3) * (1 + (st.haste || 0))))),
      h('div', h('span.muted', '치명타'), h('b', Math.round(st.crit * 100) + '%')), h('div', h('span.muted', '회피'), h('b', Math.round(st.dodge * 100) + '%'))));
    if (resonated) {
      body.appendChild(h('div.subpanel.small', { style: { padding: '10px', lineHeight: 1.6 } }, '공명의 성배로 상위 5명 영웅의 레벨을 공유받고 있습니다. 공명 레벨 이상으로 성장하려면 상위 5명의 레벨을 올리세요.'));
    } else if (hs.level < cap) {
      const c = levelCost(hs.level);
      body.appendChild(costRow(c));
      const lvBtn = h('button.btn.green.grow.lg#btn-levelup', { onClick: () => {
        if (levelUp(id, 1)) { sfx('levelup'); render(); } else { toast('재화가 부족합니다.'); sfx('error'); }
      } }, '레벨업');
      holdRepeat(lvBtn, () => { const ok = levelUp(id, 1); if (ok) { sfx('levelup'); render(); } return !!ok; });
      body.appendChild(h('div.row', { style: { marginTop: '8px' } }, lvBtn,
        h('button.btn.blue', { onClick: () => { const n = levelUp(id, 10); if (n) { sfx('levelup'); toast(`+${n} 레벨`); render(); } else toast('재화가 부족합니다.'); } }, '+10'),
        h('button.btn.dark', { onClick: () => { const n = levelUp(id, 300); if (n) { sfx('levelup'); toast(`+${n} 레벨`); render(); } else toast('재화가 부족합니다.'); } }, '최대')));
      body.appendChild(h('div.tiny.muted.center', { style: { marginTop: '6px' } }, '버튼을 길게 누르면 연속 레벨업'));
    } else {
      body.appendChild(h('div.subpanel.small.center', { style: { padding: '8px', color: '#ffe7a0' } }, `레벨 상한 도달 — 승급하면 상한이 올라갑니다.`));
    }
    // 승급
    const need = ascendNeeds(id);
    body.appendChild(h('div.sep'));
    if (need) {
      const nt = TIERS[need.to];
      const copiesOk = hs.copies >= need.copies || d.rarity !== 'R';
      const newPassive = d.passives.findIndex((p, i) => passiveReqTier(d, i) === need.to);
      body.appendChild(h('div.ascend-preview', tierBadge(hs.tier), '→', tierBadge(need.to), h('span.small.muted', `Lv.${cap} → ${nt.cap}`)));
      body.appendChild(h('div.small.center', { style: { margin: '6px 0' } },
        `필요: 같은 영웅 ${need.copies}명 (보유 ${hs.copies})`, need.stones > 0 ? h('span', { style: { color: '#ffb52e' } }, ` · 부족분 영혼석 ${need.stones}개로 대체`) : null,
        newPassive >= 0 ? h('div.tiny', { style: { color: '#9ff6ff', marginTop: '3px' } }, `새 패시브 해금: ${d.passives[newPassive].name}`) : null));
      body.appendChild(h('div.row', { style: { justifyContent: 'center' } }, costRow(need.res, { showHave: true })));
      body.appendChild(h('button.btn.purple.wide' + (canAscend(id) ? '.shine' : ''), { style: { marginTop: '8px' }, disabled: !canAscend(id) || !copiesOk, onClick: () => doAscend(id) }, '✦ 승급'));
    } else if (hs.tier >= 14) {
      // 별의 각인 (무한 성장)
      const ec = engraveCost(hs.engrave);
      body.appendChild(h('div.center', h('div.small.gold', `별의 각인 Lv.${hs.engrave}`), h('div.tiny.muted', '각인 1레벨당 전 능력치 +2%, 스킬 피해 +1% (무한 성장)')));
      body.appendChild(h('div.row', { style: { justifyContent: 'center', margin: '6px 0' } }, costRow(ec, { showHave: true })));
      body.appendChild(h('button.btn.purple.wide', { disabled: !canAfford(ec), onClick: () => {
        if (!spend(ec)) return; hs.engrave++; sfx('ascend'); save(); toast(`별의 각인 Lv.${hs.engrave}!`); render();
      } }, '✦ 별의 각인'));
    } else {
      body.appendChild(h('div.small.muted.center', `${RARITY[d.rarity].name} 등급 영웅의 최대 승급 단계입니다.`));
    }
    body.appendChild(h('div.row', { style: { justifyContent: 'center', marginTop: '12px' } },
      h('button.btn.dark.sm', { onClick: () => resetHero(id) }, '↺ 영웅 초기화')));
  }

  async function doAscend(id) {
    const n = ascendNeeds(id); if (!n || !canAscend(id)) return;
    const hs = S.heroes[id];
    spend(n.res);
    hs.copies -= n.useCopies;
    hs.tier = n.to;
    S.stats.ascends++; track('ascend');
    invalidateResonance(); save(); changed('heroes');
    sfx('ascend');
    const d = HERO_MAP[id];
    const t = TIERS[n.to];
    modal({ title: '승급 성공!', body: h('div.center',
      h('div', { style: { width: '40%', margin: '0 auto 10px' } }, heroCard(id)),
      h('div', { style: { font: '900 20px var(--serif)' } }, d.name),
      h('div', { style: { margin: '6px 0' } }, tierBadge(n.to)),
      h('div.small.muted', `레벨 상한 ${t.cap} · 능력치 배율 ×${t.mult.toFixed(2)}`)), buttons: [{ text: '확인' }] });
    render();
  }
  async function resetHero(id) {
    const hs = S.heroes[id];
    if (hs.level <= 1) { toast('이미 1레벨입니다.'); return; }
    const refund = totalLevelCost(1, hs.level);
    const ok = await confirmBox('영웅 초기화', `${HERO_MAP[id].name}의 레벨을 1로 되돌리고\n소모한 재화를 100% 돌려받습니다.\n(승급 단계와 장비는 유지됩니다)\n\n골드 ${fmt(refund.gold)} · 경험치 ${fmt(refund.exp)} · 정수 ${fmt(refund.essence)}`, '초기화');
    if (!ok) return;
    hs.level = 1; grant(refund); invalidateResonance(); save(); toast('초기화 완료'); render();
  }

  function gearTab(body, id) {
    const hs = S.heroes[id], d = HERO_MAP[id];
    const slots = h('div.gear-slots');
    for (const s of Object.keys(GEAR_SLOTS)) {
      const it = hs.gear[s] ? S.gear[hs.gear[s]] : null;
      slots.appendChild(h('div', h('div.gslot' + (it ? '.has' : '.empty'), { style: it ? { '--qc': GEAR_QUALITY[it.q].color } : {}, onClick: () => pickGear(id, s) },
        img(GEAR_SLOTS[s].icon), it && it.el ? img(ELEMENTS[it.el].icon, 'gel') : null, it && it.star ? h('span.gstar', '★'.repeat(it.star)) : null),
        h('div.tiny.center', { style: { marginTop: '3px', color: it ? GEAR_QUALITY[it.q].color : 'var(--muted)' } }, it ? gearName(it) : GEAR_SLOTS[s].name)));
    }
    body.appendChild(slots);
    body.appendChild(h('div.tiny.muted', { style: { margin: '8px 0', lineHeight: 1.6 } }, `무기: 공격력 · 투구: 체력 · 갑옷: 방어력 · 신발: 속도\n장비 원소가 ${ELEMENTS[d.element].name}이면 효과 +25%`));
    body.lastChild.style.whiteSpace = 'pre-line';
    body.appendChild(h('div.row',
      h('button.btn.green.grow', { onClick: () => { const n = autoEquip(id); toast(n ? `장비 ${n}개 장착` : '더 좋은 장비가 없습니다.'); render(); } }, '자동 장착'),
      h('button.btn.dark', { onClick: () => { for (const s of Object.keys(GEAR_SLOTS)) unequip(id, s); save(); render(); } }, '모두 해제')));
  }
  function pickGear(id, slot) {
    const d = HERO_MAP[id];
    const items = Object.values(S.gear).filter(g => g.slot === slot).sort((a, b) => gearScore(b, d.element) - gearScore(a, d.element));
    const cur = S.heroes[id].gear[slot];
    const list = h('div');
    if (!items.length) list.appendChild(h('div.empty', '해당 부위 장비가 없습니다. 방치 보상과 보스 스테이지에서 획득하세요.'));
    for (const it of items.slice(0, 60)) {
      const mine = it.id === cur;
      list.appendChild(h('div.li', gearItem(it, { noName: true }),
        h('div.li-main', h('div.li-title', { style: { color: GEAR_QUALITY[it.q].color } }, gearName(it) + (it.star ? ` ★${it.star}` : '')),
          h('div.li-sub', it.el ? `원소: ${ELEMENTS[it.el].name}${it.el === d.element ? ' (일치 +25%)' : ''}` : '원소 없음', it.owner && !mine ? ` · 착용: ${HERO_MAP[it.owner]?.name}` : '')),
        mine ? h('button.btn.dark.sm', { onClick: () => { unequip(id, slot); save(); m.close(); render(); } }, '해제')
          : h('button.btn.sm', { onClick: () => { equip(id, it.id); save(); m.close(); sfx('levelup'); render(); } }, '장착')));
    }
    const m = modal({ title: GEAR_SLOTS[slot].name + ' 선택', body: list, full: true });
  }
  function infoTab(body, id) {
    const d = HERO_MAP[id], hs = S.heroes[id];
    const strong = d.element === 'radiant' ? '공허' : d.element === 'void' ? '광휘' : ELEMENTS[ADVANTAGE[d.element]].name;
    const weak = Object.keys(ADVANTAGE).find(k => ADVANTAGE[k] === d.element);
    body.append(
      h('div.lore', d.lore),
      h('div.stat-grid', { style: { marginTop: '10px' } },
        h('div', h('span.muted', '강한 상대'), h('b', strong)), h('div', h('span.muted', '약한 상대'), h('b', weak ? ELEMENTS[weak].name : (d.element === 'radiant' ? '공허' : '광휘'))),
        h('div', h('span.muted', '보유 복제본'), h('b', hs.copies + '명')), h('div', h('span.muted', '획득일'), h('b', new Date(hs.got).toLocaleDateString())),
        h('div', h('span.muted', '최대 승급'), h('b', TIERS[RARITY[d.rarity].maxTier].name)), h('div', h('span.muted', '별의 각인'), h('b', 'Lv.' + hs.engrave))),
      h('div.row', { style: { marginTop: '12px', justifyContent: 'center' } },
        h('button.btn.dark.sm', { onClick: () => { S.player.avatar = id; save(); changed('player'); toast('대표 영웅으로 설정했습니다.'); } }, '대표 영웅으로 설정')));
  }
  render();
  return ov;
}

export function autoEquip(id) {
  const d = HERO_MAP[id]; let n = 0;
  for (const s of Object.keys(GEAR_SLOTS)) {
    const curId = S.heroes[id].gear[s];
    const cur = curId ? S.gear[curId] : null;
    const best = Object.values(S.gear).filter(g => g.slot === s && !g.owner).sort((a, b) => gearScore(b, d.element) - gearScore(a, d.element))[0];
    if (best && gearScore(best, d.element) > gearScore(cur, d.element)) { equip(id, best.id); n++; }
  }
  if (n) save();
  return n;
}
