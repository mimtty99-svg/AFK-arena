// 화면 라우터 + 오버레이 스택
import { $, h, clear, setBackdrop } from './dom.js';
import { playBgm } from './audio.js';

const screens = {};
let cur = null, curParams = null, cleanup = null;
const stack = [];
const hooks = { afterGo: [] };

export function register(name, def) { screens[name] = def; }
export function onAfterGo(fn) { hooks.afterGo.push(fn); }
export function current() { return cur; }
export function currentParams() { return curParams; }

export function go(name, params = {}, opts = {}) {
  const def = screens[name];
  if (!def) { console.warn('no screen', name); return; }
  if (cur && opts.push !== false && !def.tab) stack.push({ name: cur, params: curParams });
  if (def.tab) stack.length = 0;
  show(name, params);
}
export function back() {
  const prev = stack.pop();
  if (prev) show(prev.name, prev.params);
  else show('campaign', {});
}
export function canBack() { return stack.length > 0; }

function show(name, params, keepScroll) {
  const def = screens[name];
  const root = $('#screen');
  let scrolls = [];
  if (keepScroll) scrolls = Array.from(root.querySelectorAll('.scroll, .town')).map(e => [e.scrollTop, e.scrollLeft]);
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  clear(root);
  cur = name; curParams = params;
  const wrap = h('div.screen' + (keepScroll ? '' : '.fade-in'));
  root.appendChild(wrap);
  document.getElementById('app').dataset.screen = name;
  const chrome = def.chrome !== false;
  $('#topbar').classList.toggle('hidden', !chrome || def.topbar === false);
  $('#navbar').classList.toggle('hidden', !chrome || def.navbar === false);
  try { cleanup = def.render(wrap, params) || null; } catch (e) { console.error(e); wrap.appendChild(h('div.empty', '화면 오류: ' + e.message)); }
  if (def.bgm) playBgm(typeof def.bgm === 'function' ? def.bgm(params) : def.bgm);
  if (def.backdrop) setBackdrop(typeof def.backdrop === 'function' ? def.backdrop(params) : def.backdrop);
  if (keepScroll) {
    const els = Array.from(root.querySelectorAll('.scroll, .town'));
    els.forEach((e, i) => { if (scrolls[i]) { e.scrollTop = scrolls[i][0]; e.scrollLeft = scrolls[i][1]; } });
  }
  for (const f of hooks.afterGo) f(name, params);
}
export function refresh() { if (cur) show(cur, curParams, true); }

// 화면 상단 헤더 (뒤로가기 + 제목)
export function pageHead(title, opts = {}) {
  return h('div.page-head',
    h('div.title-bar', h('button.back-btn', { onClick: opts.onBack || back }, '‹'), title,
      opts.right ? h('div', { style: { position: 'absolute', right: '8px', top: '7px' } }, opts.right) : null));
}

// ───── 오버레이 (전투, 영웅 상세, 소환 연출 등) ─────
const overlays = [];
export function openOverlay(el, opts = {}) {
  const layer = $('#overlay');
  layer.appendChild(el);
  const api = {
    el,
    close() {
      const i = overlays.indexOf(api); if (i >= 0) overlays.splice(i, 1);
      el.remove();
      opts.onClose && opts.onClose();
      if (!overlays.length && opts.refreshOnClose !== false) refresh();
    },
  };
  overlays.push(api);
  return api;
}
export function overlayCount() { return overlays.length; }
