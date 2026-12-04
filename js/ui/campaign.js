// 모험(캠페인) 화면: 방치 전투 연출, 보물 상자, 빠른 보상, 스테이지 전투
import { h, img, A, clear, toast, modal, rewardList, rewardPopup, costRow, confirmBox } from './dom.js';
import { register, go, refresh } from './router.js';
import { S, save, grant, spend, track, changed, res } from '../core/state.js';
import { HERO_MAP } from '../data/heroes.js';
import { UNLOCKS, IDLE_MAX_HOURS, RESOURCES, STAGES_PER_CHAPTER } from '../data/config.js';
import { stageInfo, campaignEnemies, idleRates, idleSeconds, idleRewards, stageFirstReward, playerTeam } from '../core/content.js';
import { fmt, fmtClock, dayKey } from '../core/util.js';
import { openPrepare, getFormation, openFormationEditor } from './formation.js';
import { openBattle } from './battleView.js';
import { sfx } from './audio.js';
import { badges } from './chrome.js';
import { openLogin, openFriends, openSettings } from './misc.js';

const FAST_COST = [0, 50, 80, 100, 150, 200];

register('campaign', {
  tab: true, nav: 'campaign', bgm: 'town',
  backdrop: () => stageInfo(S.campaign.cleared + 1).biome.bg,
  render(root) {
    const n = S.campaign.cleared + 1;
    const info = stageInfo(n);
    const bd = badges();
    root.appendChild(h('div.camp-bg', { style: { backgroundImage: `url(${A(info.biome.bg)})` } }));
    root.appendChild(h('div.camp-shade'));
    const fieldEl = h('div.idle-field');
    root.appendChild(fieldEl);
    const stopIdle = idleAnimation(fieldEl, n);

    root.appendChild(h('div.camp-top', h('div.chapter-plate', { onClick: () => stageMap() },
      h('div.ch', info.chapterName), h('div.st', `스테이지 ${info.label}${info.isBoss ? ' · 보스' : ''} ▾`))));

    const sideBtn = (icon, label, fn, dot, id) => h('button.icon-btn', { id, onClick: fn }, img(icon), label, dot ? h('i.dot') : null);
    root.appendChild(h('div.camp-side.left',
      sideBtn('icons/nav_quests', '퀘스트', () => go('quests'), bd.quests),
      sideBtn('icons/nav_mail', '우편함', () => go('mail'), bd.mail, 'btn-mail'),
      sideBtn('icons/nav_friends', '친구', () => openFriends(), bd.friends),
      sideBtn('icons/nav_event', '출석', () => openLogin(), bd.login)));
    root.appendChild(h('div.camp-side.right',
      sideBtn('icons/nav_formation', '편성', () => openFormationEditor('campaign')),
      sideBtn('icons/nav_fast', '빠른 보상', () => fastReward(), S.campaign.fastCount === 0, 'btn-fast'),
      sideBtn('icons/nav_codex', '도감', () => go('codex'), bd.codex),
      sideBtn('icons/nav_settings', '설정', () => openSettings())));

    // 하단: 방치 속도, 상자, 전투 버튼
    const rates = idleRates(S.campaign.cleared);
    const timer = h('span.timer');
    const fill = h('i');
    const chest = h('div.chest#chest', { onClick: () => claimIdle() }, h('div.glow'), img('ui/chest'), h('div.fill', fill), timer);
    const upd = () => {
      const sec = idleSeconds();
      timer.textContent = sec >= IDLE_MAX_HOURS * 3600 ? '가득 참!' : fmtClock(sec);
      fill.style.width = (sec / (IDLE_MAX_HOURS * 3600) * 100) + '%';
      chest.querySelector('.glow').style.opacity = sec > 600 ? 1 : 0.3;
    };
    upd();
    const iv = setInterval(upd, 1000);
    root.appendChild(h('div.camp-bottom',
      h('div.idle-rates',
        h('span', img('icons/gold'), fmt(rates.gold * 60) + '/시'),
        h('span', img('icons/exp'), fmt(rates.exp * 60) + '/시'),
        h('span', img('icons/essence'), fmt(rates.essence * 60) + '/시')),
      h('div.chest-box', chest),
      h('div.battle-btn-wrap',
        h('button.btn.lg.shine#btn-battle', { style: { minWidth: '220px' }, onClick: () => startStage(n) },
          info.isBoss ? `👑 보스 전투  ${info.label}` : `⚔ 전투  ${info.label}`))));
    return () => { clearInterval(iv); stopIdle(); };
  },
});

// ───── 방치 전투 연출 (장식용) ─────
function idleAnimation(field, n) {
  const ids = getFormation('campaign').filter(Boolean);
  const heroes = ids.length ? ids : Object.keys(S.heroes).slice(0, 5);
  const enemyDefs = campaignEnemies(n).map(u => u.def).filter(d => !d.isBoss).slice(0, 3);
  // 좌우 메뉴 버튼과 겹치지 않도록 화면 가운데(약 22%~80%)에만 배치
  const layoutH = [[44, 46], [42, 92], [29, 28], [27, 66], [31, 100]];
  const layoutE = [[60, 52], [73, 88], [74, 30]];
  const hs = heroes.map((id, i) => {
    const [x, y] = layoutH[i % 5];
    const el = h('div.idle-unit', { style: { left: x + '%', top: y + '%', zIndex: y } }, img(HERO_MAP[id].img), h('div.shadow'));
    el.firstChild.style.animationDelay = (i * 0.37) + 's';
    field.appendChild(el); return { el, x, y };
  });
  let es = [];
  const spawn = (slot) => {
    const d = enemyDefs[Math.floor(Math.random() * enemyDefs.length)] || HERO_MAP.barun;
    const [x, y] = layoutE[slot];
    const el = h('div.idle-unit.enemy', { style: { left: (x + 30) + '%', top: y + '%', zIndex: y, opacity: 0, transition: 'left .8s ease-out, opacity .5s' } }, img(d.img), h('div.shadow'));
    field.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.left = x + '%'; el.style.opacity = 1; }));
    es[slot] = { el, x, y, hp: 4 + Math.floor(Math.random() * 4), slot };
  };
  enemyDefs.forEach((_, i) => spawn(i));
  const iv = setInterval(() => {
    if (!hs.length) return;
    const a = hs[Math.floor(Math.random() * hs.length)];
    const alive = es.filter(e => e && e.hp > 0);
    if (!alive.length) return;
    const t = alive[Math.floor(Math.random() * alive.length)];
    a.el.classList.add('lunge'); setTimeout(() => a.el.classList.remove('lunge'), 180);
    setTimeout(() => {
      t.el.classList.add('hit'); setTimeout(() => t.el.classList.remove('hit'), 120);
      const crit = Math.random() < 0.15;
      const f = h('div.float-num' + (crit ? '.crit' : ''), { style: { left: t.x + '%', top: (t.y - 34) + '%' } }, fmt(Math.floor((50 + n * 9) * (0.8 + Math.random() * 0.5) * (crit ? 1.8 : 1))));
      field.appendChild(f); setTimeout(() => f.remove(), 900);
      t.hp--;
      if (t.hp <= 0) {
        t.el.classList.add('die');
        // 코인이 상자로 날아감
        const chest = document.getElementById('chest');
        if (chest) {
          const fr = field.getBoundingClientRect(), cr = chest.getBoundingClientRect();
          const c = img('icons/gold', 'coin-fly', { style: `left:${t.x}%;top:${t.y - 20}%` });
          field.appendChild(c);
          requestAnimationFrame(() => requestAnimationFrame(() => { c.style.left = (cr.left + cr.width / 2 - fr.left) + 'px'; c.style.top = (cr.top + cr.height / 3 - fr.top) + 'px'; c.style.opacity = 0.2; c.style.transform = 'scale(.6)'; }));
          setTimeout(() => { c.remove(); sfx('coin'); }, 820);
        }
        setTimeout(() => { t.el.remove(); spawn(t.slot); }, 700);
      }
    }, 150);
  }, 520);
  return () => clearInterval(iv);
}

// ───── 방치 보상 수령 ─────
export function claimIdle() {
  const sec = idleSeconds();
  if (sec < 60) { toast('아직 보상이 충분히 쌓이지 않았습니다. (1분 이상)'); return; }
  const rw = idleRewards(sec, S.campaign.cleared, String(S.campaign.idleStart));
  const preview = [];
  for (const [k, v] of Object.entries(rw)) {
    if (k === 'gear') v.forEach(g => preview.push({ gear: { ...g, star: 0 } }));
    else if (Math.floor(v) > 0) preview.push({ res: k, n: Math.floor(v) });
  }
  modal({
    title: '방치 보상', body: h('div',
      h('div.center.small', { style: { marginBottom: '10px' } }, `누적 시간 ${fmtClock(sec)} / ${IDLE_MAX_HOURS}:00:00`),
      rewardList(preview)),
    buttons: [{ text: '수령하기', cls: 'shine', onClick: () => {
      const got = grant(rw);
      S.campaign.idleStart = Date.now();
      S.stats.idleClaims++; track('idle'); save(); changed('idle');
      sfx('reward');
      toast('방치 보상을 수령했습니다!');
      refresh();
    } }],
  });
}

// ───── 빠른 보상 ─────
export function fastReward() {
  if (S.campaign.fastDay !== dayKey()) { S.campaign.fastDay = dayKey(); S.campaign.fastCount = 0; }
  const c = S.campaign.fastCount;
  const cost = FAST_COST[c];
  const rw = idleRewards(7200, S.campaign.cleared, 'fast' + Date.now());
  const preview = [];
  for (const [k, v] of Object.entries(rw)) {
    if (k === 'gear') v.forEach(g => preview.push({ gear: { ...g, star: 0 } }));
    else if (Math.floor(v) > 0) preview.push({ res: k, n: Math.floor(v) });
  }
  const left = FAST_COST.length - c;
  modal({
    title: '빠른 보상', body: h('div',
      h('div.center.small', { style: { marginBottom: '8px', lineHeight: 1.6 } }, '2시간 분량의 방치 보상을 즉시 획득합니다.', h('br'), h('span.muted', `오늘 남은 횟수 ${left}/${FAST_COST.length}`)),
      rewardList(preview)),
    buttons: [{ text: left <= 0 ? '오늘 모두 사용' : cost === undefined ? '불가' : cost === 0 ? '무료 수령' : `💎 ${cost} 수령`, disabled: left <= 0, cls: 'shine', onClick: () => {
      if (cost > 0 && !spend({ gems: cost })) { toast('보석이 부족합니다.'); sfx('error'); return false; }
      S.campaign.fastCount++;
      const got = grant(rw); track('fast'); save();
      rewardPopup(got, '빠른 보상 획득'); refresh();
    } }],
  });
}

// ───── 스테이지 지도 ─────
function stageMap() {
  const n = S.campaign.cleared + 1;
  const info = stageInfo(n);
  const start = (info.chapter - 1) * STAGES_PER_CHAPTER + 1;
  const list = h('div');
  for (let s = start; s < start + STAGES_PER_CHAPTER; s++) {
    const si = stageInfo(s);
    const done = s <= S.campaign.cleared, cur = s === n;
    const fr = stageFirstReward(s);
    list.appendChild(h('div.li' + (done ? '.done' : ''), { style: cur ? { borderColor: 'var(--gold)', background: 'rgba(255,200,90,.12)' } : {} },
      h('div', { style: { width: '44px', textAlign: 'center', font: '900 15px var(--serif)', color: si.isBoss ? '#ff8a9a' : 'var(--gold)' } }, si.label),
      h('div.li-main', h('div.li-title', si.isBoss ? `👑 보스: ${info.biome.name}의 지배자` : `스테이지 ${si.label}`),
        h('div.li-sub', done ? '클리어 ✔' : cur ? '도전 가능' : '잠김')),
      h('div.row', { style: { gap: '2px' } }, img('icons/gold', '', { style: 'width:20px' }), h('span.tiny', fmt(fr.gold)), fr.gems ? [img('icons/gem', '', { style: 'width:20px' }), h('span.tiny', fr.gems)] : null)));
  }
  const nextCh = stageInfo(start + STAGES_PER_CHAPTER);
  const unlocksNext = Object.entries(UNLOCKS).filter(([, u]) => u.stage > S.campaign.cleared).sort((a, b) => a[1].stage - b[1].stage).slice(0, 3);
  modal({ title: info.chapterName, full: true, body: h('div', list,
    h('div.small.muted.center', { style: { marginTop: '8px' } }, `다음 장: ${nextCh.chapterName}`),
    unlocksNext.length ? h('div.subpanel', { style: { padding: '10px', marginTop: '10px' } }, h('div.small.gold', '해금 예정 콘텐츠'),
      ...unlocksNext.map(([, u]) => h('div.small', { style: { marginTop: '4px' } }, `• ${u.name} — 스테이지 ${stageInfo(u.stage).label} 클리어`))) : null) });
}

// ───── 스테이지 전투 ─────
export function startStage(n) {
  const info = stageInfo(n);
  const enemies = campaignEnemies(n);
  openPrepare({
    key: 'campaign', title: `스테이지 ${info.label}`, enemies, bg: info.biome.bg,
    onFight: (ids) => fightStage(n, ids),
  });
}
async function fightStage(n, ids) {
  const info = stageInfo(n);
  const before = S.campaign.cleared;
  const r = await openBattle({
    title: `${info.chapterName} · ${info.label}`, bg: info.biome.bg, mode: 'campaign',
    teamA: playerTeam(ids), teamB: campaignEnemies(n),
    onEnd: (res) => {
      track('battle');
      if (res.winner !== 0) return { buttons: [{ text: '재도전', action: 'retry' }, { text: '나가기', action: 'close', cls: 'dark' }] };
      let got = [];
      if (n > S.campaign.cleared) {
        S.campaign.cleared = n;
        got = grant(stageFirstReward(n));
      }
      S.stats.battlesWon++;
      save(); changed('campaign');
      return { got, sub: `스테이지 ${info.label} 클리어!`, buttons: [{ text: '다음 스테이지 ▶', action: 'next' }, { text: '나가기', action: 'close', cls: 'dark' }] };
    },
  });
  // 새 콘텐츠 해금 알림
  if (r.win) {
    const newly = Object.entries(UNLOCKS).filter(([, u]) => u.stage > before && u.stage <= S.campaign.cleared);
    for (const [, u] of newly) await unlockNotice(u);
  }
  if (r.action === 'next') startStage(S.campaign.cleared + 1);
  else if (r.action === 'retry') startStage(n);
  else if (r.action === 'formation') openFormationEditor('campaign');
  else if (r.action && r.action.startsWith('goto:')) go(r.action.slice(5));
  else refresh();
}
function unlockNotice(u) {
  return new Promise((res) => {
    sfx('reward');
    modal({ title: '새로운 콘텐츠 해금!', body: h('div.center', h('div', { style: { fontSize: '40px', margin: '6px 0' } }, '🔓'),
      h('div', { style: { font: '900 20px var(--serif)', color: 'var(--gold)' } }, u.name),
      h('div.small.muted', { style: { marginTop: '6px' } }, '성역에서 이용할 수 있습니다.')),
      buttons: [{ text: '확인' }], onClose: () => res() });
  });
}
