// 소환(가챠) 시스템
import { HEROES } from '../data/heroes.js';
import { MAIN_ELEMENTS } from '../data/config.js';
import { S, addHero, track } from './state.js';
import { weighted } from './util.js';

export const SUMMON_COST = { single: 200, ten: 1800 };
export const PITY_LIMIT = 30;
export const NEB_PITY = 40;

export const BANNERS = {
  star: {
    key: 'star', name: '별의 소환', desc: '모든 원소의 영웅이 등장합니다. 30회 이내 전설 영웅 확정!',
    rates: [{ r: 'SSR', w: 4.5 }, { r: 'SSR_RV', w: 0.5 }, { r: 'SR', w: 43 }, { r: 'R', w: 52 }],
  },
  element: {
    key: 'element', name: '원소 소환', desc: '선택한 원소의 영웅만 등장합니다. 전설 확률 6%.',
    rates: [{ r: 'SSR', w: 6 }, { r: 'SR', w: 44 }, { r: 'R', w: 50 }],
  },
  friend: {
    key: 'friend', name: '우정 소환', desc: '우정 포인트로 소환합니다.',
    rates: [{ r: 'SSR', w: 1 }, { r: 'SR', w: 27 }, { r: 'R', w: 72 }],
  },
  nebula: {
    key: 'nebula', name: '성운 소환', desc: '광휘·공허 영웅을 노려라! 40회 이내 광휘/공허 영웅 확정.',
  },
};

export const NEBULA_TABLE = [
  { w: 1.5, kind: 'hero', pool: 'RV', label: '광휘/공허 전설 영웅' },
  { w: 4, kind: 'hero', pool: 'SSR', label: '전설 영웅' },
  { w: 4.5, kind: 'res', item: { soulstone: 1 }, label: '전설 영혼석' },
  { w: 6, kind: 'res', item: { gems: 500 }, label: '보석 500' },
  { w: 16, kind: 'res', item: { gems: 120 }, label: '보석 120' },
  { w: 18, kind: 'res', item: { essence: 800 }, label: '영혼 정수 800' },
  { w: 18, kind: 'res', item: { exp: 60000 }, label: '경험치 6만' },
  { w: 20, kind: 'res', item: { gold: 80000 }, label: '골드 8만' },
  { w: 12, kind: 'res', item: { scroll: 1 }, label: '별의 두루마리' },
];

function poolOf(rarity, element) {
  if (rarity === 'SSR_RV') return HEROES.filter(h => h.rarity === 'SSR' && (h.element === 'radiant' || h.element === 'void'));
  let p = HEROES.filter(h => h.rarity === rarity && MAIN_ELEMENTS.includes(h.element));
  if (element) p = p.filter(h => h.element === element);
  return p;
}

function pickHero(rarity, element, useWish) {
  const pool = poolOf(rarity, element);
  if (useWish && rarity === 'SSR' && S.gacha.wishlist.length && Math.random() < 0.5) {
    const wl = pool.filter(h => S.gacha.wishlist.includes(h.id));
    if (wl.length) return wl[Math.floor(Math.random() * wl.length)];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

// 결과: [{id, rarity, isNew}]
export function summon(bannerKey, count, element, opts = {}) {
  const banner = BANNERS[bannerKey];
  const results = [];
  let gotSR = false;
  for (let i = 0; i < count; i++) {
    let rarity = weighted(banner.rates.map(x => ({ ...x }))).r;
    if (bannerKey === 'star') {
      S.gacha.pity++;
      if (S.gacha.pity >= PITY_LIMIT && !rarity.startsWith('SSR')) rarity = 'SSR';
      if (rarity.startsWith('SSR')) S.gacha.pity = 0;
    }
    // 10연차 영웅 등급 이상 1회 보장 (튜토리얼 첫 10연은 전설 확정)
    if (count === 10 && i === 9 && !gotSR && rarity === 'R') rarity = 'SR';
    if (opts.guaranteeSSR && count === 10 && i === 9 && !results.some(r => r.rarity === 'SSR')) rarity = 'SSR';
    if (rarity !== 'R') gotSR = true;
    const def = pickHero(rarity, bannerKey === 'element' ? element : null, bannerKey === 'star');
    const isNew = !S.heroes[def.id] && !results.some(r => r.id === def.id);
    results.push({ id: def.id, rarity: def.rarity, rv: rarity === 'SSR_RV', isNew });
  }
  for (const r of results) addHero(r.id, 1);
  S.gacha.total += count;
  S.stats.summons += count;
  track('summon', count);
  return results;
}

export function nebulaSummon(count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    S.gacha.nebPity++;
    let it = weighted(NEBULA_TABLE.map(x => ({ ...x })));
    if (S.gacha.nebPity >= NEB_PITY) it = NEBULA_TABLE[0];
    if (it.kind === 'hero') {
      const pool = it.pool === 'RV' ? poolOf('SSR_RV') : poolOf('SSR');
      const def = pool[Math.floor(Math.random() * pool.length)];
      if (it.pool === 'RV') S.gacha.nebPity = 0;
      const isNew = !S.heroes[def.id];
      addHero(def.id, 1);
      out.push({ kind: 'hero', id: def.id, rarity: 'SSR', rv: it.pool === 'RV', isNew });
    } else {
      out.push({ kind: 'res', item: it.item, label: it.label });
    }
  }
  S.gacha.total += count;
  track('summon', count);
  return out;
}
