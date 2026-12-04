// Web Audio 실시간 합성 사운드 (효과음 + 배경음악) — 외부 음원 파일 없음
let ctx = null, master = null, bgmGain = null, sfxGain = null;
const vol = { bgm: 0.45, sfx: 0.7 };
let current = null, schedTimer = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.connect(master);
    bgmGain = ctx.createGain(); bgmGain.gain.value = vol.bgm * 0.5; bgmGain.connect(comp);
    sfxGain = ctx.createGain(); sfxGain.gain.value = vol.sfx; sfxGain.connect(comp);
    // 간단한 리버브 (임펄스 응답 생성)
    const conv = ctx.createConvolver();
    const len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    conv.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.28; conv.connect(wet); wet.connect(comp);
    bgmGain.connect(conv);
    if (pendingBgm) { const p = pendingBgm; pendingBgm = null; playBgm(p); }
  } catch (e) { ctx = null; }
}
export function setVolume(kind, v) {
  vol[kind] = v;
  if (!ctx) return;
  if (kind === 'bgm') bgmGain.gain.setTargetAtTime(v * 0.5, ctx.currentTime, 0.1);
  else sfxGain.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
}

const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz

function tone(freq, t, dur, { type = 'sine', gain = 0.2, attack = 0.005, release = 0.15, dest = sfxGain, detune = 0, slide = 0, filter = 0 } = {}) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.setValueAtTime(gain, t + Math.max(attack, dur - release));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
  let node = o;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); node = f; }
  node.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + release + 0.05);
}
function noise(t, dur, { gain = 0.2, freq = 1200, q = 1, type = 'bandpass', dest = sfxGain, sweep = 0 } = {}) {
  const len = Math.floor(ctx.sampleRate * (dur + 0.05));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.05);
}

const lastPlay = {};
export function sfx(name) {
  if (!ctx || vol.sfx <= 0) return;
  const now = ctx.currentTime;
  // 같은 효과음 과도 중첩 방지
  if (lastPlay[name] && now - lastPlay[name] < 0.04) return;
  lastPlay[name] = now;
  const t = now + 0.005;
  switch (name) {
    case 'click': tone(N(84), t, 0.03, { type: 'triangle', gain: 0.12, release: 0.05 }); break;
    case 'tab': tone(N(79), t, 0.04, { type: 'triangle', gain: 0.1 }); tone(N(86), t + 0.04, 0.05, { type: 'triangle', gain: 0.08 }); break;
    case 'hit': noise(t, 0.08, { gain: 0.25, freq: 900, q: 0.8 }); tone(140, t, 0.06, { type: 'square', gain: 0.06, slide: 0.5, filter: 900 }); break;
    case 'slash': noise(t, 0.12, { gain: 0.22, freq: 3000, q: 2, sweep: 0.3 }); break;
    case 'crit': noise(t, 0.14, { gain: 0.35, freq: 1800, q: 0.7 }); tone(N(76), t, 0.08, { type: 'sawtooth', gain: 0.08, filter: 3000 }); break;
    case 'shoot': tone(N(88), t, 0.09, { type: 'triangle', gain: 0.08, slide: 0.5 }); break;
    case 'magic': tone(N(81), t, 0.18, { type: 'sine', gain: 0.1, slide: 1.5 }); tone(N(88), t + 0.04, 0.16, { type: 'sine', gain: 0.06, slide: 1.4 }); break;
    case 'heal': [72, 76, 79, 84].forEach((n, i) => tone(N(n), t + i * 0.05, 0.12, { type: 'sine', gain: 0.07 })); break;
    case 'ult': noise(t, 0.6, { gain: 0.25, freq: 400, q: 0.5, sweep: 8 }); tone(N(55), t, 0.5, { type: 'sawtooth', gain: 0.1, slide: 2, filter: 2000 }); tone(N(67), t + 0.12, 0.4, { type: 'square', gain: 0.05, filter: 2500 }); break;
    case 'death': tone(220, t, 0.35, { type: 'sawtooth', gain: 0.07, slide: 0.3, filter: 1200 }); break;
    case 'win': [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(N(n), t + i * 0.08, 0.3, { type: 'triangle', gain: 0.1 })); tone(N(48), t, 0.9, { type: 'sine', gain: 0.12 }); break;
    case 'lose': [67, 63, 60, 55].forEach((n, i) => tone(N(n), t + i * 0.18, 0.35, { type: 'triangle', gain: 0.09 })); break;
    case 'coin': tone(N(88), t, 0.05, { type: 'square', gain: 0.05, filter: 5000 }); tone(N(93), t + 0.05, 0.12, { type: 'square', gain: 0.05, filter: 5000 }); break;
    case 'reward': [72, 79, 84, 88].forEach((n, i) => tone(N(n), t + i * 0.06, 0.25, { type: 'triangle', gain: 0.09 })); break;
    case 'levelup': [67, 71, 74, 79].forEach((n, i) => tone(N(n), t + i * 0.04, 0.14, { type: 'square', gain: 0.05, filter: 3500 })); break;
    case 'ascend': [60, 64, 67, 72, 76, 79, 84, 88].forEach((n, i) => tone(N(n), t + i * 0.06, 0.5, { type: 'triangle', gain: 0.08 })); noise(t, 1.2, { gain: 0.12, freq: 6000, q: 0.5 }); break;
    case 'summon': noise(t, 1.4, { gain: 0.2, freq: 300, q: 0.6, sweep: 12 }); tone(N(48), t, 1.4, { type: 'sine', gain: 0.15, slide: 2 }); break;
    case 'flip': noise(t, 0.08, { gain: 0.15, freq: 2500, q: 1.5 }); break;
    case 'sr': [76, 83, 88].forEach((n, i) => tone(N(n), t + i * 0.05, 0.3, { type: 'sine', gain: 0.09 })); break;
    case 'ssr': [72, 76, 79, 84, 88, 91, 96].forEach((n, i) => tone(N(n), t + i * 0.07, 0.6, { type: 'triangle', gain: 0.09 })); tone(N(48), t, 1.5, { type: 'sawtooth', gain: 0.07, filter: 1200 }); noise(t, 1.5, { gain: 0.1, freq: 8000, q: 0.4 }); break;
    case 'start': noise(t, 0.9, { gain: 0.18, freq: 500, q: 0.5, sweep: 10 }); [60, 67, 72, 79].forEach((n, i) => tone(N(n), t + 0.1 + i * 0.09, 0.6, { type: 'triangle', gain: 0.09 })); break;
    case 'error': tone(N(52), t, 0.12, { type: 'square', gain: 0.06, filter: 1200 }); tone(N(48), t + 0.1, 0.16, { type: 'square', gain: 0.06, filter: 1200 }); break;
    case 'type': tone(N(96) + Math.random() * 60, t, 0.015, { type: 'sine', gain: 0.03, release: 0.02 }); break;
  }
}

// ───── 배경 음악 (절차적 생성) ─────
const TRACKS = {
  title:  { bpm: 72, prog: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], lead: [76, 74, 72, 71, 72, 74, 76, 79], pad: 'sine', arp: 'triangle', bass: true },
  town:   { bpm: 92, prog: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], lead: [72, 74, 76, 79, 76, 74, 72, 67], pad: 'triangle', arp: 'triangle', bass: true },
  battle: { bpm: 132, prog: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]], lead: [81, 79, 76, 74, 76, 79, 81, 84], pad: 'sawtooth', arp: 'square', bass: true, drums: true },
  boss:   { bpm: 140, prog: [[50, 53, 57], [46, 50, 53], [48, 51, 55], [45, 49, 52]], lead: [74, 72, 69, 70, 69, 65, 62, 64], pad: 'sawtooth', arp: 'square', bass: true, drums: true },
  summon: { bpm: 80, prog: [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]], lead: [78, 81, 83, 86, 83, 81, 78, 74], pad: 'sine', arp: 'sine', bass: false },
};
let pendingBgm = null;
export function playBgm(name) {
  if (!ctx) { pendingBgm = name; return; }
  if (current === name) return;
  current = name;
  clearInterval(schedTimer);
  if (!name) return;
  const tr = TRACKS[name]; if (!tr) return;
  const beat = 60 / tr.bpm;
  let step = 0, next = ctx.currentTime + 0.1;
  const dest = bgmGain;
  schedTimer = setInterval(() => {
    if (vol.bgm <= 0) { next = ctx.currentTime + 0.1; return; }
    while (next < ctx.currentTime + 0.4) {
      const bar = Math.floor(step / 8) % tr.prog.length;
      const chord = tr.prog[bar];
      const s8 = step % 8;
      // 패드: 마디 시작에 화음
      if (s8 === 0) chord.forEach((n, i) => tone(N(n), next, beat * 4 - 0.1, { type: tr.pad, gain: tr.pad === 'sawtooth' ? 0.018 : 0.04, attack: 0.3, release: 0.6, dest, filter: tr.pad === 'sawtooth' ? 1400 : 0, detune: i * 3 }));
      // 베이스
      if (tr.bass && (s8 === 0 || s8 === 4 || (tr.drums && s8 % 2 === 0))) tone(N(chord[0] - 24), next, beat * (tr.drums ? 0.45 : 1.8), { type: 'triangle', gain: 0.09, dest, release: 0.1 });
      // 아르페지오
      const an = chord[(s8 + (bar % 2)) % 3] + (s8 >= 4 ? 12 : 0);
      tone(N(an + 12), next, beat * 0.4, { type: tr.arp, gain: tr.arp === 'square' ? 0.012 : 0.03, dest, filter: tr.arp === 'square' ? 2600 : 0, release: 0.2 });
      // 리드 (2마디에 한 번)
      if (bar % 2 === 1 && s8 % 2 === 0) {
        const ln = tr.lead[(s8 + bar * 2) % tr.lead.length];
        tone(N(ln), next, beat * 0.9, { type: 'sine', gain: 0.035, dest, attack: 0.04, release: 0.3 });
      }
      // 드럼
      if (tr.drums) {
        if (s8 % 4 === 0) { tone(110, next, 0.12, { type: 'sine', gain: 0.18, slide: 0.35, dest, release: 0.05 }); }
        if (s8 % 4 === 2) noise(next, 0.12, { gain: 0.08, freq: 1800, q: 0.8, dest });
        noise(next, 0.03, { gain: 0.025, freq: 8000, q: 0.6, dest });
      }
      next += beat / 2; step++;
    }
  }, 100);
}
export function currentBgm() { return current; }
