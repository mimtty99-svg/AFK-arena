// 공용 유틸리티
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
export function shuffle(arr, r = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function weighted(items, r = Math.random) {
  // items: [{w, ...}]
  const total = items.reduce((s, x) => s + x.w, 0);
  let v = r() * total;
  for (const it of items) { v -= it.w; if (v <= 0) return it; }
  return items[items.length - 1];
}
export function fmt(n) {
  n = Math.floor(n || 0);
  const abs = Math.abs(n);
  if (abs >= 1e12) return (n / 1e12).toFixed(abs >= 1e13 ? 0 : 1).replace(/\.0$/, '') + '조';
  if (abs >= 1e8) return (n / 1e8).toFixed(abs >= 1e9 ? 0 : 1).replace(/\.0$/, '') + '억';
  if (abs >= 1e5) return Math.floor(n / 1e4) + '만';
  if (abs >= 1e4) return (n / 1e4).toFixed(1).replace(/\.0$/, '') + '만';
  return n.toLocaleString('ko-KR');
}
export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h > 0) return `${h}시간 ${String(m).padStart(2, '0')}분`;
  if (m > 0) return `${m}분 ${String(s).padStart(2, '0')}초`;
  return `${s}초`;
}
export function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
export function dayKey(t = Date.now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
export function weekKey(t = Date.now()) {
  const d = new Date(t);
  const onejan = new Date(d.getFullYear(), 0, 1);
  const w = Math.ceil((((d - onejan) / 86400000) + onejan.getDay() + 1) / 7);
  return `${d.getFullYear()}-W${w}`;
}
export function secondsToMidnight() {
  const d = new Date(); const m = new Date(d); m.setHours(24, 0, 0, 0);
  return Math.floor((m - d) / 1000);
}
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// localStorage가 막힌 환경(샌드박스 iframe, 시크릿 모드 등)에서도 동작하도록 메모리 대체 저장소를 둔다
const memStore = new Map();
let ls = null;
try { ls = globalThis.localStorage; ls.setItem('__asteria_t', '1'); ls.removeItem('__asteria_t'); } catch { ls = null; }
export const storePersistent = !!ls;
export const store = {
  getItem(k) { if (memStore.has(k)) return memStore.get(k); try { return ls ? ls.getItem(k) : null; } catch { return null; } },
  setItem(k, v) { v = String(v); memStore.set(k, v); try { ls && ls.setItem(k, v); } catch { /* 용량 초과 등: 메모리에만 유지 */ } },
  removeItem(k) { memStore.delete(k); try { ls && ls.removeItem(k); } catch { /* 무시 */ } },
};
