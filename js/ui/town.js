// 성역(마을) 파노라마: 좌우 스크롤, 건물 클릭으로 각 콘텐츠 진입
import { h, img, A, toast } from './dom.js';
import { register, go } from './router.js';
import { S } from '../core/state.js';
import { UNLOCKS } from '../data/config.js';
import { stageInfo } from '../core/content.js';
import { badges } from './chrome.js';

export const BUILDINGS = [
  { key: 'resonance', name: '공명의 성배',   x: 6.5,  y: 64,   w: 7,   screen: 'resonance', unlock: 'resonance' },
  { key: 'labyrinth', name: '별무리 미궁',   x: 13.6, y: 48.5, w: 7.5, screen: 'laby', unlock: 'labyrinth' },
  { key: 'bounty',    name: '현상금 게시판', x: 23.5, y: 61,   w: 7,   screen: 'bounty', unlock: 'bounty' },
  { key: 'hall',      name: '영웅의 전당',   x: 34,   y: 45,   w: 8,   screen: 'codex' },
  { key: 'shrine',    name: '영혼의 사당',   x: 41.5, y: 86,   w: 6.5, screen: 'shrine', unlock: 'shrine' },
  { key: 'altar',     name: '별의 제단',     x: 49,   y: 51,   w: 8.5, screen: 'summon' },
  { key: 'forge',     name: '대장간',       x: 51.5, y: 69,   w: 7,   screen: 'forge', unlock: 'forge' },
  { key: 'tower',     name: '시련의 탑',     x: 61,   y: 42,   w: 4.6, screen: 'tower', unlock: 'tower' },
  { key: 'market',    name: '상점',         x: 73.5, y: 62,   w: 7,   screen: 'shop' },
  { key: 'arena',     name: '투기장',       x: 83.5, y: 49,   w: 8.5, screen: 'arena', unlock: 'arena' },
  { key: 'raid',      name: '공허의 문',     x: 94.5, y: 57,   w: 7,   screen: 'raid', unlock: 'raid' },
];
const PANO_RATIO = 2400 / 1029;
let lastScroll = null;

register('town', {
  tab: true, nav: 'town', bgm: 'town', backdrop: 'ui/hub_panorama',
  render(root) {
    const bd = badges();
    const town = h('div.town');
    const inner = h('div.town-inner', h('div.pano', { style: { backgroundImage: `url(${A('ui/hub_panorama')})` } }));
    town.appendChild(inner);
    root.appendChild(town);
    const dotFor = { bounty: bd.bounty, hall: bd.codex };
    for (const b of BUILDINGS) {
      const locked = b.unlock && S.campaign.cleared < UNLOCKS[b.unlock].stage;
      const el = h('div.bld' + (locked ? '.locked' : ''), { style: { left: b.x + '%', top: b.y + '%', width: b.w + '%', zIndex: Math.round(b.y) }, dataset: { bld: b.key }, onClick: () => {
        if (locked) { toast(`🔒 ${UNLOCKS[b.unlock].name}: 스테이지 ${stageInfo(UNLOCKS[b.unlock].stage).label} 클리어 시 해금`); return; }
        lastScroll = town.scrollLeft;
        go(b.screen);
      } }, img('buildings/' + b.key), h('div', h('span.plate', b.name)), locked ? h('span.lock', '🔒') : null, dotFor[b.key] ? h('i.dot') : null);
      inner.appendChild(el);
    }
    // 반짝이는 별가루
    for (let i = 0; i < 26; i++) {
      inner.appendChild(h('div.sparkle', { style: { left: Math.random() * 100 + '%', top: (5 + Math.random() * 55) + '%', animationDelay: (Math.random() * 3) + 's', animationDuration: (2 + Math.random() * 3) + 's' } }));
    }
    const hint = h('div.town-hint', '◀ 좌우로 드래그하여 둘러보기 ▶');
    root.appendChild(hint);
    const size = () => {
      const H = town.clientHeight;
      inner.style.width = Math.round(H * PANO_RATIO) + 'px';
    };
    size();
    requestAnimationFrame(() => {
      size();
      town.scrollLeft = lastScroll ?? (inner.clientWidth * 0.49 - town.clientWidth / 2);
    });
    const ro = new ResizeObserver(size); ro.observe(town);
    // 마우스 드래그 스크롤 (데스크톱)
    let drag = null;
    town.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; drag = { x: e.clientX, s: town.scrollLeft, moved: false }; });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    function onMove(e) { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 4) drag.moved = true; town.scrollLeft = drag.s - dx; }
    function onUp() { setTimeout(() => (drag = null), 0); }
    town.addEventListener('click', (e) => { if (drag && drag.moved) { e.stopPropagation(); e.preventDefault(); } }, true);
    town.addEventListener('scroll', () => { hint.style.opacity = 0; lastScroll = town.scrollLeft; }, { passive: true });
    return () => { ro.disconnect(); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  },
});
