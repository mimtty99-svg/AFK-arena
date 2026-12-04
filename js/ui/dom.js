// DOM 헬퍼, 토스트, 모달, 보상 팝업, 공용 위젯
import { ELEMENTS, CLASSES, RARITY, TIERS, RESOURCES, GEAR_SLOTS, GEAR_QUALITY } from '../data/config.js';
import { HERO_MAP, BOSSES } from '../data/heroes.js';
import { S } from '../core/state.js';
import { fmt } from '../core/util.js';
import { sfx } from './audio.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
export const A = (p) => `assets/${p}.webp`;

// h('div.a.b#id', {attrs}, ...children)
export function h(spec, attrs, ...kids) {
  if (attrs == null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) { kids.unshift(attrs); attrs = {}; }
  const m = spec.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i);
  const el = document.createElement((m && m[1]) || 'div');
  if (m && m[2]) for (const p of m[2].match(/[.#][\w-]+/g)) { if (p[0] === '.') el.classList.add(p.slice(1)); else el.id = p.slice(1); }
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') {
      const ev = k.slice(2).toLowerCase();
      if (ev === 'click') el.addEventListener('click', (e) => { if (!el.dataset.nosfx) sfx('click'); v(e); });
      else el.addEventListener(ev, v);
    } else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
    else if (k === 'class') el.className += ' ' + v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export function img(path, cls = '', attrs = {}) {
  return h('img' + (cls ? '.' + cls.split(' ').join('.') : ''), { src: A(path), alt: '', draggable: false, ...attrs });
}
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

// ───── 토스트 ─────
export function toast(msg, ms = 1800) {
  const layer = $('#toast-layer'); if (!layer) return;
  const t = h('div.toast', msg);
  layer.appendChild(t);
  while (layer.children.length > 3) layer.removeChild(layer.firstChild);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
}

// ───── 모달 ─────
const modalStack = [];
export function modal({ title, body, buttons, full = false, onClose, cls = '', closable = true, noPanel = false }) {
  const layer = $('#modal-layer');
  const wrap = h('div.modal-wrap');
  const box = h('div.modal' + (noPanel ? '' : '.panel') + (full ? '.full' : '') + (cls ? '.' + cls : ''));
  let closed = false;
  const close = (v) => {
    if (closed) return; closed = true;
    wrap.style.animation = 'fadeOut .18s both';
    setTimeout(() => wrap.remove(), 180);
    const i = modalStack.indexOf(api); if (i >= 0) modalStack.splice(i, 1);
    onClose && onClose(v);
  };
  if (title) box.appendChild(h('div.title-bar', title));
  if (closable) box.appendChild(h('button.x-btn', { onClick: () => close(null) }, '✕'));
  const bodyEl = h('div.m-body.scroll');
  if (body) append(bodyEl, [typeof body === 'function' ? body(close) : body]);
  box.appendChild(bodyEl);
  if (buttons && buttons.length) {
    const foot = h('div.m-foot');
    for (const b of buttons) {
      foot.appendChild(h('button.btn' + (b.cls ? '.' + b.cls.split(' ').join('.') : ''), {
        disabled: b.disabled, onClick: async () => { const r = b.onClick ? await b.onClick(close) : undefined; if (r !== false && b.close !== false) close(b.value ?? true); },
      }, b.icon ? img(b.icon, 'ic') : null, b.text));
    }
    box.appendChild(foot);
  }
  wrap.appendChild(box);
  if (closable) wrap.addEventListener('click', (e) => { if (e.target === wrap) close(null); });
  layer.appendChild(wrap);
  const api = { el: box, body: bodyEl, close, setBody(n) { clear(bodyEl); append(bodyEl, [n]); } };
  modalStack.push(api);
  return api;
}
export function closeAllModals() { for (const m of modalStack.slice()) m.close(); }
export function confirmBox(title, text, okText = '확인', cancelText = '취소') {
  return new Promise((res) => {
    modal({
      title, body: h('div.center', { style: { whiteSpace: 'pre-line', lineHeight: 1.7, fontSize: '13.5px' } }, text),
      buttons: [{ text: cancelText, cls: 'dark', value: false }, { text: okText, value: true }],
      onClose: (v) => res(!!v),
    });
  });
}
export function alertBox(title, text) {
  return new Promise((res) => modal({ title, body: h('div.center', { style: { whiteSpace: 'pre-line', lineHeight: 1.7 } }, text), buttons: [{ text: '확인' }], onClose: () => res() }));
}

// ───── 아이템/자원 슬롯 ─────
export function resItem(key, n, opts = {}) {
  const r = RESOURCES[key] || { name: key, icon: 'icons/gem' };
  const el = h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center' } },
    h('div.item-slot' + (opts.anim ? '.anim' : ''), { style: opts.delay ? { animationDelay: opts.delay + 's' } : null, title: r.name },
      img(r.icon), n != null ? h('span.cnt', fmt(n)) : null),
    opts.noName ? null : h('div.item-name', r.name));
  return el;
}
export function gearName(it) { return `${GEAR_QUALITY[it.q].name} ${GEAR_SLOTS[it.slot].name}`; }
export function gearItem(it, opts = {}) {
  const q = GEAR_QUALITY[it.q];
  const el = h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center' } },
    h('div.item-slot' + (opts.anim ? '.anim' : ''), {
      style: { borderColor: q.color, boxShadow: `inset 0 0 14px ${q.color}88`, animationDelay: opts.delay ? opts.delay + 's' : null },
      onClick: opts.onClick,
    },
      img(GEAR_SLOTS[it.slot].icon),
      it.el ? img(ELEMENTS[it.el].icon, '', { style: 'position:absolute;top:2px;right:2px;width:16px;height:16px' }) : null,
      it.star ? h('span.cnt', { style: { color: '#ffe36a' } }, '★' + it.star) : null),
    opts.noName ? null : h('div.item-name', { style: { color: q.color } }, gearName(it)));
  return el;
}
export function heroItem(id, n = 1, opts = {}) {
  const d = HERO_MAP[id];
  return h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center' } },
    h('div', { style: { width: '62px' } }, heroCard(id, { noLevel: true, anim: opts.anim })),
    h('div.item-name', { style: { color: RARITY[d.rarity].color } }, d.name + (n > 1 ? ` ×${n}` : '')));
}

export function costRow(cost, opts = {}) {
  const row = h('div.cost-row');
  for (const [k, v] of Object.entries(cost)) {
    if (!v || !RESOURCES[k]) continue;
    const have = S.res[k] || 0;
    row.appendChild(h('span' + (have < v ? '.no' : ''), img(RESOURCES[k].icon), opts.showHave ? `${fmt(have)}/${fmt(v)}` : fmt(v)));
  }
  return row;
}

// ───── 영웅 카드 ─────
export function tierOf(t) { return TIERS[Math.max(0, Math.min(14, t))]; }
export function heroCard(id, opts = {}) {
  const d = HERO_MAP[id] || BOSSES[id];
  const h0 = opts.state || S?.heroes?.[id];
  const tier = opts.tier ?? h0?.tier ?? RARITY[d.rarity].startTier;
  const t = tierOf(tier);
  const el = h('div.hcard.t-' + t.cls + (opts.dim ? '.dim' : '') + (opts.sel ? '.sel' : ''), {
    style: { '--ec': ELEMENTS[d.element].color },
    onClick: opts.onClick,
  },
    img(d.img, 'art', { loading: 'lazy' }),
    h('div.shade'),
    img(ELEMENTS[d.element].icon, 'el'),
    h('span.rar', { style: { color: RARITY[d.rarity].color } }, d.rarity),
    !opts.noLevel && h0 ? h('span.lv', 'Lv.' + (opts.level ?? h0.level)) : null,
    t.star ? h('span.stars', '★'.repeat(t.star)) : (t.plus ? h('span.stars', { style: { color: '#fff' } }, '+') : null),
    opts.badge ? h('div.sel-mark', opts.badge) : null,
    opts.isNew ? h('span.badge-new', 'NEW') : null,
  );
  el.style.setProperty('--ec', ELEMENTS[d.element].color);
  if (opts.anim) el.style.animation = 'pop .35s both';
  return el;
}
export function elIcon(el, size = 20) { return img(ELEMENTS[el].icon, 'el-ic', { style: `width:${size}px;height:${size}px` }); }
export function clIcon(cl, size = 20) { return img(CLASSES[cl].icon, 'cl-ic', { style: `width:${size}px;height:${size}px` }); }
export function tierBadge(tier) { const t = tierOf(tier); return h('span.tier-badge.t-' + t.cls, t.name); }

// ───── 보상 팝업 ─────
export function rewardList(got, anim = true) {
  const grid = h('div.reward-grid');
  // 같은 자원 합치기
  const merged = [];
  const map = {};
  for (const g of got) {
    if (g.res) { if (map[g.res]) map[g.res].n += g.n; else { map[g.res] = { ...g }; merged.push(map[g.res]); } }
    else merged.push(g);
  }
  merged.forEach((g, i) => {
    const delay = anim ? Math.min(i * 0.05, 1) : 0;
    if (g.res) grid.appendChild(resItem(g.res, g.n, { anim, delay }));
    else if (g.gear) grid.appendChild(gearItem(g.gear, { anim, delay }));
    else if (g.hero) grid.appendChild(heroItem(g.hero, g.n, { anim }));
  });
  return grid;
}
export function rewardPopup(got, title = '보상 획득') {
  if (!got || !got.length) return Promise.resolve();
  sfx('reward');
  return new Promise((res) => modal({
    title, body: rewardList(got), buttons: [{ text: '확인' }], onClose: () => res(),
  }));
}

// ───── 숫자 카운트업 ─────
export function countUp(el, to, ms = 600) {
  const from = 0; const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / ms); el.textContent = fmt(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

export function setBackdrop(path) {
  const b = $('#backdrop'); if (b) b.style.backgroundImage = `url(${A(path)})`;
}

// 길게 누르기 반복 (레벨업 버튼 등)
export function holdRepeat(el, fn) {
  let t = null, iv = null, fired = false;
  const stop = () => { clearTimeout(t); clearInterval(iv); t = iv = null; };
  el.addEventListener('pointerdown', () => {
    fired = false;
    t = setTimeout(() => { fired = true; let d = 160; const loop = () => { if (fn() === false) return stop(); d = Math.max(50, d * 0.85); iv = setTimeout(loop, d); }; loop(); }, 380);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => el.addEventListener(ev, stop));
  el.addEventListener('click', (e) => { if (fired) { e.stopImmediatePropagation(); fired = false; } }, true);
}
