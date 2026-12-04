// 오프닝 연출: 스튜디오 스플래시 → 안내 → 로딩(리소스 프리로드) → 타이틀 → 서버 선택 → 닉네임 → 프롤로그
import { $, h, img, A, clear, modal, toast, confirmBox, setBackdrop } from './dom.js';
import { initAudio, playBgm, sfx, setVolume } from './audio.js';
import { VERSION, SERVERS, SERVER_STATUS, NICK_A, NICK_B, BIOMES } from '../data/config.js';
import { HEROES, BOSS_LIST } from '../data/heroes.js';
import { TIPS, NOTICES, PROLOGUE, LOADING_STEPS, CREDITS } from '../data/text.js';
import { getMeta, setMeta, hasSave, load, newGame, importSave } from '../core/state.js';
import { pick, store } from '../core/util.js';

const TITLE_ART_KEY = 'asteria_title_art';
const NOTICE_HIDE_KEY = 'asteria_notice_hide';
const SOUND_KEY = 'asteria_sound';
export const TITLE_ARTS = [
  { key: 'keyart', name: '별의 영웅들' },
  { key: 'keyart2', name: '빛과 어둠' },
  { key: 'loading2', name: '결전' },
  { key: 'loading1', name: '야영지의 밤' },
];
export function titleArt() { return store.getItem(TITLE_ART_KEY) || 'keyart'; }
export function setTitleArt(k) { store.setItem(TITLE_ART_KEY, k); }
export function loadSoundPrefs() {
  try { const s = JSON.parse(store.getItem(SOUND_KEY)) || {}; if (s.bgm != null) setVolume('bgm', s.bgm); if (s.sfx != null) setVolume('sfx', s.sfx); return { bgm: s.bgm ?? 0.45, sfx: s.sfx ?? 0.7 }; }
  catch { return { bgm: 0.45, sfx: 0.7 }; }
}
export function saveSoundPrefs(p) { store.setItem(SOUND_KEY, JSON.stringify(p)); setVolume('bgm', p.bgm); setVolume('sfx', p.sfx); }

const ICONS = ['gold', 'gem', 'exp', 'essence', 'scroll', 'escroll', 'heart', 'nebula', 'crystal', 'tstone', 'soulstone', 'arenacoin', 'labycoin', 'raidcoin', 'enhance', 'pexp', 'relic', 'spring',
  'el_blaze', 'el_gale', 'el_terra', 'el_tide', 'el_radiant', 'el_void', 'cl_warrior', 'cl_guardian', 'cl_assassin', 'cl_ranger', 'cl_mage', 'cl_support',
  'gear_weapon', 'gear_helmet', 'gear_armor', 'gear_boots', 'nav_campaign', 'nav_heroes', 'nav_town', 'nav_summon', 'nav_bag', 'nav_quests', 'nav_mail', 'nav_settings',
  'nav_friends', 'nav_event', 'nav_codex', 'nav_fast', 'nav_formation', 'nav_achieve'];
const BUILDINGS = ['altar', 'tower', 'arena', 'labyrinth', 'bounty', 'forge', 'market', 'raid', 'resonance', 'hall', 'shrine'];
const STARTERS = ['barun', 'rina', 'rocky', 'moa', 'marin', 'astra'];
const FX = ['arrow', 'buff', 'burst', 'circle', 'debuff', 'earth', 'fire', 'heal', 'hit', 'holy', 'lightning', 'orb', 'shield', 'slash', 'stun', 'void', 'water', 'wind'];

function coreAssets() {
  return [
    'ui/logo', 'ui/keyart', 'ui/keyart2', 'ui/loading1', 'ui/hub_panorama', 'ui/chest',
    ...ICONS.map(i => 'icons/' + i), ...BUILDINGS.map(b => 'buildings/' + b),
    ...['arena', 'labyrinth', 'raid', 'summon', 'tower'].map(b => 'bg/' + b), ...BIOMES.map(b => b.bg),
    ...BOSS_LIST.map(b => b.img), ...STARTERS.map(s => 'heroes/' + s),
    ...FX.map(f => 'fx/fx_' + f),
  ];
}
function lateAssets() { return HEROES.filter(x => !STARTERS.includes(x.id)).map(x => x.img); }

function preload(list, onProgress, conc = 8) {
  return new Promise((resolve) => {
    let i = 0, done = 0;
    if (!list.length) return resolve();
    const next = () => {
      if (i >= list.length) return;
      const p = list[i++];
      const im = new Image();
      im.onload = im.onerror = () => { done++; onProgress && onProgress(done, list.length, p); if (done === list.length) resolve(); else next(); };
      im.src = A(p);
    };
    for (let k = 0; k < conc; k++) next();
  });
}
export function preloadLate() {
  const keep = [];
  preload(lateAssets(), null, 3).then(() => {});
  return keep;
}

const wait = (ms) => new Promise(r => setTimeout(r, ms));

function root() { const r = $('#screen'); clear(r); $('#topbar').classList.add('hidden'); $('#navbar').classList.add('hidden'); return r; }

// 아무 곳이나 눌러 건너뛰기를 지원하는 대기
function waitOrTap(el, ms) {
  return new Promise(res => {
    let done = false;
    const fin = () => { if (done) return; done = true; el.removeEventListener('pointerdown', fin); res(); };
    el.addEventListener('pointerdown', fin);
    setTimeout(fin, ms);
  });
}

// ───── 1. 스튜디오 스플래시 ─────
async function splash() {
  const r = root();
  const el = h('div.op.splash', img('ui/studio', 'emb'), h('div.studio-name', 'ASTERIA PROJECT'), h('div.studio-sub', 'PRESENTS'));
  r.appendChild(el);
  setBackdrop('ui/keyart');
  await waitOrTap(el, 2700);
  el.classList.add('fade-out'); await wait(300);
}

// ───── 2. 안내 화면 ─────
async function notice() {
  const r = root();
  const el = h('div.op.notice-screen.fade-in',
    h('div.hp', '🎧'),
    h('h3', '더 나은 플레이를 위한 안내'),
    h('div.bar'),
    h('p', '이 게임은 효과음과 배경음악이 포함되어 있습니다.\n이어폰 또는 스피커 사용을 권장합니다.'),
    h('p', { style: { fontSize: '11.5px' } }, '과도한 게임 이용은 건강을 해칠 수 있습니다.\n적절한 휴식과 함께 즐겨 주세요.'),
    h('p', { style: { fontSize: '10.5px', color: '#6f78a0', marginTop: '16px' } }, '게임 데이터는 이 브라우저에 자동 저장됩니다.'),
  );
  el.querySelectorAll('p').forEach(p => (p.style.whiteSpace = 'pre-line'));
  r.appendChild(el);
  await waitOrTap(el, 2600);
  el.classList.add('fade-out'); await wait(300);
}

// ───── 3. 로딩 ─────
async function loading({ list = coreAssets(), bg = 'ui/loading1', fast = false } = {}) {
  const r = root();
  const bgEl = h('div.ld-bg', { style: { backgroundImage: `url(${A(bg)})` } });
  const tipHero = h('div.tip-hero', img('heroes/' + pick(STARTERS)));
  const tipText = h('div.tip-text', pick(TIPS));
  const status = h('span', LOADING_STEPS[0]);
  const pct = h('span', '0%');
  const bar = h('i', { style: { width: '0%' } });
  const el = h('div.op.loading.fade-in', bgEl, h('div.ld-shade'), img('ui/logo', 'ld-logo'),
    h('div.ld-bottom',
      h('div.ld-tip', tipHero, h('div', h('div.tip-label', 'TIP'), tipText)),
      h('div.ld-status', status, pct),
      h('div.ld-bar', bar),
      h('div.ld-ver', `Ver ${VERSION} · 리소스는 Higgsfield AI로 제작되었습니다`)));
  r.appendChild(el);
  const tipIv = setInterval(() => {
    tipText.style.opacity = 0;
    setTimeout(() => { tipText.textContent = pick(TIPS); tipHero.firstChild.src = A('heroes/' + pick(STARTERS)); tipText.style.opacity = 1; }, 250);
  }, 3200);
  tipText.style.transition = 'opacity .25s';
  let shown = 0;
  const setP = (p) => { shown = Math.max(shown, p); bar.style.width = shown.toFixed(1) + '%'; pct.textContent = Math.floor(shown) + '%'; };
  // 단계 연출
  status.textContent = LOADING_STEPS[0]; await wait(fast ? 150 : 450); setP(4);
  status.textContent = LOADING_STEPS[1]; await wait(fast ? 150 : 400); setP(8);
  const t0 = performance.now();
  await preload(list, (d, n) => { setP(8 + 80 * d / n); status.textContent = `${LOADING_STEPS[2]} (${d}/${n})`; });
  const minT = fast ? 300 : 900;
  if (performance.now() - t0 < minT) await wait(minT - (performance.now() - t0));
  for (let i = 3; i < LOADING_STEPS.length; i++) { status.textContent = LOADING_STEPS[i]; setP(88 + (i - 2) * 4); await wait(fast ? 120 : 260); }
  setP(100); status.textContent = '완료!';
  await wait(350);
  clearInterval(tipIv);
  el.classList.add('fade-out'); await wait(300);
}

// ───── 4. 타이틀 ─────
function starfield(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, raf = 0, alive = true;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const resize = () => { W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  resize();
  const dots = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + 0.4, p: Math.random() * Math.PI * 2, s: 0.5 + Math.random() * 1.5, vy: -0.004 - Math.random() * 0.01 }));
  const shards = [];
  let last = performance.now(), spawn = 0;
  const loop = (t) => {
    if (!alive) return;
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (canvas.clientWidth !== W) resize();
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (const d of dots) {
      d.p += dt * d.s; d.y += d.vy * dt; if (d.y < -0.02) { d.y = 1.02; d.x = Math.random(); }
      const a = 0.35 + 0.65 * Math.abs(Math.sin(d.p));
      ctx.fillStyle = `rgba(255,240,200,${a * 0.8})`;
      ctx.beginPath(); ctx.arc(d.x * W, d.y * H, d.r, 0, 6.283); ctx.fill();
    }
    spawn -= dt;
    if (spawn <= 0) { spawn = 0.35 + Math.random() * 0.9; shards.push({ x: Math.random() * W * 1.2, y: -20, vx: -(120 + Math.random() * 160), vy: 260 + Math.random() * 240, life: 1.6, hue: Math.random() < 0.5 ? '255,220,150' : '170,210,255' }); }
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (s.life <= 0 || s.y > H + 40) { shards.splice(i, 1); continue; }
      const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.18, s.y - s.vy * 0.18);
      g.addColorStop(0, `rgba(${s.hue},0.95)`); g.addColorStop(1, `rgba(${s.hue},0)`);
      ctx.strokeStyle = g; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.18, s.y - s.vy * 0.18); ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,0.95)`; ctx.beginPath(); ctx.arc(s.x, s.y, 2, 0, 6.283); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => { alive = false; cancelAnimationFrame(raf); };
}

export function showNotices(force = false) {
  const today = new Date().toDateString();
  if (!force && store.getItem(NOTICE_HIDE_KEY) === today) return;
  let hideToday = false;
  const list = h('div.notice-tabs');
  NOTICES.forEach((n, i) => {
    const body = h('div.n-body' + (i === 0 ? '' : '.hidden'), n.body);
    const it = h('div.notice-item' + (i === 0 ? '.open' : ''), { onClick: () => { body.classList.toggle('hidden'); it.classList.toggle('open'); } },
      h('div.n-head', h('span.tag', { style: { background: n.color, color: '#fff' } }, n.tag), h('span.n-title', n.title), h('span.tiny.muted', n.date)), body);
    list.appendChild(it);
  });
  const chk = h('label.row.small', { style: { justifyContent: 'center', marginTop: '10px', cursor: 'pointer' } },
    h('input', { type: 'checkbox', onChange: (e) => (hideToday = e.target.checked) }), '오늘 하루 보지 않기');
  modal({ title: '공지사항', body: h('div', list, force ? null : chk), buttons: [{ text: '닫기' }], onClose: () => { if (hideToday) store.setItem(NOTICE_HIDE_KEY, today); } });
}

function serverModal(onPick) {
  const meta = getMeta();
  const list = h('div.server-list');
  const mine = Object.entries(meta.servers);
  if (mine.length) {
    list.appendChild(h('div.small.gold', { style: { margin: '2px 0 4px' } }, '내 캐릭터'));
    for (const [sid, info] of mine) {
      const sv = SERVERS.find(s => s.id === sid);
      list.appendChild(serverRow(sv, info, meta.lastServer === sid, onPick));
    }
    list.appendChild(h('div.sep'));
  }
  list.appendChild(h('div.small.gold', { style: { margin: '2px 0 4px' } }, '전체 서버'));
  for (const sv of SERVERS.slice().reverse()) list.appendChild(serverRow(sv, meta.servers[sv.id], meta.lastServer === sv.id, onPick));
  const m = modal({ title: '서버 선택', body: list, full: true });
  function serverRow(sv, info, cur, cb) {
    const st = SERVER_STATUS[sv.status];
    return h('div.server-item' + (cur ? '.cur' : ''), { onClick: () => { cb(sv.id); m.close(); } },
      h('span.sdot', { style: { width: '9px', height: '9px', borderRadius: '50%', background: st.color, boxShadow: `0 0 6px ${st.color}` } }),
      h('span.sid', sv.id), h('span.snm', sv.name, sv.isNew ? h('span.new', 'NEW') : null),
      info ? h('span.smine', `${info.name} · Lv.${info.level}`) : h('span.tiny', { style: { color: st.color } }, st.name));
  }
}

function titleSettings(onArt) {
  const sp = loadSoundPrefs();
  const picker = h('div.splash-pick');
  const draw = () => {
    clear(picker);
    for (const t of TITLE_ARTS) picker.appendChild(h('div' + (titleArt() === t.key ? '.on' : ''), { style: { backgroundImage: `url(${A('ui/' + t.key)})` }, title: t.name, onClick: () => { setTitleArt(t.key); onArt(t.key); draw(); } }));
  };
  draw();
  const slider = (k) => h('input.slider', { type: 'range', min: 0, max: 1, step: 0.05, value: sp[k], onInput: (e) => { sp[k] = +e.target.value; saveSoundPrefs(sp); if (k === 'sfx') sfx('click'); } });
  modal({ title: '설정', body: h('div',
    h('div.set-row', h('span', '배경음악'), h('div', { style: { width: '55%' } }, slider('bgm'))),
    h('div.set-row', h('span', '효과음'), h('div', { style: { width: '55%' } }, slider('sfx'))),
    h('div.small.gold', { style: { margin: '12px 0 6px' } }, '타이틀 화면 일러스트'),
    picker,
    h('div.sep'),
    h('button.btn.dark.sm.wide', { onClick: importModal }, '세이브 코드 불러오기'),
    h('div.sep'),
    h('div.small.gold', { style: { marginBottom: '6px' } }, '크레딧'),
    ...CREDITS.map(([a, b]) => h('div.row.small', { style: { justifyContent: 'space-between', padding: '3px 0' } }, h('span.muted', a), h('span', b))),
  ), buttons: [{ text: '닫기' }] });
}
function importModal() {
  const ta = h('textarea.input', { placeholder: '내보낸 세이브 코드를 붙여넣으세요' });
  modal({ title: '세이브 불러오기', body: h('div', h('div.small.muted', { style: { marginBottom: '8px' } }, '다른 기기/브라우저에서 내보낸 코드를 붙여넣으면 해당 서버에 진행 상황이 복원됩니다.'), ta),
    buttons: [{ text: '불러오기', onClick: () => {
      try { const s = importSave(ta.value); toast(`${s.server} 서버의 "${s.player.name}" 데이터를 불러왔습니다.`); setTimeout(() => location.reload(), 900); }
      catch (e) { toast('세이브 코드가 올바르지 않습니다.'); return false; }
    } }] });
}

async function title() {
  const r = root();
  let art = titleArt();
  const meta = getMeta();
  let server = meta.lastServer || 'S12';
  const bg = h('div.t-bg', { style: { backgroundImage: `url(${A('ui/' + art)})` } });
  setBackdrop('ui/' + art);
  const canvas = h('canvas.fx');
  const flash = h('div.t-flash');
  const svBtn = h('div.t-server');
  const drawServer = () => {
    const sv = SERVERS.find(s => s.id === server) || SERVERS[SERVERS.length - 1];
    const st = SERVER_STATUS[sv.status];
    const info = getMeta().servers[server];
    clear(svBtn);
    svBtn.append(...[h('span.sdot', { style: { color: st.color } }), h('span', `${sv.id} ${sv.name}`),
      info ? h('span.tiny', { style: { color: '#9fd6ff' } }, `· ${info.name}`) : null, h('span.chg', '변경 ›')].filter(Boolean));
  };
  drawServer();
  svBtn.addEventListener('click', (e) => { e.stopPropagation(); sfx('click'); serverModal((id) => { server = id; const m = getMeta(); m.lastServer = id; setMeta(m); drawServer(); }); });
  const side = h('div.t-side',
    h('button.icon-btn', { onClick: (e) => { e.stopPropagation(); showNotices(true); } }, img('icons/nav_mail'), '공지'),
    h('button.icon-btn', { onClick: (e) => { e.stopPropagation(); titleSettings((k) => { art = k; bg.style.backgroundImage = `url(${A('ui/' + k)})`; setBackdrop('ui/' + k); }); } }, img('icons/nav_settings'), '설정'),
    h('button.icon-btn', { onClick: (e) => { e.stopPropagation(); modal({ title: '고객 지원', body: h('div.small', { style: { lineHeight: 1.8 } }, '• 진행 상황은 브라우저에 서버별로 저장됩니다.\n• 다른 기기로 옮기려면 게임 내 설정 > 데이터 관리에서 세이브 코드를 내보내세요.\n• 화면이 멈추면 새로고침(F5) 하세요. 방치 보상은 계속 쌓입니다.'), buttons: [{ text: '확인' }] }).body.firstChild.style.whiteSpace = 'pre-line'; } }, img('icons/nav_quests'), '지원'),
  );
  const glint = h('div.glint');
  const maskUrl = `url(${A('ui/logo')})`;
  glint.style.webkitMaskImage = maskUrl; glint.style.maskImage = maskUrl;
  const logoWrap = h('div.t-logo-wrap', h('div.t-logo', img('ui/logo'), glint), h('div.t-sub', '잊혀진 별의 영웅들'));
  const el = h('div.op.title',
    bg, canvas, h('div.t-vignette'), logoWrap,
    h('div.t-account', h('span.tag', { style: { background: 'rgba(0,0,0,.5)', border: '1px solid rgba(255,255,255,.15)' } }, '👤 게스트 계정')),
    side,
    h('div.t-start', h('span.touch', 'TOUCH TO START'), h('span.touch-en', '화면을 터치하여 시작하세요')),
    svBtn,
    h('div.t-foot', h('span', `Ver ${VERSION}`), h('span', '© ASTERIA Project · Fan-made original')),
    flash);
  r.appendChild(el);
  const stopFx = starfield(canvas);
  playBgm('title');
  setTimeout(() => showNotices(false), 1900);
  return new Promise((resolve) => {
    el.addEventListener('click', async (e) => {
      if (e.target.closest('.t-server, .t-side, .t-account, .modal-wrap')) return;
      if (document.querySelector('.modal-wrap')) return;
      if (el.dataset.started) return; el.dataset.started = '1';
      initAudio(); sfx('start');
      flash.classList.add('go');
      await wait(650);
      stopFx();
      resolve(server);
    });
  });
}

// ───── 5. 닉네임 생성 ─────
function nicknameModal(server) {
  return new Promise((resolve) => {
    const input = h('input.input', { maxLength: 12, placeholder: '2~12자', value: pick(NICK_A) + pick(NICK_B) });
    const err = h('div.small', { style: { color: '#ff7a8a', minHeight: '18px', marginTop: '6px' } });
    const body = h('div',
      h('div.center', { style: { marginBottom: '12px' } }, img('heroes/astra', '', { style: 'height:160px;filter:drop-shadow(0 6px 10px #000)' })),
      h('div.center.small', { style: { lineHeight: 1.7, marginBottom: '12px' } }, '"별의 목소리를 들은 자여… 그대의 이름을 알려주겠나?"', h('br'), h('span.muted.tiny', '— 별의 현자 아스트라')),
      h('div.row', input, h('button.btn.dark', { style: { minWidth: '48px', padding: 0 }, onClick: () => { input.value = pick(NICK_A) + pick(NICK_B); err.textContent = ''; } }, '🎲')),
      err,
      h('div.tiny.muted', `서버: ${server} ${SERVERS.find(s => s.id === server)?.name || ''}`));
    modal({ title: '별지기 이름 정하기', body, closable: false, buttons: [{ text: '결정', cls: 'shine', onClick: () => {
      const v = input.value.trim();
      if (v.length < 2) { err.textContent = '이름은 2자 이상이어야 합니다.'; sfx('error'); return false; }
      if (/[<>{}\\]/.test(v)) { err.textContent = '사용할 수 없는 문자가 포함되어 있습니다.'; sfx('error'); return false; }
      resolve(v);
    } }] });
    setTimeout(() => input.focus(), 300);
  });
}

// ───── 6. 프롤로그 ─────
function prologue() {
  return new Promise((resolve) => {
    const r = root();
    playBgm('summon');
    let i = 0, typing = null, full = '';
    const bg = h('div.pr-bg');
    const text = h('div.pr-text');
    const next = h('div.pr-next', '▼ 터치하여 계속');
    const skip = h('button.btn.dark.sm.pr-skip', { onClick: (e) => { e.stopPropagation(); finish(); } }, '건너뛰기 ▶▶');
    const el = h('div.op.prologue.fade-in', bg, h('div.pr-shade'), text, next, skip);
    r.appendChild(el);
    const showSlide = () => {
      const s = PROLOGUE[i];
      bg.style.backgroundImage = `url(${A(s.img)})`;
      bg.style.animation = 'none'; void bg.offsetWidth; bg.style.animation = '';
      full = s.text; text.textContent = ''; next.style.visibility = 'hidden';
      let k = 0; clearInterval(typing);
      typing = setInterval(() => { k++; text.textContent = full.slice(0, k); if (k % 2) sfx('type'); if (k >= full.length) { clearInterval(typing); typing = null; next.style.visibility = 'visible'; } }, 55);
    };
    const finish = () => { clearInterval(typing); el.classList.add('fade-out'); setTimeout(resolve, 300); };
    el.addEventListener('click', () => {
      if (typing) { clearInterval(typing); typing = null; text.textContent = full; next.style.visibility = 'visible'; return; }
      i++; if (i >= PROLOGUE.length) finish(); else showSlide();
    });
    showSlide();
  });
}

// ───── 전체 흐름 ─────
// 반환: { isNew: boolean }
export async function runOpening({ skipIntro = false } = {}) {
  loadSoundPrefs();
  const unlockAudio = () => { initAudio(); };
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  if (!skipIntro) {
    await splash();
    await notice();
    await loading();
    preloadLate();
  }
  const server = await title();
  if (hasSave(server)) {
    load(server);
    await loading({ list: [], bg: 'ui/loading2', fast: true });
    return { isNew: false };
  }
  const name = await nicknameModal(server);
  newGame(server, name);
  await prologue();
  return { isNew: true };
}

export async function backToTitle() {
  const { enterGame } = await import('../main.js');
  const res = await runOpening({ skipIntro: true });
  enterGame(res.isNew);
}
