// 콘텐츠 모드: 시련의 탑, 투기장, 별무리 미궁, 현상금 게시판, 공허의 문(토벌)
import { h, img, A, clear, toast, modal, rewardList, rewardPopup, heroCard, elIcon, costRow, confirmBox } from './dom.js';
import { register, refresh, pageHead, go } from './router.js';
import { S, save, grant, spend, canAfford, track, changed } from '../core/state.js';
import { HEROES, HERO_MAP, BOSSES } from '../data/heroes.js';
import { ELEMENTS, MAIN_ELEMENTS, RARITY, RESOURCES } from '../data/config.js';
import { towerEnemies, towerReward, playerTeam, teamPower, heroPower, genArenaOpponents, arenaTeam, arenaRank, labyEnemies, raidBoss, RAID_TIERS } from '../core/content.js';
import { RELICS, BOUNTY_NAMES, BOUNTY_GRADES } from '../data/tables.js';
import { fmt, fmtTime, mulberry32, hashStr, weighted, shuffle, dayKey, clamp, uid } from '../core/util.js';
import { openPrepare, getFormation, autoFormation } from './formation.js';
import { openBattle } from './battleView.js';
import { powerOf } from '../core/hero.js';
import { sfx } from './audio.js';

function bgPage(root, bg, title, opts = {}) {
  const page = h('div.page', { style: { background: `linear-gradient(180deg, rgba(5,8,24,.55), rgba(5,8,24,.35) 30%, rgba(5,8,24,.92) 70%), url(${A(bg)}) center/cover` } });
  root.appendChild(page);
  page.appendChild(pageHead(title, opts));
  const body = h('div.page-body.scroll');
  page.appendChild(body);
  return body;
}
function afterBattle(r) {
  if (r.action === 'formation') return;
  if (r.action && r.action.startsWith('goto:')) go(r.action.slice(5));
  else refresh();
}

// ═════════════ 시련의 탑 ═════════════
register('tower', {
  bgm: 'town', backdrop: 'bg/tower',
  render(root) {
    const body = bgPage(root, 'bg/tower', '시련의 탑');
    const f = S.tower.floor;
    body.appendChild(h('div.center', { style: { margin: '6px 0 4px' } },
      h('div.small.muted', '현재 도전 층'), h('div', { style: { font: '900 46px var(--serif)', color: '#ffe7a0', textShadow: '0 0 18px #ff9d2e' } }, f + '층'),
      h('div.tiny.muted', `최고 기록 ${S.tower.floor - 1}층 · 10층마다 보스`)));
    const fl = h('div.tower-floors');
    for (let k = f - 2; k <= f + 3; k++) {
      if (k < 1) continue;
      const boss = k % 10 === 0;
      fl.appendChild(h('div.floor' + (k === f ? '.cur' : '') + (k < f ? '.done' : '') + (boss ? '.boss' : ''),
        h('div.fn', `${k}층 ${boss ? '👑' : ''}`), h('div.tiny.muted', k < f ? '돌파 ✔' : k === f ? '도전 가능' : boss ? '보스 층' : '')));
    }
    body.appendChild(fl);
    body.appendChild(h('div.subpanel', { style: { padding: '10px' } }, h('div.small.gold', { style: { marginBottom: '6px' } }, `${f}층 돌파 보상`), rewardList(toGot(towerReward(f)), false)));
    const enemies = towerEnemies(f);
    body.appendChild(h('div.center', { style: { marginTop: '12px' } },
      h('div.small', { style: { color: '#ff9aa6', marginBottom: '6px' } }, '적 전투력 ⚔ ' + fmt(enemies.reduce((s, u) => s + powerOf(u.stats), 0))),
      h('button.btn.lg.shine', { style: { minWidth: '220px' }, onClick: () => fightTower(f) }, `⚔ ${f}층 도전`)));
  },
});
function toGot(rw) { const g = []; for (const [k, v] of Object.entries(rw)) { if (k === 'gear') v.forEach(x => g.push({ gear: { ...x, star: 0 } })); else if (v > 0 && RESOURCES[k]) g.push({ res: k, n: Math.floor(v) }); } return g; }
function fightTower(f) {
  openPrepare({ key: 'tower', title: `시련의 탑 ${f}층`, enemies: towerEnemies(f), bg: 'bg/tower', onFight: async (ids) => {
    const r = await openBattle({ title: `시련의 탑 ${f}층`, bg: 'bg/tower', mode: 'tower', teamA: playerTeam(ids), teamB: towerEnemies(f),
      onEnd: (res) => {
        track('battle');
        if (res.winner !== 0) return { buttons: [{ text: '재도전', action: 'retry' }, { text: '나가기', action: 'close', cls: 'dark' }] };
        const got = grant(towerReward(f));
        S.tower.floor = f + 1; S.stats.towerBest = Math.max(S.stats.towerBest, f); track('tower');
        save();
        return { got, sub: `${f}층 돌파!`, buttons: [{ text: '다음 층 ▶', action: 'next' }, { text: '나가기', action: 'close', cls: 'dark' }] };
      } });
    if (r.action === 'next') fightTower(S.tower.floor);
    else if (r.action === 'retry') fightTower(f);
    else afterBattle(r);
  } });
}

// ═════════════ 투기장 ═════════════
register('arena', {
  bgm: 'battle', backdrop: 'bg/arena',
  render(root) {
    const body = bgPage(root, 'bg/arena', '투기장');
    const a = S.arena;
    const rk = arenaRank(a.rating);
    if (!a.opponents || !a.opponents.length) { a.opponents = genArenaOpponents(teamPower(getFormation('arena')), a.rating); save(); }
    body.appendChild(h('div.panel', { style: { padding: '12px', display: 'flex', alignItems: 'center', gap: '12px' } },
      h('div', { style: { width: '64px', height: '64px', borderRadius: '50%', display: 'grid', placeItems: 'center', border: `3px solid ${rk.color}`, boxShadow: `0 0 16px ${rk.color}`, font: '900 13px var(--serif)', color: rk.color, textAlign: 'center' } }, rk.name),
      h('div.grow', h('div', { style: { font: '900 24px var(--serif)' } }, fmt(a.rating), h('span.small.muted', ' 점')),
        h('div.tiny.muted', `${a.wins}승 ${a.losses}패 · 오늘 도전권 ${a.tickets}/5`),
        h('div.row.tiny', { style: { marginTop: '4px', gap: '4px' } }, img('icons/arenacoin', '', { style: 'width:18px' }), fmt(S.res.arenacoin))),
      h('div.col', { style: { gap: '6px' } },
        h('button.btn.sm', { disabled: a.rewardDay === dayKey(), onClick: () => {
          const idx = ['브론즈', '실버', '골드', '플래티넘', '다이아몬드', '마스터', '그랜드마스터'].indexOf(rk.name);
          a.rewardDay = dayKey(); const got = grant({ arenacoin: 100 + idx * 60, gems: 20 + idx * 15 }); save(); rewardPopup(got, '일일 랭크 보상'); refresh();
        } }, a.rewardDay === dayKey() ? '수령 완료' : '일일 보상'),
        h('button.btn.dark.sm', { onClick: () => { if (!spend({ gems: 50 })) return toast('보석이 부족합니다.'); a.tickets++; save(); refresh(); } }, '+도전권 💎50'))));
    body.appendChild(h('div.row', { style: { justifyContent: 'space-between', margin: '12px 2px 6px' } }, h('span.small.gold', '도전 상대'),
      h('button.btn.dark.sm', { onClick: () => { a.opponents = genArenaOpponents(teamPower(getFormation('arena')), a.rating); save(); sfx('flip'); refresh(); } }, '↻ 새로고침')));
    for (const op of a.opponents) {
      const ork = arenaRank(op.rating);
      body.appendChild(h('div.li',
        h('div', { style: { width: '50px', height: '50px', borderRadius: '12px', overflow: 'hidden', border: `2px solid ${ork.color}`, flex: 'none', background: '#1b2457' } }, img(HERO_MAP[op.avatar].img, '', { style: 'width:170%;margin-left:-35%;margin-top:-6%' })),
        h('div.li-main', h('div.li-title', op.name, h('span.tiny', { style: { color: ork.color, marginLeft: '6px' } }, ork.name)),
          h('div.li-sub', `${fmt(op.rating)}점 · ⚔ ${fmt(op.power)}`),
          h('div.row', { style: { gap: '2px', marginTop: '3px' } }, ...op.heroes.map(id => elIcon(HERO_MAP[id].element, 16)))),
        h('button.btn.sm', { onClick: () => fightArena(op) }, '도전')));
    }
    if (a.history && a.history.length) {
      body.appendChild(h('div.small.gold', { style: { margin: '12px 2px 6px' } }, '최근 전적'));
      for (const hst of a.history.slice(0, 8)) body.appendChild(h('div.row.small', { style: { justifyContent: 'space-between', padding: '4px 6px', borderBottom: '1px solid rgba(255,255,255,.06)' } },
        h('span', { style: { color: hst.win ? '#7dff8f' : '#ff8a9a', fontWeight: 900 } }, hst.win ? '승리' : '패배'), h('span', hst.name), h('span', (hst.d > 0 ? '+' : '') + hst.d)));
    }
  },
});
function fightArena(op) {
  if (S.arena.tickets <= 0) { toast('도전권이 부족합니다.'); sfx('error'); return; }
  openPrepare({ key: 'arena', title: `투기장 vs ${op.name}`, enemies: arenaTeam(op), bg: 'bg/arena', onFight: async (ids) => {
    const r = await openBattle({ title: `투기장 vs ${op.name}`, bg: 'bg/arena', mode: 'arena', teamA: playerTeam(ids), teamB: arenaTeam(op),
      onEnd: (res) => {
        const a = S.arena; a.tickets--; track('arena');
        const win = res.winner === 0;
        const d = win ? clamp(Math.round(18 + (op.rating - a.rating) / 15), 8, 40) : -clamp(Math.round(12 - (op.rating - a.rating) / 20), 5, 25);
        a.rating = Math.max(800, a.rating + d);
        const got = grant(win ? { arenacoin: 60, gold: 20000 } : { arenacoin: 15 });
        if (win) { a.wins++; S.stats.arenaWins++; } else a.losses++;
        a.history = [{ win, name: op.name, d }, ...(a.history || [])].slice(0, 20);
        a.opponents = genArenaOpponents(teamPower(getFormation('arena')), a.rating);
        save();
        return { got, sub: `랭크 점수 ${d > 0 ? '+' : ''}${d} → ${fmt(a.rating)}`, buttons: [{ text: '확인', action: 'close' }], tips: !win };
      } });
    afterBattle(r);
  } });
}

// ═════════════ 별무리 미궁 ═════════════
const NODE_INFO = {
  battle: { name: '전투', icon: 'icons/cl_warrior' }, elite: { name: '정예', icon: 'icons/cl_assassin' },
  relic: { name: '유물', icon: 'icons/relic' }, spring: { name: '샘', icon: 'icons/spring' },
  chest: { name: '보물', icon: 'icons/labycoin' }, boss: { name: '수문장', icon: 'icons/raidcoin' },
};
function newRun() {
  const seed = dayKey() + ':' + uid();
  const r = mulberry32(hashStr(seed));
  const rows = [];
  for (let i = 0; i < 9; i++) {
    const n = i === 0 ? 2 : 2 + Math.floor(r() * 2);
    const row = [];
    for (let k = 0; k < n; k++) {
      let t = weighted([{ t: 'battle', w: 55 }, { t: 'elite', w: 15 }, { t: 'relic', w: 12 }, { t: 'spring', w: 10 }, { t: 'chest', w: 8 }], r).t;
      if (i === 0) t = 'battle';
      row.push({ t, done: false });
    }
    rows.push(row);
  }
  rows.push([{ t: 'boss', done: false }]);
  const ids = Object.keys(S.heroes);
  const top = ids.slice().sort((a, b) => heroPower(b) - heroPower(a)).slice(0, 5);
  return { seed, rows, row: -1, col: -1, hp: {}, relics: [], power: Math.max(800, teamPower(top)), cleared: false, pendingRelic: null };
}
function labyHp(id) { const run = S.laby.run; return run && run.hp[id] != null ? run.hp[id] : 1; }
function relicExtra() {
  const x = {};
  for (const rid of (S.laby.run?.relics || [])) { const rl = RELICS.find(r => r.id === rid); if (!rl) continue; for (const [k, v] of Object.entries(rl.stat)) x[k] = (x[k] || 0) + v; }
  return x;
}
register('laby', {
  bgm: 'town', backdrop: 'bg/labyrinth',
  render(root) {
    const body = bgPage(root, 'bg/labyrinth', '별무리 미궁');
    if (S.laby.day !== dayKey()) { S.laby.day = dayKey(); S.laby.run = null; }
    const run = S.laby.run;
    if (!run) {
      body.appendChild(h('div.panel', { style: { padding: '16px', marginTop: '20px' } },
        h('div.center', img('icons/labycoin', 'big-icon')),
        h('div.center', { style: { font: '900 20px var(--serif)', color: 'var(--gold)', margin: '8px 0' } }, '오늘의 미궁'),
        h('div.small', { style: { lineHeight: 1.8, whiteSpace: 'pre-line' } }, '• 10개 층을 지나 미궁의 수문장을 쓰러뜨리세요.\n• 영웅의 체력은 전투 사이에 유지됩니다.\n• 정예와 유물 방에서 강력한 유물을 얻을 수 있습니다.\n• 샘에서 체력을 회복하고 쓰러진 영웅을 되살립니다.\n• 미궁은 매일 새롭게 바뀝니다.'),
        h('button.btn.lg.wide.shine', { style: { marginTop: '14px' }, onClick: () => { S.laby.run = newRun(); save(); refresh(); } }, '미궁 입장')));
      body.appendChild(h('div.center.small.muted', { style: { marginTop: '10px' } }, `누적 정복 ${S.stats.labyClears}회`));
      return;
    }
    // 유물/팀 상태
    const relicBox = h('div.relic-list');
    for (const rid of run.relics) { const rl = RELICS.find(r => r.id === rid); relicBox.appendChild(h('span.relic-chip', { title: rl.desc }, `${rl.name} · ${rl.desc}`)); }
    if (!run.relics.length) relicBox.appendChild(h('span.tiny.muted', '보유 유물 없음'));
    const team = getFormation('laby').filter(Boolean);
    const thp = h('div.team-hp');
    for (const id of team) thp.appendChild(h('div.thp', heroCard(id, { dim: labyHp(id) <= 0 }), h('div.prog', h('i', { style: { width: labyHp(id) * 100 + '%', background: labyHp(id) > 0.3 ? '#4be37a' : '#ff5a6a' } }))));
    body.appendChild(h('div.panel', { style: { padding: '10px' } },
      h('div.row', { style: { justifyContent: 'space-between', marginBottom: '6px' } }, h('span.small.gold', '원정대'), h('span.row.tiny', img('icons/labycoin', '', { style: 'width:18px' }), fmt(S.res.labycoin))),
      thp, h('div.small.gold', { style: { margin: '8px 0 4px' } }, '유물'), relicBox));
    if (run.pendingRelic) { relicChoice(); }
    if (run.cleared) {
      body.appendChild(h('div.panel.center', { style: { padding: '16px', marginTop: '10px' } }, h('div', { style: { font: '900 22px var(--serif)', color: 'var(--gold)' } }, '미궁 정복 완료!'),
        h('div.small.muted', { style: { marginTop: '6px' } }, '내일 새로운 미궁이 열립니다.')));
    }
    // 지도
    const map = h('div.laby-map');
    run.rows.forEach((row, ri) => {
      const rowEl = h('div.laby-row');
      row.forEach((nd, ci) => {
        const avail = !run.cleared && ri === run.row + 1;
        const cur = ri === run.row && ci === run.col;
        const info = NODE_INFO[nd.t];
        rowEl.appendChild(h('div.lnode' + (nd.t === 'boss' ? '.boss' : '') + (avail ? '.avail' : '') + (cur ? '.cur' : '') + (nd.done && !cur ? '.done' : '') + (!avail && !nd.done ? '.locked' : ''),
          { onClick: () => avail && enterNode(ri, ci) }, img(info.icon), h('span.ln-t', info.name)));
      });
      map.appendChild(rowEl);
    });
    body.appendChild(map);
    requestAnimationFrame(() => { const t = map.querySelector('.lnode.avail') || map.querySelector('.lnode.cur'); if (t) t.scrollIntoView({ block: 'center' }); });
    body.appendChild(h('div.center', { style: { marginTop: '4px' } }, h('button.btn.dark.sm', { onClick: async () => {
      if (await confirmBox('미궁 포기', '현재 진행 상황을 포기하고 미궁을 새로 시작합니다.\n(오늘의 미궁이 다시 생성됩니다)')) { S.laby.run = null; save(); refresh(); }
    } }, '미궁 다시 시작')));
  },
});
function enterNode(ri, ci) {
  const run = S.laby.run; const nd = run.rows[ri][ci];
  const step = () => { run.row = ri; run.col = ci; nd.done = true; save(); };
  if (nd.t === 'relic') { step(); run.pendingRelic = pickRelics(1 + Math.floor(ri / 4)); save(); refresh(); return; }
  if (nd.t === 'spring') {
    step();
    for (const id of Object.keys(run.hp)) run.hp[id] = run.hp[id] <= 0 ? 0.3 : Math.min(1, run.hp[id] + 0.4);
    save(); sfx('heal'); toast('샘의 축복! 체력 40% 회복, 쓰러진 영웅 부활'); refresh(); return;
  }
  if (nd.t === 'chest') { step(); const got = grant({ labycoin: 120 + ri * 15, gold: 30000 + ri * 8000, gems: 30 }); save(); rewardPopup(got, '미궁 보물'); refresh(); return; }
  const kind = nd.t;
  const enemies = labyEnemies(run.power, ri, kind, run.seed + ci);
  openPrepare({ key: 'laby', title: `미궁 ${ri + 1}층 · ${NODE_INFO[kind].name}`, enemies, bg: 'bg/labyrinth', hpOf: labyHp, onFight: async (ids) => {
    const teamA = playerTeam(ids, (id) => ({ hpFrac: labyHp(id), extra: relicExtra() }));
    const r = await openBattle({ title: `별무리 미궁 · ${NODE_INFO[kind].name}`, bg: 'bg/labyrinth', mode: 'laby', teamA, teamB: labyEnemies(run.power, ri, kind, run.seed + ci),
      onEnd: (res) => {
        track('battle');
        for (const u of res.units) if (u.side === 0 && u.key) run.hp[u.key] = u.alive ? Math.max(0.01, u.hpFrac) : 0;
        if (res.winner !== 0) { save(); return { sub: '원정대가 후퇴했습니다. 다른 영웅으로 다시 도전할 수 있습니다.', buttons: [{ text: '확인', action: 'close' }] }; }
        step();
        let got;
        if (kind === 'boss') {
          run.cleared = true; S.stats.labyClears++; track('laby');
          got = grant({ labycoin: 900, gems: 150, crystal: 30, gold: 200000 });
        } else {
          got = grant({ labycoin: kind === 'elite' ? 160 : 70, gold: 20000 + ri * 5000 });
          if (kind === 'elite') run.pendingRelic = pickRelics(2);
        }
        save();
        return { got, sub: kind === 'boss' ? '미궁의 수문장을 쓰러뜨렸습니다!' : '전투 승리!', buttons: [{ text: '확인', action: 'close' }] };
      } });
    afterBattle(r);
  } });
}
function pickRelics(tierMax) {
  const own = new Set(S.laby.run.relics);
  const pool = RELICS.filter(r => r.tier <= Math.min(3, tierMax + 1) && !own.has(r.id));
  return shuffle(pool).slice(0, 3).map(r => r.id);
}
function relicChoice() {
  const run = S.laby.run;
  const list = h('div');
  for (const rid of run.pendingRelic) {
    const rl = RELICS.find(r => r.id === rid);
    list.appendChild(h('div.li', img('icons/relic', 'li-ic'), h('div.li-main', h('div.li-title', { style: { color: ['#9fd6ff', '#d8b0ff', '#ffe27a'][rl.tier - 1] } }, rl.name), h('div.li-sub', rl.desc)),
      h('button.btn.sm', { onClick: () => { run.relics.push(rid); run.pendingRelic = null; save(); m.close(); sfx('reward'); refresh(); } }, '선택')));
  }
  const m = modal({ title: '유물 선택', body: list, closable: false });
}

// ═════════════ 현상금 게시판 ═════════════
function genBounties() {
  const out = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const g = weighted(BOUNTY_GRADES.map(x => ({ ...x })));
    const els = shuffle(MAIN_ELEMENTS).slice(0, g.stars >= 3 ? 2 : 1);
    const scale = 1 + S.campaign.cleared / 60;
    const reward = {};
    for (const [k, v] of Object.entries(g.reward)) reward[k] = ['gold', 'exp', 'essence'].includes(k) ? Math.round(v * scale) : v;
    out.push({ id: uid(), name: BOUNTY_NAMES[Math.floor(Math.random() * BOUNTY_NAMES.length)], stars: g.stars, color: g.color, gname: g.name, dur: g.dur, count: g.count, els, minRar: g.stars >= 4 ? 'SR' : null, reward, state: 'idle', end: 0, heroes: [] });
  }
  return out.sort((a, b) => b.stars - a.stars);
}
function busyHeroes() { const s = new Set(); for (const q of S.bounty.quests) if (q.state === 'running') q.heroes.forEach(x => s.add(x)); return s; }
function autoPick(q) {
  const busy = busyHeroes();
  const free = Object.keys(S.heroes).filter(id => !busy.has(id)).sort((a, b) => heroPower(a) - heroPower(b));
  const pick = [];
  for (const el of q.els) { const id = free.find(x => !pick.includes(x) && HERO_MAP[x].element === el); if (!id) return null; pick.push(id); }
  if (q.minRar && !pick.some(x => HERO_MAP[x].rarity !== 'R')) { const id = free.find(x => !pick.includes(x) && HERO_MAP[x].rarity !== 'R'); if (!id) return null; pick.push(id); }
  for (const id of free) { if (pick.length >= q.count) break; if (!pick.includes(id)) pick.push(id); }
  return pick.length >= q.count ? pick.slice(0, Math.max(q.count, pick.length)) : null;
}
register('bounty', {
  bgm: 'town', backdrop: 'bg/desert',
  render(root) {
    const body = bgPage(root, 'bg/desert', '현상금 게시판');
    if (S.bounty.day !== dayKey() || !S.bounty.quests.length) { S.bounty.day = dayKey(); S.bounty.quests = genBounties(); S.bounty.refreshes = 0; save(); }
    const qs = S.bounty.quests;
    const now = Date.now();
    body.appendChild(h('div.row', { style: { marginBottom: '8px' } },
      h('button.btn.green.sm.grow', { onClick: () => {
        let n = 0; for (const q of qs) if (q.state === 'idle') { const p = autoPick(q); if (p) { q.heroes = p; q.state = 'running'; q.end = Date.now() + q.dur * 1000; n++; } }
        if (n) { track('bounty', n); save(); toast(`${n}개 의뢰 파견!`); refresh(); } else toast('파견 가능한 의뢰가 없습니다.');
      } }, '모두 파견'),
      h('button.btn.sm.grow', { onClick: () => {
        const got = []; for (const q of qs) if (q.state === 'running' && Date.now() >= q.end) { q.state = 'done'; got.push(...grant(q.reward)); }
        if (got.length) { save(); rewardPopup(got, '의뢰 보상'); refresh(); } else toast('완료된 의뢰가 없습니다.');
      } }, '모두 수령'),
      h('button.btn.dark.sm', { onClick: () => {
        const cost = S.bounty.refreshes === 0 ? 0 : 50;
        if (cost && !spend({ gems: cost })) return toast('보석이 부족합니다.');
        S.bounty.refreshes++;
        S.bounty.quests = qs.filter(q => q.state !== 'idle').concat(genBounties().slice(0, qs.filter(q => q.state === 'idle').length || 0));
        save(); refresh();
      } }, S.bounty.refreshes === 0 ? '↻ 무료' : '↻ 💎50')));
    if (!qs.length) body.appendChild(h('div.empty', '오늘의 의뢰를 모두 완료했습니다.'));
    for (const q of qs) {
      const left = Math.max(0, q.end - now);
      let action;
      if (q.state === 'idle') action = h('button.btn.sm', { onClick: () => dispatchModal(q) }, '파견');
      else if (q.state === 'running' && left > 0) {
        const gem = Math.max(5, Math.ceil(left / 600000) * 5);
        action = h('div.col', { style: { gap: '4px', alignItems: 'flex-end' } }, h('span.tiny', '⏳ ' + fmtTime(left / 1000)),
          h('button.btn.dark.sm', { onClick: () => { if (!spend({ gems: gem })) return toast('보석이 부족합니다.'); q.end = Date.now(); save(); refresh(); } }, `즉시 💎${gem}`));
      } else if (q.state === 'running') action = h('button.btn.green.sm.shine', { onClick: () => { q.state = 'done'; const got = grant(q.reward); save(); rewardPopup(got, '의뢰 완료'); refresh(); } }, '수령');
      else action = h('span.tiny.muted', '완료');
      body.appendChild(h('div.bounty-card', { style: { '--bc': q.color } },
        h('div.bt-head', h('span', { style: { color: q.color, fontSize: '11px', fontWeight: 900 } }, '★'.repeat(q.stars)), h('span.bt-name', q.name), action),
        h('div.bt-req', `${q.count}명 · ${fmtTime(q.dur)}`, ...q.els.map(e => elIcon(e, 18)), q.minRar ? h('span', { style: { color: RARITY.SR.color } }, ' 영웅 등급↑ 1명') : null,
          h('span.grow'), ...Object.entries(q.reward).map(([k, v]) => h('span.row', { style: { gap: '2px' } }, img(RESOURCES[k].icon), fmt(v)))),
        q.state !== 'idle' ? h('div.row', { style: { gap: '3px', marginTop: '6px' } }, ...q.heroes.map(id => h('div', { style: { width: '30px' } }, heroCard(id, { noLevel: true })))) : null));
    }
    // 진행 타이머 갱신
    const iv = setInterval(() => { if (qs.some(q => q.state === 'running' && q.end - Date.now() < 1500 && q.end - Date.now() > -1500)) refresh(); }, 1000);
    return () => clearInterval(iv);
  },
});
function dispatchModal(q) {
  const auto = autoPick(q);
  if (!auto) { toast('조건에 맞는 영웅이 부족합니다. (파견 중이 아닌 영웅 필요)'); sfx('error'); return; }
  modal({ title: '의뢰 파견', body: h('div',
    h('div.small', { style: { marginBottom: '8px' } }, q.name, h('br'), h('span.muted.tiny', `소요 시간 ${fmtTime(q.dur)}`)),
    h('div.row', { style: { gap: '6px', justifyContent: 'center' } }, ...auto.map(id => h('div', { style: { width: '56px' } }, heroCard(id)))),
    h('div.tiny.muted.center', { style: { marginTop: '8px' } }, '파견 중인 영웅도 전투에는 참여할 수 있습니다.')),
    buttons: [{ text: '파견하기', onClick: () => { q.heroes = auto; q.state = 'running'; q.end = Date.now() + q.dur * 1000; track('bounty'); save(); toast('파견했습니다!'); refresh(); } }] });
}

// ═════════════ 공허의 문 (토벌) ═════════════
register('raid', {
  bgm: 'boss', backdrop: 'bg/raid',
  render(root) {
    const body = bgPage(root, 'bg/raid', '공허의 문 — 토벌');
    if (S.raid.day !== dayKey()) { S.raid.day = dayKey(); S.raid.tries = 3; S.raid.claimed = []; S.raid.total = 0; }
    const boss = BOSSES.sovereign;
    const frac = Math.min(1, S.raid.total || 0);
    body.appendChild(h('div.center', { style: { position: 'relative', height: '220px' } },
      img(boss.img, '', { style: 'height:220px;filter:drop-shadow(0 0 24px #a663ff)' })));
    body.appendChild(h('div.center', h('div', { style: { font: '900 20px var(--serif)', color: '#d7b3ff' } }, boss.name),
      h('div.tiny.muted', '쓰러지지 않는 공허의 군주. 3번의 도전으로 최대한 많은 피해를 입히세요.')));
    body.appendChild(h('div.subpanel', { style: { padding: '10px', margin: '10px 0' } },
      h('div.row.small', { style: { justifyContent: 'space-between' } }, h('span', '오늘 누적 피해'), h('b', (frac * 100).toFixed(1) + '%')),
      h('div.prog', { style: { height: '10px' } }, h('i', { style: { width: frac * 100 + '%', background: 'linear-gradient(90deg,#7b3fe0,#ff6ad5)' } })),
      h('div.row.tiny.muted', { style: { justifyContent: 'space-between', marginTop: '4px' } }, h('span', `최고 기록 ${((S.raid.best || 0) * 100).toFixed(1)}%`), h('span', `토벌 주화 ${fmt(S.res.raidcoin)}`))));
    const tiers = h('div');
    RAID_TIERS.forEach((t, i) => {
      const ok = frac >= t.dmg, got = S.raid.claimed.includes(i);
      tiers.appendChild(h('div.li' + (got ? '.done' : ''), h('div', { style: { width: '54px', fontWeight: 900, color: ok ? '#ffe27a' : 'var(--muted)' } }, (t.dmg * 100) + '%'),
        h('div.li-main', h('div.row', { style: { gap: '6px' } }, ...Object.entries(t.reward).map(([k, v]) => h('span.row.small', { style: { gap: '2px' } }, img(RESOURCES[k].icon, '', { style: 'width:22px' }), fmt(v))))),
        got ? h('span.tiny.muted', '수령 완료') : h('button.btn.sm' + (ok ? '.shine' : ''), { disabled: !ok, onClick: () => { S.raid.claimed.push(i); const g = grant(t.reward); save(); rewardPopup(g); refresh(); } }, '수령')));
    });
    body.appendChild(h('div.small.gold', { style: { margin: '4px 2px 6px' } }, '누적 피해 보상'));
    body.appendChild(tiers);
    body.appendChild(h('div.row', { style: { marginTop: '10px' } },
      h('button.btn.lg.grow.shine', { disabled: S.raid.tries <= 0, onClick: () => fightRaid() }, `⚔ 토벌 시작 (${S.raid.tries}/3)`),
      h('button.btn.dark', { onClick: () => { if (!spend({ gems: 100 })) return toast('보석이 부족합니다.'); S.raid.tries++; save(); refresh(); } }, '+1 💎100')));
  },
});
function fightRaid() {
  const enemies = raidBoss();
  openPrepare({ key: 'raid', title: '공허의 군주 토벌', enemies, bg: 'bg/raid', onFight: async (ids) => {
    const teamB = raidBoss();
    const maxHp = Math.round(teamB[0].stats.hp);
    const r = await openBattle({ title: '공허의 문 — 토벌전', bg: 'bg/raid', mode: 'raid', timeLimit: 45, bgm: 'boss', teamA: playerTeam(ids), teamB,
      onEnd: (res) => {
        const bossU = res.units.find(u => u.side === 1);
        const dmg = bossU ? bossU.dmgTaken : 0;
        const f = dmg / maxHp;
        S.raid.tries--; S.raid.total = (S.raid.total || 0) + f; S.raid.best = Math.max(S.raid.best || 0, f);
        S.stats.raidDmg += dmg; track('raid');
        const got = grant({ raidcoin: 30 + Math.floor(f * 800), gold: 10000 + Math.floor(dmg / 10) });
        save();
        return { title: '토벌 종료', sub: `총 피해 ${fmt(dmg)} (보스 체력의 ${(f * 100).toFixed(2)}%)`, got, buttons: [{ text: '확인', action: 'close' }], tips: false };
      } });
    afterBattle(r);
  } });
}
