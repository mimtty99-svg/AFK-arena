// 게임 상태(세이브), 서버 슬롯, 자원/영웅/장비 관리
import { RARITY, SERVERS, RESOURCES } from '../data/config.js';
import { HERO_MAP } from '../data/heroes.js';
import { dayKey, weekKey, uid } from './util.js';

const META_KEY = 'asteria_meta_v1';
const saveKey = (server) => `asteria_save_v1_${server}`;

export let S = null;
const listeners = new Set();
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function changed(what = 'all') { for (const fn of listeners) { try { fn(what); } catch (e) { console.error(e); } } }

// ───── 메타 (서버 목록/마지막 접속 서버) ─────
export function getMeta() {
  try { return JSON.parse(localStorage.getItem(META_KEY)) || { lastServer: 'S12', servers: {} }; }
  catch { return { lastServer: 'S12', servers: {} }; }
}
export function setMeta(m) { localStorage.setItem(META_KEY, JSON.stringify(m)); }
export function hasSave(server) { return !!localStorage.getItem(saveKey(server)); }
export function serverInfo(server) { return getMeta().servers[server] || null; }

export function load(server) {
  const raw = localStorage.getItem(saveKey(server));
  if (!raw) { S = null; return null; }
  try { S = migrate(JSON.parse(raw)); } catch (e) { console.error(e); S = null; }
  return S;
}
export function save() {
  if (!S) return;
  S.lastSave = Date.now();
  localStorage.setItem(saveKey(S.server), JSON.stringify(S));
  const m = getMeta();
  m.lastServer = S.server;
  m.servers[S.server] = { name: S.player.name, level: S.player.level, avatar: S.player.avatar, stage: S.campaign.cleared };
  setMeta(m);
}
export function deleteSave(server) {
  localStorage.removeItem(saveKey(server));
  const m = getMeta(); delete m.servers[server]; setMeta(m);
}
export function exportSave() { save(); return btoa(unescape(encodeURIComponent(JSON.stringify(S)))); }
export function importSave(str) {
  const obj = JSON.parse(decodeURIComponent(escape(atob(str.trim()))));
  if (!obj || !obj.player || !obj.heroes) throw new Error('잘못된 세이브 데이터');
  S = migrate(obj); save(); return S;
}

function migrate(s) {
  const d = defaults(s.server || 'S12', s.player?.name || '모험가');
  // 얕은 병합으로 누락 필드 보강
  for (const k of Object.keys(d)) {
    if (s[k] === undefined) s[k] = d[k];
    else if (typeof d[k] === 'object' && !Array.isArray(d[k]) && d[k] !== null) {
      for (const kk of Object.keys(d[k])) if (s[k][kk] === undefined) s[k][kk] = d[k][kk];
    }
  }
  return s;
}

function defaults(server, name) {
  const now = Date.now();
  return {
    v: 1, server, created: now, lastSave: now,
    player: { name, level: 1, exp: 0, avatar: 'astra', title: '견습 별지기' },
    res: { gold: 0, gems: 0, exp: 0, essence: 0, scroll: 0, escroll: 0, hearts: 0, nebula: 0, crystal: 0, tstone: 0, soulstone: 0, arenacoin: 0, labycoin: 0, raidcoin: 0, enhance: 0 },
    heroes: {},
    gear: {},
    formation: { campaign: [null, null, null, null, null], tower: null, arena: null, raid: null, laby: null },
    campaign: { stage: 1, cleared: 0, idleStart: now, fastDay: '', fastCount: 0 },
    tower: { floor: 1 },
    arena: { rating: 1000, day: '', tickets: 5, wins: 0, losses: 0, opponents: [], history: [] },
    laby: { day: '', run: null, clears: 0 },
    raid: { day: '', tries: 3, best: 0, total: 0, claimed: [] },
    bounty: { day: '', quests: [], refreshes: 0 },
    quests: { day: '', week: '', d: {}, w: {}, dClaimed: [], wClaimed: [], dChest: [], wChest: [] },
    ach: {},
    stats: { summons: 0, battlesWon: 0, towerBest: 0, ascends: 0, heroesGot: 0, idleClaims: 0, arenaWins: 0, labyClears: 0, raidDmg: 0, levelups: 0 },
    gacha: { pity: 0, nebPity: 0, wishlist: [], total: 0 },
    mail: [],
    login: { lastDay: '', streak: 0, claimedDay: '', cycle: 0 },
    friends: { day: '', sent: [], got: [] },
    shop: { day: '', items: [], refreshes: 0 },
    codex: { claimed: [] },
    settings: { bgm: 0.45, sfx: 0.7, speed: 1, auto: true, splash: 'keyart', lowfx: false },
    tutorial: { step: 0, done: false },
    flags: {},
    lastDaily: '',
  };
}

export function newGame(server, name) {
  S = defaults(server, name);
  // 시작 영웅
  for (const id of ['barun', 'rina', 'rocky', 'moa', 'marin']) addHero(id, 1, true);
  S.formation.campaign = ['rocky', 'barun', 'rina', 'moa', 'marin'];
  S.res.gold = 30000; S.res.exp = 40000; S.res.essence = 800; S.res.gems = 3000; S.res.scroll = 0;
  sendMail({ title: '아스테리아에 오신 것을 환영합니다!', from: '별의 현자 아스트라',
    body: '별지기님, 부서진 별 아스테리아를 되살릴 여정에 함께해 주셔서 감사합니다.\n작은 선물을 준비했어요. 영웅들과 함께 힘내세요!',
    items: { gems: 2000, scroll: 10, gold: 50000, exp: 60000, essence: 1500 } });
  sendMail({ title: '[신규 서버 오픈 기념] 축하 선물', from: '운영팀',
    body: `${server} 서버 오픈을 축하합니다! 오픈 기념 성운 카드와 두루마리를 드립니다.`,
    items: { nebula: 5, escroll: 5, hearts: 100 } });
  dailyReset(true);
  save();
  return S;
}

// ───── 자원 ─────
export function res(k) { return S.res[k] || 0; }
export function canAfford(cost) {
  for (const [k, v] of Object.entries(cost || {})) if ((S.res[k] || 0) < v) return false;
  return true;
}
export function spend(cost) {
  if (!canAfford(cost)) return false;
  for (const [k, v] of Object.entries(cost)) S.res[k] -= v;
  changed('res');
  return true;
}
// 보상 지급: {gold, gems, ..., heroes: [{id,n}], gear: [{slot,q,el}]}
export function grant(rw) {
  const got = [];
  if (!rw) return got;
  for (const [k, v] of Object.entries(rw)) {
    if (k === 'heroes') { for (const h of v) { addHero(h.id, h.n || 1); got.push({ hero: h.id, n: h.n || 1 }); } continue; }
    if (k === 'gear') { for (const g of v) { const it = addGear(g.slot, g.q, g.el, g.star); got.push({ gear: it }); } continue; }
    if (k === 'pexp') { addPlayerExp(v); got.push({ res: 'pexp', n: Math.floor(v) }); continue; }
    if (!RESOURCES[k]) continue;
    const n = Math.floor(v);
    if (n <= 0) continue;
    S.res[k] = (S.res[k] || 0) + n;
    got.push({ res: k, n });
  }
  changed('res');
  return got;
}

export function playerExpNeed(lv) { return Math.floor(100 * Math.pow(lv, 1.5) + 200); }
export function addPlayerExp(n) {
  const p = S.player;
  p.exp += Math.floor(n);
  let ups = 0;
  while (p.exp >= playerExpNeed(p.level)) { p.exp -= playerExpNeed(p.level); p.level++; ups++; }
  if (ups) { S.res.gems += 50 * ups; changed('player'); }
  return ups;
}

// ───── 영웅 ─────
export function addHero(id, n = 1, silent = false) {
  const def = HERO_MAP[id];
  if (!def) return;
  const h = S.heroes[id];
  if (!h) {
    S.heroes[id] = { level: 1, tier: RARITY[def.rarity].startTier, copies: n - 1, gear: { weapon: null, helmet: null, armor: null, boots: null }, engrave: 0, got: Date.now(), isNew: !silent };
    S.stats.heroesGot = Object.keys(S.heroes).length;
  } else {
    h.copies += n;
  }
  changed('heroes');
}
export function ownedHeroIds() { return Object.keys(S.heroes); }

// ───── 장비 ─────
export function addGear(slot, q, el = null, star = 0) {
  const id = 'g' + uid();
  S.gear[id] = { id, slot, q, star, el, owner: null };
  changed('gear');
  return S.gear[id];
}
export function equip(heroId, gearId) {
  const it = S.gear[gearId]; const h = S.heroes[heroId];
  if (!it || !h) return;
  // 이전 소유자 해제
  if (it.owner && S.heroes[it.owner]) S.heroes[it.owner].gear[it.slot] = null;
  const prev = h.gear[it.slot];
  if (prev && S.gear[prev]) S.gear[prev].owner = null;
  h.gear[it.slot] = gearId; it.owner = heroId;
  changed('gear');
}
export function unequip(heroId, slot) {
  const h = S.heroes[heroId]; if (!h) return;
  const gid = h.gear[slot];
  if (gid && S.gear[gid]) S.gear[gid].owner = null;
  h.gear[slot] = null;
  changed('gear');
}
export function heroGear(heroId) {
  const h = S.heroes[heroId];
  if (!h) return [];
  return Object.values(h.gear).map(g => (g ? S.gear[g] : null)).filter(Boolean);
}

// ───── 우편 ─────
export function sendMail(m) {
  S.mail.unshift({ id: uid(), ts: Date.now(), claimed: false, ...m });
  if (S.mail.length > 60) S.mail.length = 60;
  changed('mail');
}

// ───── 퀘스트/업적 진행 추적 ─────
export function track(ev, n = 1) {
  if (!S) return;
  S.quests.d[ev] = (S.quests.d[ev] || 0) + n;
  S.quests.w[ev] = (S.quests.w[ev] || 0) + n;
  changed('quests');
}

// ───── 일일/주간 초기화 ─────
export function dailyReset(force = false) {
  const today = dayKey();
  const wk = weekKey();
  let didDaily = false;
  if (force || S.lastDaily !== today) {
    S.lastDaily = today;
    S.quests.day = today; S.quests.d = {}; S.quests.dClaimed = []; S.quests.dChest = [];
    S.campaign.fastDay = today; S.campaign.fastCount = 0;
    S.arena.day = today; S.arena.tickets = 5;
    S.raid.day = today; S.raid.tries = 3; S.raid.claimed = [];
    S.friends.day = today; S.friends.sent = []; S.friends.got = [];
    S.shop.day = ''; // 다음 접속 시 상점 갱신
    S.bounty.day = '';
    S.laby.day = today; S.laby.run = null;
    // 출석
    if (S.login.lastDay !== today) {
      const y = new Date(); y.setDate(y.getDate() - 1);
      S.login.streak = (S.login.lastDay === dayKey(y.getTime())) ? S.login.streak + 1 : 1;
      S.login.lastDay = today;
    }
    didDaily = true;
    track('login');
  }
  if (S.quests.week !== wk) {
    S.quests.week = wk; S.quests.w = {}; S.quests.wClaimed = []; S.quests.wChest = [];
  }
  return didDaily;
}

export { SERVERS };
