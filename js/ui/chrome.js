// 상단 바(프로필/재화) + 하단 내비게이션 + 알림 배지
import { $, h, img, clear, toast } from './dom.js';
import { S, onChange, playerExpNeed } from '../core/state.js';
import { HERO_MAP } from '../data/heroes.js';
import { fmt, dayKey } from '../core/util.js';
import { idleSeconds } from '../core/content.js';
import { DAILY_QUESTS, DAILY_CHESTS, WEEKLY_QUESTS, WEEKLY_CHESTS, ACHIEVEMENTS } from '../data/tables.js';
import { go, current, onAfterGo } from './router.js';
import { sfx } from './audio.js';

const NAV = [
  { key: 'town', name: '성역', icon: 'icons/nav_town' },
  { key: 'campaign', name: '모험', icon: 'icons/nav_campaign' },
  { key: 'heroes', name: '영웅', icon: 'icons/nav_heroes' },
  { key: 'summon', name: '소환', icon: 'icons/nav_summon' },
  { key: 'bag', name: '가방', icon: 'icons/nav_bag' },
];
const TAB_OF = { town: 'town', campaign: 'campaign', heroes: 'heroes', summon: 'summon', bag: 'bag',
  tower: 'town', arena: 'town', laby: 'town', bounty: 'town', raid: 'town', shop: 'town', forge: 'town', shrine: 'town', resonance: 'town', codex: 'town',
  quests: 'campaign', mail: 'campaign', friends: 'campaign' };

let openProfile = () => {};
export function setProfileOpener(fn) { openProfile = fn; }
let openTopup = () => {};
export function setTopupOpener(fn) { openTopup = fn; }

export function buildChrome() {
  const tb = $('#topbar'); const nb = $('#navbar');
  clear(tb); clear(nb);
  tb.appendChild(h('div.profile', { onClick: () => openProfile() },
    h('div.avatar', img(HERO_MAP[S.player.avatar]?.img || 'heroes/astra', '', { id: 'tb-avatar' }), h('span.lv#tb-lv', '')),
    h('div', h('div.pname#tb-name', ''), h('div.pexp', h('i#tb-exp')))));
  const resBox = h('div.topbar-res');
  for (const k of ['gold', 'gems']) {
    resBox.appendChild(h('div.res-pill', { onClick: () => openTopup(k) },
      img(k === 'gold' ? 'icons/gold' : 'icons/gem'), h('span#tb-' + k, ''), h('span.plus', '+')));
  }
  tb.appendChild(resBox);
  for (const n of NAV) {
    nb.appendChild(h('button.nav-item', { dataset: { nav: n.key }, onClick: () => { sfx('tab'); if (current() !== n.key) go(n.key); } },
      img(n.icon), h('span', n.name), h('i.dot.hidden', { dataset: { dot: n.key } })));
  }
  updateChrome();
}

export function updateChrome() {
  if (!S) return;
  const p = S.player;
  const set = (id, v) => { const e = document.getElementById(id); if (e && e.textContent !== v) e.textContent = v; };
  set('tb-name', p.name); set('tb-lv', 'Lv.' + p.level);
  set('tb-gold', fmt(S.res.gold)); set('tb-gems', fmt(S.res.gems));
  const ex = document.getElementById('tb-exp'); if (ex) ex.style.width = Math.min(100, p.exp / playerExpNeed(p.level) * 100) + '%';
  const av = document.getElementById('tb-avatar'); const want = 'assets/' + (HERO_MAP[p.avatar]?.img || 'heroes/astra') + '.webp';
  if (av && !av.src.endsWith(want)) av.src = want;
  const tab = TAB_OF[current()] || null;
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('on', b.dataset.nav === tab));
  const bd = badges();
  document.querySelectorAll('[data-dot]').forEach(d => d.classList.toggle('hidden', !bd[d.dataset.dot]));
}

// ───── 알림 배지 계산 ─────
export function questClaimable() {
  if (!S) return false;
  const q = S.quests;
  for (const d of DAILY_QUESTS) if ((q.d[d.ev] || 0) >= d.need && !q.dClaimed.includes(d.id)) return true;
  for (const d of WEEKLY_QUESTS) if ((q.w[d.ev] || 0) >= d.need && !q.wClaimed.includes(d.id)) return true;
  const dp = dailyPts(), wp = weeklyPts();
  if (DAILY_CHESTS.some((c, i) => dp >= c.pts && !q.dChest.includes(i))) return true;
  if (WEEKLY_CHESTS.some((c, i) => wp >= c.pts && !q.wChest.includes(i))) return true;
  for (const a of ACHIEVEMENTS) { const i = S.ach[a.id] || 0; if (i < a.steps.length && a.val(S) >= a.steps[i]) return true; }
  return false;
}
export function dailyPts() { return DAILY_QUESTS.filter(d => S.quests.dClaimed.includes(d.id)).reduce((s, d) => s + d.pts, 0); }
export function weeklyPts() { return WEEKLY_QUESTS.filter(d => S.quests.wClaimed.includes(d.id)).reduce((s, d) => s + d.pts, 0); }

export function badges() {
  const b = {};
  b.mail = S.mail.some(m => !m.claimed && m.items && Object.keys(m.items).length);
  b.quests = questClaimable();
  b.login = S.login.claimedDay !== dayKey();
  b.friends = S.friends.got.length < 10 || S.friends.sent.length < 10;
  b.codex = Object.keys(S.heroes).some(id => !S.codex.claimed.includes(id));
  b.bounty = S.campaign.cleared >= 7 && (S.bounty.quests || []).some(q => q.state === 'running' && Date.now() >= q.end);
  b.heroes = Object.values(S.heroes).some(x => x.isNew);
  b.summon = S.res.scroll >= 1 || S.res.escroll >= 1 || S.res.nebula >= 1 || S.res.hearts >= 200;
  b.campaign = idleSeconds() >= 3600 || S.campaign.fastCount === 0 || b.mail || b.quests || b.login;
  b.town = b.bounty || b.codex || (S.campaign.cleared >= 10 && S.arena.tickets > 0 && S.quests.d.arena === undefined);
  b.bag = S.res.soulstone >= 10;
  return b;
}

let pending = false;
export function initChromeAutoUpdate() {
  onChange(() => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; updateChrome(); }); });
  onAfterGo(() => updateChrome());
  setInterval(updateChrome, 5000);
}
