// 퀘스트 / 우편 / 가방 / 상점 / 도감 / 대장간 / 사당 / 공명 / 친구 / 출석 / 설정 / 프로필
import { h, img, A, clear, toast, modal, confirmBox, rewardList, rewardPopup, heroCard, resItem, gearItem, gearName, costRow, elIcon } from './dom.js';
import { register, refresh, pageHead, go } from './router.js';
import { S, save, grant, spend, canAfford, track, changed, addHero, exportSave, deleteSave, playerExpNeed, sendMail } from '../core/state.js';
import { HEROES, HERO_MAP } from '../data/heroes.js';
import { ELEMENTS, MAIN_ELEMENTS, RARITY, RESOURCES, GEAR_SLOTS, GEAR_QUALITY, CLASSES, AI_NAMES, VERSION, TIERS } from '../data/config.js';
import { DAILY_QUESTS, DAILY_CHESTS, WEEKLY_QUESTS, WEEKLY_CHESTS, ACHIEVEMENTS, LOGIN_REWARDS, SHOP_POOLS } from '../data/tables.js';
import { CREDITS } from '../data/text.js';
import { resonanceInfo, heroPower, teamPower, effectiveLevel, rollGear, invalidateResonance } from '../core/content.js';
import { fmt, dayKey, mulberry32, hashStr, weighted, pick, fmtTime } from '../core/util.js';
import { dailyPts, weeklyPts, setProfileOpener, setTopupOpener } from './chrome.js';
import { openHeroDetail, heroInfoModal } from './heroes.js';
import { sfx } from './audio.js';
import { TITLE_ARTS, titleArt, setTitleArt, loadSoundPrefs, saveSoundPrefs, showNotices, backToTitle } from './opening.js';

function simplePage(root, title, bg = 'bg/celestial') {
  const page = h('div.page', { style: { background: `linear-gradient(180deg, rgba(8,12,34,.82), rgba(8,12,34,.96)), url(${A(bg)}) center/cover` } });
  root.appendChild(page);
  page.appendChild(pageHead(title));
  return page;
}
const rwIcons = (rw) => h('div.row', { style: { gap: '4px', flexWrap: 'wrap' } }, ...Object.entries(rw).filter(([k]) => RESOURCES[k]).map(([k, v]) => h('span.row.tiny', { style: { gap: '1px' } }, img(RESOURCES[k].icon, '', { style: 'width:20px;height:20px' }), fmt(v))));

// ═════════════ 퀘스트 ═════════════
let questTab = 'd';
register('quests', {
  bgm: 'town',
  render(root) {
    const page = simplePage(root, '퀘스트');
    const tabs = h('div.tabs');
    for (const [k, n] of [['d', '일일'], ['w', '주간'], ['a', '업적']]) tabs.appendChild(h('button.tab' + (questTab === k ? '.on' : ''), { onClick: () => { questTab = k; refresh(); } }, n));
    page.appendChild(tabs);
    const body = h('div.page-body.scroll');
    page.appendChild(body);
    const q = S.quests;
    if (questTab === 'a') {
      for (const a of ACHIEVEMENTS) {
        const i = S.ach[a.id] || 0; const maxed = i >= a.steps.length;
        const need = a.steps[Math.min(i, a.steps.length - 1)]; const v = a.val(S);
        const ok = !maxed && v >= need;
        body.appendChild(h('div.li' + (maxed ? '.done' : ''), img('icons/nav_achieve', 'li-ic'),
          h('div.li-main', h('div.li-title', a.name, h('span.ach-tier', `  ${Math.min(i + 1, a.steps.length)}/${a.steps.length}단계`)), h('div.li-sub', a.desc.replace('{n}', fmt(need))),
            h('div.prog', h('i', { style: { width: Math.min(100, v / need * 100) + '%' } })), h('div.tiny.muted', `${fmt(Math.min(v, need))} / ${fmt(need)}`)),
          h('div.col', { style: { gap: '4px', alignItems: 'flex-end' } }, rwIcons(a.reward(i)),
            maxed ? h('span.tiny.muted', '완료') : h('button.btn.sm' + (ok ? '.shine' : '.dark'), { disabled: !ok, onClick: () => { S.ach[a.id] = i + 1; const g = grant(a.reward(i)); save(); rewardPopup(g, '업적 달성'); refresh(); } }, '수령'))));
      }
      return;
    }
    const daily = questTab === 'd';
    const list = daily ? DAILY_QUESTS : WEEKLY_QUESTS;
    const chests = daily ? DAILY_CHESTS : WEEKLY_CHESTS;
    const prog = daily ? q.d : q.w;
    const claimed = daily ? q.dClaimed : q.wClaimed;
    const chestClaimed = daily ? q.dChest : q.wChest;
    const pts = daily ? dailyPts() : weeklyPts();
    const maxPts = chests[chests.length - 1].pts;
    const track_ = h('div.chest-track', h('div.line', h('i', { style: { width: Math.min(100, pts / maxPts * 100) + '%' } })));
    chests.forEach((c, i) => {
      const ready = pts >= c.pts && !chestClaimed.includes(i);
      const open = chestClaimed.includes(i);
      track_.appendChild(h('div.ck' + (ready ? '.ready' : '') + (open ? '.open' : ''), { onClick: () => {
        if (ready) { chestClaimed.push(i); const g = grant(c.reward); save(); rewardPopup(g, '활동 보상'); refresh(); }
        else modal({ title: `활동 포인트 ${c.pts}`, body: rewardList(toGot(c.reward), false), buttons: [{ text: '확인' }] });
      } }, img('ui/chest'), h('span', c.pts)));
    });
    body.appendChild(h('div.panel', { style: { padding: '8px 8px 4px', marginBottom: '10px' } }, h('div.row.small', { style: { justifyContent: 'space-between', padding: '0 6px' } }, h('span.gold', '활동 포인트'), h('b', pts)), track_));
    const sorted = list.slice().sort((a, b) => {
      const sa = claimed.includes(a.id) ? 2 : (prog[a.ev] || 0) >= a.need ? 0 : 1;
      const sb = claimed.includes(b.id) ? 2 : (prog[b.ev] || 0) >= b.need ? 0 : 1;
      return sa - sb;
    });
    for (const d of sorted) {
      const v = Math.min(d.need, prog[d.ev] || 0); const done = claimed.includes(d.id); const ok = v >= d.need && !done;
      body.appendChild(h('div.li' + (done ? '.done' : ''), h('div', { style: { width: '40px', textAlign: 'center', fontWeight: 900, color: 'var(--gold)' } }, '+' + d.pts),
        h('div.li-main', h('div.li-title', d.name), h('div.prog', h('i', { style: { width: v / d.need * 100 + '%' } })), h('div.tiny.muted', `${v}/${d.need}`)),
        h('div.col', { style: { gap: '4px', alignItems: 'flex-end' } }, rwIcons(d.reward),
          done ? h('span.tiny.muted', '완료') : h('button.btn.sm' + (ok ? '.shine' : '.dark'), { disabled: !ok, onClick: () => { claimed.push(d.id); const g = grant(d.reward); save(); sfx('reward'); toast('퀘스트 보상 수령!'); refresh(); } }, '수령'))));
    }
  },
});
function toGot(rw) { return Object.entries(rw).filter(([k]) => RESOURCES[k]).map(([k, v]) => ({ res: k, n: v })); }

// ═════════════ 우편함 ═════════════
register('mail', {
  bgm: 'town',
  render(root) {
    const page = simplePage(root, '우편함');
    const body = h('div.page-body.scroll');
    page.appendChild(body);
    body.appendChild(h('div.row', { style: { marginBottom: '8px' } },
      h('button.btn.sm.grow', { onClick: () => {
        const got = []; for (const m of S.mail) if (!m.claimed && m.items) { m.claimed = true; got.push(...grant(m.items)); }
        if (got.length) { save(); rewardPopup(got, '우편 보상'); refresh(); } else toast('받을 우편이 없습니다.');
      } }, '모두 받기'),
      h('button.btn.dark.sm', { onClick: () => { S.mail = S.mail.filter(m => !m.claimed); save(); refresh(); } }, '읽은 우편 삭제')));
    if (!S.mail.length) body.appendChild(h('div.empty', '우편함이 비어 있습니다.'));
    for (const m of S.mail) {
      body.appendChild(h('div.li' + (m.claimed ? '.done' : ''), { style: { cursor: 'pointer' }, onClick: () => openMail(m) }, img('icons/nav_mail', 'li-ic'),
        h('div.li-main', h('div.li-title', !m.claimed ? h('span.mail-unread') : null, m.title), h('div.li-sub', `${m.from || '운영팀'} · ${new Date(m.ts).toLocaleDateString()}`)),
        m.items ? rwIcons(m.items) : null));
    }
  },
});
function openMail(m) {
  modal({ title: m.title, body: h('div', h('div.small.muted', { style: { marginBottom: '6px' } }, '보낸 이: ' + (m.from || '운영팀')),
    h('div.small', { style: { whiteSpace: 'pre-line', lineHeight: 1.7, marginBottom: '10px' } }, m.body || ''), m.items ? rewardList(toGot(m.items), false) : null),
    buttons: m.claimed || !m.items ? [{ text: '닫기' }] : [{ text: '받기', cls: 'shine', onClick: () => { m.claimed = true; const g = grant(m.items); save(); rewardPopup(g); refresh(); } }] });
}

// ═════════════ 가방 ═════════════
let bagTab = 'res';
register('bag', {
  tab: true, nav: 'bag', bgm: 'town',
  render(root) {
    const page = simplePage(root, '가방');
    page.querySelector('.back-btn')?.remove();
    const tabs = h('div.tabs');
    for (const [k, n] of [['res', '재화·재료'], ['gear', `장비 (${Object.keys(S.gear).length})`]]) tabs.appendChild(h('button.tab' + (bagTab === k ? '.on' : ''), { onClick: () => { bagTab = k; refresh(); } }, n));
    page.appendChild(tabs);
    const body = h('div.page-body.scroll');
    page.appendChild(body);
    if (bagTab === 'res') {
      const grid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px 4px', justifyItems: 'center' } });
      for (const k of Object.keys(RESOURCES)) {
        if (k === 'pexp') continue;
        const el = resItem(k, S.res[k] || 0);
        el.style.cursor = 'pointer';
        el.addEventListener('click', () => resInfo(k));
        grid.appendChild(el);
      }
      body.appendChild(grid);
      body.appendChild(h('div.subpanel', { style: { padding: '10px', marginTop: '14px' } }, h('div.small.gold', '전설 영혼석 교환'),
        h('div.tiny.muted', { style: { margin: '4px 0 8px' } }, '영혼석 10개 → 무작위 전설 영웅 1명 (화염·질풍·대지·해류). 영혼석은 승급 시 부족한 복제본을 1:1로 대체할 수도 있습니다.'),
        h('button.btn.sm.wide' + (S.res.soulstone >= 10 ? '.shine' : ''), { disabled: S.res.soulstone < 10, onClick: () => {
          if (!spend({ soulstone: 10 })) return;
          const pool = HEROES.filter(x => x.rarity === 'SSR' && MAIN_ELEMENTS.includes(x.element));
          const d = pool[Math.floor(Math.random() * pool.length)];
          addHero(d.id, 1); save(); sfx('ssr'); rewardPopup([{ hero: d.id, n: 1 }], '전설 영웅 획득!'); refresh();
        } }, `교환하기 (${S.res.soulstone || 0}/10)`)));
    } else {
      const items = Object.values(S.gear).sort((a, b) => b.q - a.q || (b.star || 0) - (a.star || 0));
      if (!items.length) body.appendChild(h('div.empty', '장비가 없습니다. 방치 보상에서 획득할 수 있습니다.'));
      const grid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px 4px', justifyItems: 'center' } });
      for (const it of items.slice(0, 200)) {
        const el = gearItem(it, { onClick: () => modal({ title: gearName(it), body: h('div.center', gearItem(it, { noName: true }), h('div.small', { style: { marginTop: '8px' } },
          `주 능력치: ${GEAR_SLOTS[it.slot].main === 'atk' ? '공격력' : GEAR_SLOTS[it.slot].main === 'hp' ? '체력' : GEAR_SLOTS[it.slot].main === 'def' ? '방어력' : '공격 속도'}`, h('br'),
          it.el ? `원소: ${ELEMENTS[it.el].name}` : '원소 없음', h('br'), it.owner ? `착용 중: ${HERO_MAP[it.owner].name}` : '미착용')), buttons: [{ text: '닫기' }] }) });
        if (it.owner) el.appendChild(h('div.tiny', { style: { color: '#9fd6ff' } }, HERO_MAP[it.owner].name));
        grid.appendChild(el);
      }
      body.appendChild(grid);
    }
  },
});
const RES_DESC = {
  gold: '영웅 레벨업, 대장간 등에 사용되는 기본 재화.', gems: '소환, 빠른 보상, 상점 등 다양한 곳에 쓰이는 귀한 보석.', exp: '영웅 레벨업에 사용됩니다.',
  essence: '20레벨 이상 영웅의 레벨업에 필요합니다.', scroll: '별의 소환 1회에 사용됩니다.', escroll: '원소 소환 1회에 사용됩니다.', hearts: '우정 소환에 사용됩니다. 친구와 주고받으세요.',
  nebula: '성운 소환 1회에 사용됩니다.', crystal: '영웅 승급에 필요한 재료. 영혼의 사당에서 복제본을 분해해 얻습니다.', tstone: '초월 단계 승급과 별의 각인에 필요합니다.',
  soulstone: '승급 시 부족한 복제본을 대체하거나 10개로 전설 영웅과 교환합니다.', arenacoin: '투기장 상점에서 사용합니다.', labycoin: '미궁 상점에서 사용합니다.', raidcoin: '토벌 상점에서 사용합니다.',
  enhance: '대장간에서 장비를 강화(★)할 때 사용합니다.',
};
function resInfo(k) {
  const go2 = { scroll: 'summon', escroll: 'summon', hearts: 'summon', nebula: 'summon', crystal: 'shrine', enhance: 'forge', arenacoin: 'shop', labycoin: 'shop', raidcoin: 'shop' }[k];
  modal({ title: RESOURCES[k].name, body: h('div.center', img(RESOURCES[k].icon, 'big-icon'), h('div', { style: { font: '900 22px var(--serif)', margin: '6px 0' } }, fmt(S.res[k] || 0)), h('div.small.muted', RES_DESC[k] || '')),
    buttons: go2 ? [{ text: '닫기', cls: 'dark' }, { text: '사용하러 가기', onClick: () => go(go2) }] : [{ text: '닫기' }] });
}

// ═════════════ 상점 ═════════════
let shopTab = 'general';
function genShop() {
  const r = mulberry32(hashStr(dayKey() + S.server + (S.shop.refreshes || 0)));
  const items = [];
  const pool = SHOP_POOLS.general.map(x => ({ ...x }));
  for (let i = 0; i < 9; i++) { const it = weighted(pool, r); items.push({ ...it, sold: false }); }
  return items;
}
function shopItemView(it) {
  const [k, v] = Object.entries(it.item)[0];
  if (k === 'gear') { const q = +v.slice(4); return { icon: 'icons/gear_weapon', name: `${GEAR_QUALITY[q].name} 장비`, color: GEAR_QUALITY[q].color }; }
  if (k === 'hero') return { icon: 'icons/nav_heroes', name: `${RARITY[v].name} 영웅 선택권`, color: RARITY[v].color };
  return { icon: RESOURCES[k].icon, name: `${RESOURCES[k].name} ×${fmt(v)}` };
}
function buy(it) {
  if (!spend(it.price)) { toast('재화가 부족합니다.'); sfx('error'); return false; }
  const [k, v] = Object.entries(it.item)[0];
  let got;
  if (k === 'gear') { const q = +v.slice(4); const g = rollGear(0); got = grant({ gear: [{ slot: g.slot, q, el: pick(MAIN_ELEMENTS) }] }); }
  else if (k === 'hero') { const pool = HEROES.filter(x => x.rarity === v && MAIN_ELEMENTS.includes(x.element)); const d = pick(pool); got = grant({ heroes: [{ id: d.id, n: 1 }] }); }
  else got = grant(it.item);
  save(); rewardPopup(got, '구매 완료');
  return true;
}
register('shop', {
  bgm: 'town',
  render(root) {
    const page = simplePage(root, '상점', 'bg/desert');
    const tabs = h('div.tabs');
    for (const [k, n] of [['general', '잡화'], ['arena', '투기장'], ['laby', '미궁'], ['raid', '토벌']]) tabs.appendChild(h('button.tab' + (shopTab === k ? '.on' : ''), { onClick: () => { shopTab = k; refresh(); } }, n));
    page.appendChild(tabs);
    const body = h('div.page-body.scroll');
    page.appendChild(body);
    const coin = { general: 'gold', arena: 'arenacoin', laby: 'labycoin', raid: 'raidcoin' }[shopTab];
    body.appendChild(h('div.row', { style: { justifyContent: 'space-between', marginBottom: '8px' } },
      h('span.row.small', img(RESOURCES[coin].icon, '', { style: 'width:22px' }), fmt(S.res[coin] || 0), shopTab === 'general' ? [img('icons/gem', '', { style: 'width:22px;margin-left:8px' }), fmt(S.res.gems)] : null),
      shopTab === 'general' ? h('button.btn.dark.sm', { onClick: () => {
        const cost = 30; if (!spend({ gems: cost })) return toast('보석이 부족합니다.');
        S.shop.refreshes = (S.shop.refreshes || 0) + 1; S.shop.items = genShop(); save(); refresh();
      } }, '↻ 💎30') : null));
    let items;
    if (shopTab === 'general') {
      if (S.shop.day !== dayKey() || !S.shop.items || !S.shop.items.length) { S.shop.day = dayKey(); S.shop.refreshes = 0; S.shop.items = genShop(); save(); }
      items = S.shop.items;
    } else items = SHOP_POOLS[shopTab];
    const grid = h('div.shop-grid');
    items.forEach((it) => {
      const v = shopItemView(it);
      const [pk, pv] = Object.entries(it.price)[0];
      grid.appendChild(h('div.shop-item' + (it.sold ? '.sold' : ''), { onClick: () => {
        modal({ title: '구매 확인', body: h('div.center', img(v.icon, 'big-icon'), h('div', { style: { marginTop: '6px', fontWeight: 900, color: v.color || '#fff' } }, v.name), h('div.row', { style: { justifyContent: 'center', marginTop: '8px' } }, costRow(it.price, { showHave: true }))),
          buttons: [{ text: '취소', cls: 'dark' }, { text: '구매', onClick: () => { if (buy(it)) { if (shopTab === 'general') it.sold = true; save(); refresh(); } else return false; } }] });
      } }, it.disc ? h('span.disc', it.disc) : null, img(v.icon, 'si-ic'), h('div.si-name', { style: { color: v.color || '#fff' } }, v.name),
        h('div.si-price', img(RESOURCES[pk].icon), fmt(pv))));
    });
    body.appendChild(grid);
    if (shopTab === 'general') body.appendChild(h('div.tiny.muted.center', { style: { marginTop: '10px' } }, '잡화 상점은 매일 자정에 무료로 갱신됩니다.'));
  },
});

// ═════════════ 도감 (영웅의 전당) ═════════════
register('codex', {
  bgm: 'town',
  render(root) {
    const page = simplePage(root, '영웅의 전당 · 도감');
    const body = h('div.page-body.scroll.codex-grid');
    page.appendChild(body);
    const claimable = Object.keys(S.heroes).filter(id => !S.codex.claimed.includes(id));
    body.appendChild(h('div.row', { style: { justifyContent: 'space-between', marginBottom: '8px' } },
      h('span.small', `수집률 ${Object.keys(S.heroes).length}/${HEROES.length}`),
      h('button.btn.sm' + (claimable.length ? '.shine' : '.dark'), { disabled: !claimable.length, onClick: () => {
        S.codex.claimed.push(...claimable); const g = grant({ gems: 50 * claimable.length }); save(); rewardPopup(g, '도감 보상'); refresh();
      } }, `수집 보상 받기 (${claimable.length})`)));
    for (const el of Object.keys(ELEMENTS)) {
      body.appendChild(h('div.row.small', { style: { margin: '10px 0 6px', color: ELEMENTS[el].color, fontWeight: 900 } }, elIcon(el), ELEMENTS[el].name));
      const g = h('div.hgrid');
      for (const d of HEROES.filter(x => x.element === el)) {
        const own = !!S.heroes[d.id];
        g.appendChild(h('div', heroCard(d.id, { noLevel: !own, dim: !own, isNew: own && !S.codex.claimed.includes(d.id), onClick: () => own ? openHeroDetail(d.id) : heroInfoModal(d.id) }), h('div.tiny.center' + (own ? '' : '.muted'), d.name)));
      }
      body.appendChild(g);
    }
  },
});

// ═════════════ 대장간 ═════════════
let forgeTab = 'fuse';
register('forge', {
  bgm: 'town',
  render(root) {
    const page = simplePage(root, '대장간', 'bg/volcano');
    const tabs = h('div.tabs');
    for (const [k, n] of [['fuse', '장비 합성'], ['enh', '장비 강화']]) tabs.appendChild(h('button.tab' + (forgeTab === k ? '.on' : ''), { onClick: () => { forgeTab = k; refresh(); } }, n));
    page.appendChild(tabs);
    const body = h('div.page-body.scroll');
    page.appendChild(body);
    if (forgeTab === 'fuse') {
      body.appendChild(h('div.small.muted', { style: { marginBottom: '8px' } }, '착용하지 않은 같은 부위·같은 등급 장비 3개 → 상위 등급 1개'));
      const groups = {};
      for (const it of Object.values(S.gear)) if (!it.owner && it.q < 5) { const k = it.slot + ':' + it.q; (groups[k] = groups[k] || []).push(it); }
      const keys = Object.keys(groups).filter(k => groups[k].length >= 3).sort((a, b) => +b.split(':')[1] - +a.split(':')[1]);
      if (!keys.length) body.appendChild(h('div.empty', '합성 가능한 장비가 없습니다.'));
      for (const k of keys) {
        const [slot, q] = [k.split(':')[0], +k.split(':')[1]];
        const cost = { gold: (q + 1) * 20000 };
        body.appendChild(h('div.li', gearItem(groups[k][0], { noName: true }), h('div', { style: { fontSize: '20px' } }, '→'), gearItem({ slot, q: q + 1, star: 0 }, { noName: true }),
          h('div.li-main', h('div.li-title', { style: { color: GEAR_QUALITY[q + 1].color } }, `${GEAR_QUALITY[q + 1].name} ${GEAR_SLOTS[slot].name}`), h('div.li-sub', `재료 ${groups[k].length}/3`), costRow(cost)),
          h('button.btn.sm', { onClick: () => {
            if (!spend(cost)) return toast('골드가 부족합니다.');
            const mats = groups[k].slice(0, 3); const el = mats.find(m => m.el)?.el || null;
            for (const m of mats) delete S.gear[m.id];
            const got = grant({ gear: [{ slot, q: q + 1, el }] }); track('forge'); save(); sfx('ascend'); rewardPopup(got, '합성 성공!'); refresh();
          } }, '합성')));
      }
    } else {
      body.appendChild(h('div.small.muted', { style: { marginBottom: '8px' } }, '강화석과 골드로 장비를 최대 ★5까지 강화합니다. (★당 효과 +12%)'));
      const items = Object.values(S.gear).filter(it => (it.star || 0) < 5).sort((a, b) => (b.owner ? 1 : 0) - (a.owner ? 1 : 0) || b.q - a.q);
      if (!items.length) body.appendChild(h('div.empty', '강화할 장비가 없습니다.'));
      for (const it of items.slice(0, 60)) {
        const s = it.star || 0;
        const cost = { enhance: (s + 1) * (it.q + 1) * 4, gold: (s + 1) * 15000 };
        body.appendChild(h('div.li', gearItem(it, { noName: true }),
          h('div.li-main', h('div.li-title', { style: { color: GEAR_QUALITY[it.q].color } }, gearName(it), h('span', { style: { color: '#ffe36a' } }, ` ★${s} → ★${s + 1}`)),
            h('div.li-sub', it.owner ? `착용: ${HERO_MAP[it.owner].name}` : '미착용'), costRow(cost)),
          h('button.btn.sm', { onClick: () => { if (!spend(cost)) return toast('재료가 부족합니다.'); it.star = s + 1; track('forge'); save(); sfx('levelup'); toast('강화 성공!'); refresh(); } }, '강화')));
      }
    }
  },
});

// ═════════════ 영혼의 사당 ═════════════
const DISMANTLE = { R: { crystal: 3, essence: 200 }, SR: { crystal: 10, essence: 600 }, SSR: { crystal: 30, essence: 1500 } };
register('shrine', {
  bgm: 'town',
  render(root) {
    const page = simplePage(root, '영혼의 사당', 'bg/forest');
    const body = h('div.page-body.scroll');
    page.appendChild(body);
    body.appendChild(h('div.small.muted', { style: { marginBottom: '8px', lineHeight: 1.6 } }, '남는 영웅 복제본을 원소 결정과 영혼 정수로 바꿉니다. 승급에 필요한 복제본은 남겨 두세요.'));
    const ids = Object.keys(S.heroes).filter(id => S.heroes[id].copies > 0).sort((a, b) => S.heroes[b].copies - S.heroes[a].copies);
    if (!ids.length) body.appendChild(h('div.empty', '분해할 복제본이 없습니다.'));
    if (ids.length) body.appendChild(h('button.btn.sm.wide', { style: { marginBottom: '8px' }, onClick: async () => {
      const rIds = ids.filter(id => HERO_MAP[id].rarity === 'R' && S.heroes[id].tier >= RARITY.R.maxTier);
      if (!rIds.length) return toast('최대 승급한 희귀 영웅의 복제본이 없습니다.');
      const got = []; for (const id of rIds) { const n = S.heroes[id].copies; S.heroes[id].copies = 0; got.push(...grant(mul(DISMANTLE.R, n))); }
      save(); rewardPopup(got, '분해 완료'); refresh();
    } }, '최대 승급한 희귀 영웅 복제본 일괄 분해'));
    for (const id of ids) {
      const d = HERO_MAP[id], hs = S.heroes[id];
      body.appendChild(h('div.li', h('div', { style: { width: '48px' } }, heroCard(id, { noLevel: true })),
        h('div.li-main', h('div.li-title', d.name, h('span.tiny.muted', `  복제본 ${hs.copies}`)), h('div.li-sub', `1개당 원소 결정 ${DISMANTLE[d.rarity].crystal} · 정수 ${DISMANTLE[d.rarity].essence}`)),
        h('button.btn.sm', { onClick: () => { hs.copies--; const g = grant(DISMANTLE[d.rarity]); save(); sfx('coin'); toast(`원소 결정 +${DISMANTLE[d.rarity].crystal}`); refresh(); } }, '1개 분해')));
    }
  },
});
function mul(rw, n) { const o = {}; for (const [k, v] of Object.entries(rw)) o[k] = v * n; return o; }

// ═════════════ 공명의 성배 ═════════════
register('resonance', {
  bgm: 'town',
  render(root) {
    const page = simplePage(root, '공명의 성배', 'bg/celestial');
    const body = h('div.page-body.scroll');
    page.appendChild(body);
    invalidateResonance();
    const ri = resonanceInfo();
    body.appendChild(h('div.center', img('buildings/resonance', '', { style: 'width:46%;filter:drop-shadow(0 0 20px #7ff0ff)' })));
    if (!ri.level) { body.appendChild(h('div.empty', '영웅을 6명 이상 보유하면 공명이 시작됩니다.')); return; }
    body.appendChild(h('div.center', h('div.small.muted', '공명 레벨'), h('div', { style: { font: '900 42px var(--serif)', color: '#9ff6ff', textShadow: '0 0 16px #3ad0ff' } }, 'Lv.' + ri.level)));
    body.appendChild(h('div.small.gold', { style: { margin: '10px 2px 6px' } }, '공명의 중심 (레벨이 가장 높은 5명)'));
    body.appendChild(h('div.hgrid', ...ri.top.map(id => h('div', heroCard(id, { onClick: () => openHeroDetail(id, ri.top) }), h('div.tiny.center', HERO_MAP[id].name)))));
    const others = Object.keys(S.heroes).filter(id => !ri.top.includes(id));
    body.appendChild(h('div.subpanel.small', { style: { padding: '10px', marginTop: '12px', lineHeight: 1.7 } },
      `나머지 영웅 ${others.length}명은 승급 상한 내에서 Lv.${ri.level}로 공명합니다.\n공명 중인 영웅은 따로 레벨업할 필요가 없어, 새 영웅을 바로 전투에 투입할 수 있습니다.`));
    body.lastChild.style.whiteSpace = 'pre-line';
  },
});

// ═════════════ 친구 ═════════════
function friends() {
  const r = mulberry32(hashStr('friends' + S.server + S.created));
  return Array.from({ length: 10 }, (_, i) => ({ i, name: AI_NAMES[Math.floor(r() * AI_NAMES.length)] + (10 + Math.floor(r() * 89)), level: Math.max(1, S.player.level + Math.floor(r() * 20 - 8)), avatar: HEROES[Math.floor(r() * HEROES.length)].id, online: r() < 0.5 }));
}
export function openFriends() {
  const list = h('div');
  const draw = () => {
    clear(list);
    list.appendChild(h('div.row', { style: { marginBottom: '8px' } },
      h('button.btn.sm.grow', { onClick: () => { let n = 0; for (const f of friends()) if (!S.friends.sent.includes(f.i)) { S.friends.sent.push(f.i); n++; } if (n) { track('hearts', n); save(); toast(`하트 ${n}개를 보냈습니다.`); } draw(); } }, '모두 보내기'),
      h('button.btn.green.sm.grow', { onClick: () => { let n = 0; for (const f of friends()) if (!S.friends.got.includes(f.i)) { S.friends.got.push(f.i); n++; } if (n) { grant({ hearts: 10 * n }); save(); sfx('coin'); toast(`우정 포인트 +${10 * n}`); } draw(); } }, '모두 받기')));
    for (const f of friends()) {
      list.appendChild(h('div.li', h('div', { style: { width: '44px', height: '44px', borderRadius: '50%', overflow: 'hidden', border: '2px solid ' + (f.online ? '#4be37a' : '#555'), flex: 'none', background: '#1b2457' } }, img(HERO_MAP[f.avatar].img, '', { style: 'width:170%;margin-left:-35%;margin-top:-6%' })),
        h('div.li-main', h('div.li-title', f.name), h('div.li-sub', `Lv.${f.level} · ${f.online ? '접속 중' : '오프라인'}`)),
        h('button.btn.sm' + (S.friends.sent.includes(f.i) ? '.dark' : ''), { disabled: S.friends.sent.includes(f.i), onClick: () => { S.friends.sent.push(f.i); track('hearts'); save(); draw(); } }, '♥ 보내기'),
        h('button.btn.green.sm', { disabled: S.friends.got.includes(f.i), onClick: () => { S.friends.got.push(f.i); grant({ hearts: 10 }); save(); sfx('coin'); draw(); } }, '받기')));
    }
  };
  draw();
  modal({ title: `친구 (${S.res.hearts} ♥)`, body: list, full: true, onClose: () => refresh() });
}

// ═════════════ 출석 ═════════════
export function openLogin() {
  const today = dayKey();
  const canClaim = S.login.claimedDay !== today;
  const cyc = S.login.cycle % 7;
  const grid = h('div.login-grid');
  LOGIN_REWARDS.forEach((rw, i) => {
    const [k, v] = Object.entries(rw)[0];
    const got = i < cyc || (i === cyc && !canClaim && S.login.claimedDay === today && false);
    const isToday = i === cyc && canClaim;
    grid.appendChild(h('div.login-day' + (got ? '.got' : '') + (isToday ? '.today' : '') + (i === 6 ? '.big' : ''),
      h('div.d', `${i + 1}일차`), img(RESOURCES[k].icon), h('div.n', fmt(v)), Object.keys(rw).length > 1 ? h('div.tiny.muted', `외 ${Object.keys(rw).length - 1}종`) : null));
  });
  modal({ title: '출석 보상', body: h('div', h('div.small.muted.center', { style: { marginBottom: '10px' } }, `연속 접속 ${S.login.streak}일 · 7일차 보상은 전설 영혼석!`), grid),
    buttons: [{ text: canClaim ? `${cyc + 1}일차 보상 받기` : '내일 다시 오세요', disabled: !canClaim, cls: canClaim ? 'shine' : 'dark', onClick: () => {
      S.login.claimedDay = today; const g = grant(LOGIN_REWARDS[cyc]); S.login.cycle = (S.login.cycle + 1) % 7; save(); rewardPopup(g, `${cyc + 1}일차 출석 보상`); refresh();
    } }] });
}

// ═════════════ 설정 ═════════════
export function openSettings() {
  const sp = loadSoundPrefs();
  const slider = (k) => h('input.slider', { type: 'range', min: 0, max: 1, step: 0.05, value: sp[k], onInput: (e) => { sp[k] = +e.target.value; saveSoundPrefs(sp); if (k === 'sfx') sfx('click'); } });
  const sw = (on, fn) => { const s = h('div.switch' + (on ? '.on' : '')); s.addEventListener('click', () => { s.classList.toggle('on'); fn(s.classList.contains('on')); sfx('click'); }); return s; };
  const picker = h('div.splash-pick');
  const drawPick = () => { clear(picker); for (const t of TITLE_ARTS) picker.appendChild(h('div' + (titleArt() === t.key ? '.on' : ''), { style: { backgroundImage: `url(${A('ui/' + t.key)})` }, onClick: () => { setTitleArt(t.key); drawPick(); } })); };
  drawPick();
  modal({ title: '설정', full: true, body: h('div',
    h('div.set-row', h('span', '배경음악'), h('div', { style: { width: '55%' } }, slider('bgm'))),
    h('div.set-row', h('span', '효과음'), h('div', { style: { width: '55%' } }, slider('sfx'))),
    h('div.set-row', h('span', '자동 전투 기본값'), sw(S.settings.auto, (v) => { S.settings.auto = v; save(); })),
    h('div.set-row', h('span', '저사양 모드 (전투 이펙트 축소)'), sw(S.settings.lowfx, (v) => { S.settings.lowfx = v; save(); })),
    h('div.small.gold', { style: { margin: '12px 0 6px' } }, '타이틀 화면 일러스트'), picker,
    h('div.small.gold', { style: { margin: '14px 0 6px' } }, '데이터 관리'),
    h('div.row', { style: { flexWrap: 'wrap' } },
      h('button.btn.dark.sm', { onClick: () => {
        const code = exportSave();
        const ta = h('textarea.input', { readOnly: true, value: code });
        modal({ title: '세이브 코드', body: h('div', h('div.small.muted', { style: { marginBottom: '6px' } }, '이 코드를 복사해 두면 다른 브라우저에서 타이틀 > 설정 > 세이브 불러오기로 복원할 수 있습니다.'), ta),
          buttons: [{ text: '복사', onClick: async () => { try { await navigator.clipboard.writeText(code); toast('복사했습니다!'); } catch { ta.select(); document.execCommand('copy'); toast('복사했습니다!'); } return false; } }, { text: '닫기', cls: 'dark' }] });
      } }, '세이브 내보내기'),
      h('button.btn.dark.sm', { onClick: () => showNotices(true) }, '공지사항'),
      h('button.btn.dark.sm', { onClick: async () => { save(); location.reload(); } }, '타이틀로 (서버 변경)'),
      h('button.btn.red.sm', { onClick: async () => {
        if (!(await confirmBox('데이터 삭제', `${S.server} 서버의 모든 진행 상황을 삭제합니다.\n되돌릴 수 없습니다!`, '삭제'))) return;
        deleteSave(S.server); location.reload();
      } }, '현재 서버 데이터 삭제')),
    h('div.small.gold', { style: { margin: '14px 0 6px' } }, '정보'),
    h('div.small.muted', `ASTERIA Ver ${VERSION} · 서버 ${S.server}`),
    ...CREDITS.map(([a, b]) => h('div.row.small', { style: { justifyContent: 'space-between', padding: '3px 0' } }, h('span.muted', a), h('span', b))),
  ), buttons: [{ text: '닫기' }] });
}

// ═════════════ 프로필 ═════════════
function openProfile() {
  const p = S.player;
  const ids = Object.keys(S.heroes);
  const top5 = ids.slice().sort((a, b) => heroPower(b) - heroPower(a)).slice(0, 5);
  const avatars = h('div.hgrid', { style: { gridTemplateColumns: 'repeat(6, 1fr)' } });
  for (const id of ids) avatars.appendChild(heroCard(id, { noLevel: true, sel: p.avatar === id, onClick: () => { p.avatar = id; save(); changed('player'); m.close(); openProfile(); } }));
  const m = modal({ title: '프로필', full: true, body: h('div',
    h('div.row', { style: { gap: '12px' } }, h('div', { style: { width: '84px' } }, heroCard(p.avatar, { noLevel: true })),
      h('div.grow', h('div', { style: { font: '900 20px var(--serif)' } }, p.name), h('div.small.muted', `${S.server} · Lv.${p.level}`),
        h('div.prog', { style: { marginTop: '6px' } }, h('i', { style: { width: (p.exp / playerExpNeed(p.level) * 100) + '%' } })), h('div.tiny.muted', `${fmt(p.exp)} / ${fmt(playerExpNeed(p.level))}`))),
    h('div.stat-grid', { style: { margin: '12px 0' } },
      h('div', h('span.muted', '최고 전투력'), h('b', fmt(teamPower(top5)))), h('div', h('span.muted', '캠페인'), h('b', S.campaign.cleared + ' 스테이지')),
      h('div', h('span.muted', '시련의 탑'), h('b', (S.tower.floor - 1) + '층')), h('div', h('span.muted', '보유 영웅'), h('b', ids.length + '명')),
      h('div', h('span.muted', '총 소환'), h('b', S.stats.summons + '회')), h('div', h('span.muted', '투기장'), h('b', fmt(S.arena.rating) + '점'))),
    h('button.btn.dark.sm', { onClick: () => renameModal() }, '이름 변경' + (S.flags.renamed ? ' (💎200)' : ' (첫 1회 무료)')),
    h('div.small.gold', { style: { margin: '14px 0 6px' } }, '대표 영웅 변경'), avatars) });
}
function renameModal() {
  const input = h('input.input', { maxLength: 12, value: S.player.name });
  modal({ title: '이름 변경', body: input, buttons: [{ text: '변경', onClick: () => {
    const v = input.value.trim(); if (v.length < 2) { toast('2자 이상 입력하세요.'); return false; }
    if (S.flags.renamed && !spend({ gems: 200 })) { toast('보석이 부족합니다.'); return false; }
    S.player.name = v; S.flags.renamed = true; save(); changed('player'); toast('이름을 변경했습니다.');
  } }] });
}
function openTopup(kind) {
  const free = S.flags.freeGemDay !== dayKey();
  const goldAmt = Math.round(100000 * (1 + S.campaign.cleared / 25));
  modal({ title: '재화 교환소', body: h('div',
    h('div.li', img('icons/gem', 'li-ic'), h('div.li-main', h('div.li-title', '일일 무료 보석'), h('div.li-sub', '매일 1회 보석 100개')),
      h('button.btn.sm' + (free ? '.shine' : '.dark'), { disabled: !free, onClick: () => { S.flags.freeGemDay = dayKey(); const g = grant({ gems: 100 }); save(); rewardPopup(g); } }, free ? '받기' : '완료')),
    h('div.li', img('icons/gold', 'li-ic'), h('div.li-main', h('div.li-title', `골드 ${fmt(goldAmt)}`), h('div.li-sub', '보석 50개로 교환 (진행도에 비례)')),
      h('button.btn.sm', { onClick: () => { if (!spend({ gems: 50 })) return toast('보석이 부족합니다.'); grant({ gold: goldAmt }); save(); sfx('coin'); toast(`골드 +${fmt(goldAmt)}`); } }, '💎50')),
    h('div.tiny.muted.center', { style: { marginTop: '10px' } }, '이 게임에는 실제 결제가 없습니다. 모든 재화는 플레이로 획득합니다.')), buttons: [{ text: '닫기' }] });
}
setProfileOpener(openProfile);
setTopupOpener(openTopup);
