// 소환(가챠) 화면 + 소환 연출 (마법진 → 빛기둥 → 카드 뒤집기 → 전설 등장 연출)
import { h, img, A, clear, toast, modal, heroCard, elIcon, A as asset } from './dom.js';
import { register, refresh, openOverlay } from './router.js';
import { S, save, spend, canAfford, grant, changed } from '../core/state.js';
import { HEROES, HERO_MAP } from '../data/heroes.js';
import { ELEMENTS, MAIN_ELEMENTS, RARITY, CLASSES, RESOURCES } from '../data/config.js';
import { BANNERS, summon, nebulaSummon, PITY_LIMIT, NEB_PITY, NEBULA_TABLE } from '../core/gacha.js';
import { mulberry32, hashStr, shuffle, dayKey, fmt } from '../core/util.js';
import { sfx, playBgm } from './audio.js';

const COST = {
  star: { single: [{ scroll: 1 }, { gems: 200 }], ten: [{ scroll: 10 }, { gems: 1800 }] },
  element: { single: [{ escroll: 1 }, { gems: 240 }], ten: [{ escroll: 10 }, { gems: 2160 }] },
  friend: { single: [{ hearts: 10 }], ten: [{ hearts: 100 }] },
  nebula: { single: [{ nebula: 1 }], ten: [{ nebula: 10 }] },
};
let banner = 'star', chosenEl = 'blaze';

function featured(key) {
  const r = mulberry32(hashStr(dayKey() + key + chosenEl));
  let pool;
  if (key === 'star') pool = HEROES.filter(x => x.rarity === 'SSR' && MAIN_ELEMENTS.includes(x.element));
  else if (key === 'element') pool = HEROES.filter(x => x.rarity === 'SSR' && x.element === chosenEl);
  else if (key === 'friend') pool = HEROES.filter(x => x.rarity === 'SR');
  else pool = HEROES.filter(x => x.element === 'radiant' || x.element === 'void');
  return shuffle(pool, r).slice(0, 3);
}
function payOption(key, kind) { const opts = COST[key][kind]; return opts.find(c => canAfford(c)) || opts[0]; }

register('summon', {
  tab: true, nav: 'summon', bgm: 'summon', backdrop: 'bg/summon',
  render(root) {
    const page = h('div.summon-page');
    root.appendChild(page);
    page.append(h('div.s-bg', { style: { backgroundImage: `url(${A('bg/summon')})` } }), h('div.s-shade'));
    const tabs = h('div.banner-tabs');
    for (const k of Object.keys(BANNERS)) tabs.appendChild(h('button.banner-tab' + (banner === k ? '.on' : ''), { onClick: () => { banner = k; sfx('tab'); refresh(); } }, BANNERS[k].name));
    page.appendChild(tabs);
    const b = BANNERS[banner];
    const feat = featured(banner);
    page.appendChild(h('div.banner-heroes', ...feat.map(d => img(d.img))));
    page.appendChild(h('div.banner-card',
      h('h2', b.name), h('p', b.desc),
      h('div.row', { style: { marginTop: '8px', gap: '6px', flexWrap: 'wrap' } },
        h('span.tag', { style: { color: '#ffe7a0' } }, '등장 영웅: ' + feat.map(d => d.name).join(' · ')),
        h('button.btn.dark.sm', { onClick: () => ratesModal(banner) }, '확률 정보'),
        banner === 'star' ? h('button.btn.dark.sm', { onClick: () => wishlistModal() }, `소원 목록 (${S.gacha.wishlist.length}/4)`) : null)));
    const acts = h('div.summon-actions');
    if (banner === 'element') {
      const pick = h('div.el-pick');
      for (const e of MAIN_ELEMENTS) pick.appendChild(h('button.fchip' + (chosenEl === e ? '.on' : ''), { onClick: () => { chosenEl = e; refresh(); } }, img(ELEMENTS[e].icon)));
      acts.appendChild(pick);
    }
    if (banner === 'star') acts.appendChild(h('div.pity', `전설 확정까지 `, h('b', PITY_LIMIT - S.gacha.pity), '회'));
    if (banner === 'nebula') acts.appendChild(h('div.pity', `광휘/공허 전설 확정까지 `, h('b', NEB_PITY - S.gacha.nebPity), '회'));
    const resKey = { star: 'scroll', element: 'escroll', friend: 'hearts', nebula: 'nebula' }[banner];
    acts.appendChild(h('div.pity', img(RESOURCES[resKey].icon, '', { style: 'width:20px;vertical-align:middle' }), ` ${RESOURCES[resKey].name} ${fmt(S.res[resKey] || 0)}`, '  ', img('icons/gem', '', { style: 'width:20px;vertical-align:middle' }), ' ' + fmt(S.res.gems)));
    const btn = (kind) => {
      const c = payOption(banner, kind);
      const [k, v] = Object.entries(c)[0];
      return h('button.btn.lg.grow' + (kind === 'ten' ? '.shine' : '.blue'), { id: kind === 'ten' ? 'btn-ten' : 'btn-single', onClick: () => doSummon(kind) },
        h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.15 } },
          h('span', kind === 'ten' ? '10회 소환' : '1회 소환'),
          h('span', { style: { fontSize: '12px', display: 'flex', alignItems: 'center', gap: '3px' } }, img(RESOURCES[k].icon, '', { style: 'width:18px;height:18px' }), fmt(v))));
    };
    acts.appendChild(h('div.row', btn('single'), btn('ten')));
    page.appendChild(acts);
  },
});

function doSummon(kind) {
  const count = kind === 'ten' ? 10 : 1;
  const c = payOption(banner, kind);
  if (!canAfford(c)) {
    const [k] = Object.keys(c);
    toast(`${RESOURCES[k].name}이(가) 부족합니다.`); sfx('error'); return;
  }
  spend(c);
  let results;
  if (banner === 'nebula') {
    results = nebulaSummon(count);
    for (const r of results) if (r.kind === 'res') grant(r.item);
  } else {
    const guarantee = banner === 'star' && count === 10 && !S.flags.firstTen;
    results = summon(banner, count, banner === 'element' ? chosenEl : null, { guaranteeSSR: guarantee }).map(r => ({ kind: 'hero', ...r }));
    if (guarantee) S.flags.firstTen = true;
  }
  save(); changed('heroes');
  playSummon(results, () => doSummon(kind), kind);
}

// ───── 소환 연출 ─────
function playSummon(results, again, kind) {
  const best = results.some(r => r.kind === 'hero' && r.rarity === 'SSR') ? 'SSR' : results.some(r => r.kind === 'hero' && r.rarity === 'SR') ? 'SR' : 'R';
  const beam = { SSR: 'rgba(255,210,90,.95)', SR: 'rgba(190,130,255,.9)', R: 'rgba(140,200,255,.85)' }[best];
  const root = h('div.summon-anim');
  const ov = openOverlay(root, { refreshOnClose: true });
  playBgm('summon');
  const bg = h('div.sa-bg', { style: { backgroundImage: `url(${A('bg/summon')})` } });
  const circle = h('div.circle');
  const beamEl = h('div.beam', { style: { '--beam': beam } });
  beamEl.style.setProperty('--beam', beam);
  const white = h('div.whiteout');
  const hint = h('div.sa-hint', '터치하여 건너뛰기');
  const skipBtn = h('button.btn.dark.sm.sa-skip', { onClick: (e) => { e.stopPropagation(); reveal(true); } }, '건너뛰기 ▶▶');
  root.append(bg, circle, beamEl, white, hint, skipBtn);
  sfx('summon');
  // 떨어지는 오브
  const orbs = [];
  results.forEach((r, i) => {
    const col = r.kind !== 'hero' ? '#8fd0ff' : RARITY[r.rarity].color;
    const o = h('div.orb', { style: { left: (20 + Math.random() * 60) + '%', top: (45 + Math.random() * 25) + '%', '--oc': col, animationDelay: (0.25 + i * 0.07) + 's' } });
    o.style.setProperty('--oc', col);
    root.appendChild(o); orbs.push(o);
  });
  let phase = 0;
  const tmr = setTimeout(() => reveal(false), 1900);
  root.addEventListener('click', () => { if (phase === 0) reveal(false); });

  function reveal(skipAll) {
    if (phase !== 0) { if (skipAll) flipAll(true); return; }
    phase = 1; clearTimeout(tmr);
    white.classList.add('go');
    hint.remove();
    setTimeout(() => {
      orbs.forEach(o => o.remove()); beamEl.remove(); circle.style.opacity = 0.35;
      showCards(skipAll);
    }, 300);
  }
  let cards = [], flipIdx = 0, waiting = false;
  function showCards(skipAll) {
    const grid = h('div.cards-grid' + (results.length === 1 ? '.single' : ''));
    root.appendChild(grid);
    cards = results.map((r) => {
      const rar = r.kind === 'hero' ? r.rarity : 'R';
      let front;
      if (r.kind === 'hero') front = h('div.face.front', heroCard(r.id, { noLevel: true, isNew: r.isNew }));
      else { const [k, v] = Object.entries(r.item)[0]; front = h('div.face.front.res-face', img(RESOURCES[k].icon), h('span', `${RESOURCES[k].name} ${fmt(v)}`)); }
      const c = h('div.scard.r-' + rar, h('div.inner', h('div.face.back'), front));
      c.addEventListener('click', (e) => { e.stopPropagation(); flipOne(results.indexOf(r)); });
      grid.appendChild(c);
      return c;
    });
    const foot = h('div', { style: { position: 'absolute', left: '12px', right: '12px', bottom: '6%', display: 'flex', gap: '8px', zIndex: 4 } },
      h('button.btn.dark.grow', { onClick: (e) => { e.stopPropagation(); flipAll(true); finish(); } }, '확인'),
      h('button.btn.grow.shine', { onClick: (e) => { e.stopPropagation(); flipAll(true); finish(); setTimeout(again, 60); } }, kind === 'ten' ? '다시 10회' : '다시 1회'));
    root.appendChild(foot);
    skipBtn.textContent = '모두 열기';
    autoFlip(skipAll);
  }
  function autoFlip(fast) {
    if (waiting) return;
    if (flipIdx >= cards.length) return;
    flipOne(flipIdx, fast);
    if (!waiting) setTimeout(() => autoFlip(fast), fast ? 40 : 160);
  }
  function flipOne(i, fast) {
    const c = cards[i]; if (!c || c.classList.contains('flip')) return;
    c.classList.add('flip'); sfx('flip');
    if (i >= flipIdx) flipIdx = i + 1;
    const r = results[i];
    if (r.kind === 'hero' && r.rarity === 'SSR') {
      sfx('ssr'); waiting = true;
      ssrReveal(r, () => { waiting = false; autoFlip(fast); });
    } else if (r.kind === 'hero' && r.rarity === 'SR') sfx('sr');
  }
  function flipAll(noReveal) { cards.forEach((c, i) => { if (!c.classList.contains('flip')) { c.classList.add('flip'); } }); flipIdx = cards.length; }
  function ssrReveal(r, done) {
    const d = HERO_MAP[r.id];
    const col = ELEMENTS[d.element].glow;
    const el = h('div.ssr-reveal', { style: { '--rc': col } },
      h('div.rays'), img(d.img, 'rv-art'),
      h('div.rv-rar', r.rv ? '✦ 광휘·공허 전설 ✦' : '✦ 전설 영웅 ✦'),
      h('div.rv-name', d.name), h('div.rv-title', `${ELEMENTS[d.element].name} · ${CLASSES[d.cls].name} — ${d.title}`),
      r.isNew ? h('div.rv-new', 'NEW!') : h('div.rv-title', { style: { marginTop: '6px', color: '#9ff6ff' } }, '복제본 +1 (승급 재료)'),
      h('div.sa-hint', { style: { bottom: '6%' } }, '터치하여 계속'));
    el.style.setProperty('--rc', col);
    el.addEventListener('click', (e) => { e.stopPropagation(); el.remove(); done(); });
    root.appendChild(el);
  }
  function finish() { ov.close(); playBgm('summon'); }
}

function ratesModal(key) {
  const b = BANNERS[key];
  const body = h('div.small', { style: { lineHeight: 1.8 } });
  if (key === 'nebula') {
    const tot = NEBULA_TABLE.reduce((s, x) => s + x.w, 0);
    for (const x of NEBULA_TABLE) body.appendChild(h('div.row', { style: { justifyContent: 'space-between' } }, h('span', x.label), h('b', (x.w / tot * 100).toFixed(2) + '%')));
    body.appendChild(h('div.tiny.muted', { style: { marginTop: '8px' } }, `${NEB_PITY}회 이내 광휘/공허 전설 영웅 확정`));
  } else {
    const names = { SSR: '전설 영웅', SSR_RV: '광휘/공허 전설', SR: '영웅 등급', R: '희귀 등급' };
    for (const r of b.rates) body.appendChild(h('div.row', { style: { justifyContent: 'space-between' } }, h('span', names[r.r]), h('b', r.w + '%')));
    if (key === 'star') body.appendChild(h('div.tiny.muted', { style: { marginTop: '8px' } }, `• ${PITY_LIMIT}회 이내 전설 영웅 확정\n• 10회 소환 시 영웅 등급 이상 1명 확정\n• 소원 목록 등록 시 전설 등장의 50%가 소원 영웅`));
  }
  body.querySelectorAll('.tiny').forEach(e => (e.style.whiteSpace = 'pre-line'));
  modal({ title: b.name + ' 확률', body, buttons: [{ text: '확인' }] });
}

function wishlistModal() {
  const sel = new Set(S.gacha.wishlist);
  const grid = h('div.hgrid');
  const draw = () => {
    clear(grid);
    for (const d of HEROES.filter(x => x.rarity === 'SSR' && MAIN_ELEMENTS.includes(x.element))) {
      grid.appendChild(h('div', heroCard(d.id, { noLevel: true, badge: sel.has(d.id) ? '★' : null, onClick: () => {
        if (sel.has(d.id)) sel.delete(d.id); else if (sel.size < 4) sel.add(d.id); else toast('최대 4명까지 등록할 수 있습니다.');
        draw();
      } }), h('div.tiny.center', d.name)));
    }
  };
  draw();
  modal({ title: '소원 목록', full: true, body: h('div', h('div.small.muted', { style: { marginBottom: '8px' } }, '별의 소환에서 전설 영웅이 나올 때 50% 확률로 소원 목록의 영웅이 등장합니다. (최대 4명)'), grid),
    buttons: [{ text: '저장', onClick: () => { S.gacha.wishlist = [...sel]; save(); toast('소원 목록을 저장했습니다.'); refresh(); } }] });
}
