// 가이드 튜토리얼: 상황에 맞춰 화살표와 안내 문구를 띄운다 (클릭을 막지 않음)
import { h, img } from './dom.js';
import { S, save, onChange } from '../core/state.js';
import { current, onAfterGo } from './router.js';

const STEPS = [
  { done: () => S.campaign.cleared >= 1, where: () => current() === 'campaign' && !inOverlay(), target: '#btn-battle',
    text: '별지기님, 저는 별의 현자 <b>아스트라</b>예요. 먼저 <b>전투</b> 버튼을 눌러 공허의 군단을 물리쳐 봐요!' },
  { done: () => S.stats.idleClaims >= 1, where: () => current() === 'campaign' && !inOverlay(), target: '#chest',
    text: '영웅들은 당신이 없는 동안에도 싸워요. <b>보물 상자</b>를 눌러 쌓인 <b>방치 보상</b>을 받으세요! (최대 12시간)' },
  { done: () => S.mail.every(m => m.claimed || !m.items), where: () => (current() === 'campaign' || current() === 'mail') && !inOverlay(), target: () => current() === 'mail' ? '.page-body .btn' : '#btn-mail',
    text: '<b>우편함</b>에 환영 선물이 도착했어요. 별의 두루마리 10장이 들어 있답니다!' },
  { done: () => current() === 'summon' || S.stats.summons > 0, where: () => !inOverlay(), target: '[data-nav="summon"]',
    text: '이제 새로운 영웅을 불러볼 차례예요. 아래의 <b>소환</b> 탭으로 가요!' },
  { done: () => S.stats.summons > 0, where: () => current() === 'summon' && !inOverlay(), target: '#btn-ten',
    text: '<b>10회 소환</b>을 눌러 보세요. 첫 10회 소환에서는 <b>전설 영웅</b>이 반드시 등장해요!' },
  { done: () => current() === 'heroes' || !!document.querySelector('.hero-detail') || S.stats.levelups > 0, where: () => !inOverlay(), target: '[data-nav="heroes"]',
    text: '멋진 동료가 생겼네요! <b>영웅</b> 탭에서 영웅을 성장시켜 봐요.' },
  { done: () => !!document.querySelector('.hero-detail') || S.stats.levelups > 0, where: () => current() === 'heroes' && !inOverlay(), target: '.hgrid .hcard',
    text: '영웅을 눌러 상세 정보를 열어 보세요.' },
  { done: () => S.stats.levelups > 0, where: () => !!document.querySelector('.hero-detail'), target: '#btn-levelup',
    text: '<b>레벨업</b>! 버튼을 길게 누르면 연속으로 올릴 수 있어요. 승급하면 레벨 상한이 오르고 새 스킬이 열려요.' },
];
const FINAL = '이제 준비는 끝났어요! <b>성역</b>에서 탑·투기장·미궁 같은 콘텐츠가 스테이지 진행에 따라 열려요. 부서진 별을 되살려 주세요, 별지기님!';

function inOverlay() { return !!document.querySelector('#overlay > *'); }

let box = null, arrow = null, timer = null, finalShown = false;
export function initTutorial() {
  if (!S || S.tutorial.done) return;
  if (!box) {
    box = h('div.tut-box.hidden', h('div.tb-face', img('heroes/astra')), h('div.tb-text'));
    arrow = h('div.tut-arrow.hidden', '▼');
    document.getElementById('app').append(box, arrow);
  }
  onAfterGo(() => setTimeout(update, 60));
  onChange(() => setTimeout(update, 60));
  clearInterval(timer);
  timer = setInterval(update, 600);
  update();
}

function update() {
  if (!S || !box) return;
  if (S.tutorial.done) { box.classList.add('hidden'); arrow.classList.add('hidden'); clearInterval(timer); return; }
  // 완료된 단계 건너뛰기
  let changed = false;
  while (S.tutorial.step < STEPS.length && STEPS[S.tutorial.step].done()) { S.tutorial.step++; changed = true; }
  if (changed) save();
  if (S.tutorial.step >= STEPS.length) {
    if (!finalShown) {
      finalShown = true;
      showBox(FINAL, null);
      setTimeout(() => { S.tutorial.done = true; save(); box.classList.add('hidden'); arrow.classList.add('hidden'); }, 6500);
    }
    return;
  }
  const st = STEPS[S.tutorial.step];
  if (document.querySelector('.modal-wrap') || !st.where()) { box.classList.add('hidden'); arrow.classList.add('hidden'); return; }
  const sel = typeof st.target === 'function' ? st.target() : st.target;
  const el = document.querySelector(sel);
  showBox(st.text, el);
}

function showBox(text, el) {
  const app = document.getElementById('app').getBoundingClientRect();
  box.querySelector('.tb-text').innerHTML = text;
  box.classList.remove('hidden');
  if (!el) { arrow.classList.add('hidden'); box.style.top = '40%'; box.style.bottom = 'auto'; return; }
  const r = el.getBoundingClientRect();
  if (!r.width) { arrow.classList.add('hidden'); return; }
  const cx = r.left + r.width / 2 - app.left;
  const top = r.top - app.top;
  arrow.classList.remove('hidden');
  const below = top < app.height * 0.3;
  arrow.textContent = below ? '▲' : '▼';
  arrow.style.left = cx + 'px';
  arrow.style.top = (below ? top + r.height + 2 : top - 40) + 'px';
  // 안내 상자는 대상과 겹치지 않는 쪽에
  if (top > app.height * 0.55) { box.style.top = '18%'; box.style.bottom = 'auto'; }
  else { box.style.top = 'auto'; box.style.bottom = '96px'; }
}
