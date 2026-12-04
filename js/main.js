// ASTERIA — 진입점: 레이아웃 구성 → 오프닝 → 게임
import { h, clear, closeAllModals, toast, modal, rewardList } from './ui/dom.js';
import { S, save, dailyReset, onChange, grant } from './core/state.js';
import { idleSeconds } from './core/content.js';
import { fmtClock, dayKey } from './core/util.js';
import { runOpening } from './ui/opening.js';
import { go } from './ui/router.js';
import { buildChrome, initChromeAutoUpdate, updateChrome } from './ui/chrome.js';
import { initTutorial } from './ui/tutorial.js';
import { openLogin } from './ui/misc.js';
// 화면 등록 (side-effect import)
import './ui/campaign.js';
import './ui/town.js';
import './ui/heroes.js';
import './ui/summon.js';
import './ui/modes.js';
import './ui/misc.js';

function layout() {
  const app = document.getElementById('app');
  clear(app);
  app.append(
    h('div#screen.layer'),
    h('div#topbar.hidden'),
    h('div#navbar.hidden'),
    h('div#overlay.layer'),
    h('div#modal-layer'),
    h('div#toast-layer'),
  );
}

let started = false;
export function enterGame(isNew) {
  closeAllModals();
  const daily = dailyReset();
  save();
  buildChrome();
  if (!started) {
    started = true;
    initChromeAutoUpdate();
    // 자동 저장 & 일일 초기화 감시
    setInterval(() => { if (!S) return; if (dailyReset()) { toast('새로운 하루가 시작되었습니다! 일일 콘텐츠가 초기화되었습니다.'); updateChrome(); } save(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (document.hidden && S) save(); });
    window.addEventListener('beforeunload', () => { if (S) save(); });
  }
  if (isNew) {
    // 튜토리얼용: 2시간 분량의 방치 보상을 미리 채워 둔다
    S.campaign.idleStart = Date.now() - 2 * 3600 * 1000;
    save();
  }
  go('campaign');
  initTutorial();
  if (!isNew) {
    const sec = idleSeconds();
    if (sec > 600) toast(`돌아오신 것을 환영합니다! 방치 보상 ${fmtClock(sec)} 누적`, 2600);
    if (S.login.claimedDay !== dayKey() && S.tutorial.done) setTimeout(() => { if (S.login.claimedDay !== dayKey()) openLogin(); }, 700);
  }
}

async function boot() {
  layout();
  const params = new URLSearchParams(location.search);
  const res = await runOpening({ skipIntro: params.has('skipintro') });
  enterGame(res.isNew);
}

window.addEventListener('error', (e) => { console.error(e.error || e.message); });
boot();
