// 턴제 전투용 액티브 스킬(직업 × 원소)과 설명문 변환
// 효과 문법은 js/core/battle.js 의 applyEffects 참고. 지속시간은 '초' 단위로 적고 엔진이 턴으로 환산한다.

// 초 → 턴 환산 (영웅 데이터의 기존 표기를 턴제로 옮길 때 사용)
export const secToTurns = (s) => (s >= 900 ? 99 : Math.max(1, Math.ceil(s / 3)));
export const everyToTurns = (s) => Math.max(1, Math.round(s / 3));

const NAMES = {
  warrior:  { blaze: '화염 강타',   gale: '질풍 베기',   terra: '대지 분쇄',   tide: '파도 가르기', radiant: '광휘의 일격', void: '공허 참격' },
  guardian: { blaze: '용암 강타',   gale: '돌풍 방패',   terra: '바위 방벽',   tide: '해류 방벽',   radiant: '수호의 빛',   void: '심연의 벽' },
  assassin: { blaze: '불꽃 급습',   gale: '바람 급습',   terra: '모래 급습',   tide: '물안개 급습', radiant: '섬광 급습',   void: '그림자 급습' },
  ranger:   { blaze: '불화살 연사', gale: '폭풍 연사',   terra: '바위 연사',   tide: '물화살 연사', radiant: '빛의 연사',   void: '공허 연사' },
  mage:     { blaze: '화염 폭발',   gale: '돌풍 폭발',   terra: '대지 진동',   tide: '해일 폭발',   radiant: '성광 폭발',   void: '공허 폭발' },
  support:  { blaze: '화로의 축복', gale: '바람의 축복', terra: '대지의 축복', tide: '샘물의 축복', radiant: '빛의 축복',   void: '어둠의 축복' },
};

// 원소별 부가 효과 (적 대상 스킬)
const EL_FX = {
  blaze:   { fx: [{ t: 'dot', target: 'prev', mult: 0.2, dur: 6, kind: 'burn' }], text: '화상 2턴' },
  gale:    { self: [{ t: 'energy', target: 'self', val: 15 }], text: '자신 에너지 +15' },
  terra:   { fx: [{ t: 'debuff', target: 'prev', stat: 'def', val: -0.2, dur: 6 }], text: '방어력 -20% 2턴' },
  tide:    { fx: [{ t: 'debuff', target: 'prev', stat: 'haste', val: -0.25, dur: 6 }], text: '속도 -25% 2턴' },
  radiant: { self: [{ t: 'healPct', target: 'self', pct: 0.08 }], text: '자신 체력 8% 회복' },
  void:    { fx: [{ t: 'debuff', target: 'prev', stat: 'atk', val: -0.15, dur: 6 }], text: '공격력 -15% 2턴' },
};
// 원소별 아군 강화 (지원가 스킬)
const EL_BUFF = {
  blaze:   { e: { t: 'buff', target: 'prev', stat: 'atk', val: 0.15, dur: 6 }, text: '공격력 +15% 2턴' },
  gale:    { e: { t: 'buff', target: 'prev', stat: 'haste', val: 0.2, dur: 6 }, text: '속도 +20% 2턴' },
  terra:   { e: { t: 'buff', target: 'prev', stat: 'def', val: 0.25, dur: 6 }, text: '방어력 +25% 2턴' },
  tide:    { e: { t: 'buff', target: 'prev', stat: 'dmgRed', val: 0.12, dur: 6 }, text: '받는 피해 -12% 2턴' },
  radiant: { e: { t: 'cleanse', target: 'prev' }, text: '해로운 효과 제거' },
  void:    { e: { t: 'buff', target: 'prev', stat: 'lifesteal', val: 0.2, dur: 6 }, text: '흡혈 +20% 2턴' },
};

const withFx = (base, el) => {
  const x = EL_FX[el] || {};
  const d = { ...base };
  if (x.fx) d.fx = [...(d.fx || []), ...x.fx];
  return [d, ...(x.self || [])];
};

// 직업 × 원소 → 액티브 스킬 (재사용 대기 3턴)
export function activeSkill(def) {
  const el = def.element, cls = def.cls;
  const name = (NAMES[cls] || NAMES.warrior)[el] || '강타';
  const ex = EL_FX[el]?.text;
  switch (cls) {
    case 'guardian':
      return { name, cd: 3, desc: `전방의 적 1명에게 공격력 130% 피해, 35% 확률로 1턴 기절. 자신에게 최대 체력 12% 보호막. (${ex})`,
        effects: [...withFx({ t: 'dmg', target: 'front', mult: 1.3, fx: [{ t: 'stun', target: 'prev', dur: 1, chance: 0.35 }] }, el), { t: 'shieldPct', target: 'self', pct: 0.12 }] };
    case 'assassin':
      return { name, cd: 3, desc: `후열 적 1명에게 공격력 170% 피해 (치명타 확률 +20%). ${ex}`,
        effects: withFx({ t: 'dmg', target: 'back', mult: 1.7, critBonus: 0.2 }, el) };
    case 'ranger':
      return { name, cd: 3, desc: `무작위 적 3명에게 공격력 95% 피해. ${ex}`,
        effects: withFx({ t: 'dmg', target: 'randomN', n: 3, mult: 0.95 }, el) };
    case 'mage':
      return { name, cd: 3, desc: `모든 적에게 공격력 85% 피해. ${ex}`,
        effects: withFx({ t: 'dmg', target: 'all', mult: 0.85 }, el) };
    case 'support': {
      const b = EL_BUFF[el] || EL_BUFF.blaze;
      return { name, cd: 3, desc: `체력이 가장 낮은 아군 2명을 공격력 170%만큼 회복하고 ${b.text}.`,
        effects: [{ t: 'heal', target: 'allyLowestN', n: 2, mult: 1.7 }, b.e] };
    }
    default:
      return { name, cd: 3, desc: `전방의 적 1명에게 공격력 180% 피해. ${ex}`,
        effects: withFx({ t: 'dmg', target: 'front', mult: 1.8 }, el) };
  }
}

// 기존 '초' 기반 설명을 턴제 표기로 변환
export function tbText(s) {
  if (!s) return s;
  return s
    .replace(/(\d+(?:\.\d+)?)초간 ([^()+.,]*?)\(초당 (공격력 )?(\d+)%\)/g, (m, sec, what, atk, pct) => {
      const t = secToTurns(+sec);
      return `${t}턴간 ${what}(턴당 ${atk || ''}${Math.round((+pct) * (+sec) / t)}%)`;
    })
    .replace(/(\d+(?:\.\d+)?)초마다/g, (m, sec) => `${everyToTurns(+sec)}턴마다`)
    .replace(/(\d+(?:\.\d+)?)초간/g, (m, sec) => `${secToTurns(+sec)}턴간`)
    .replace(/(\d+(?:\.\d+)?)초 (기절|빙결|침묵)/g, (m, sec, w) => `${secToTurns(+sec)}턴 ${w}`)
    .replace(/\((\d+(?:\.\d+)?)초\)/g, (m, sec) => `(${secToTurns(+sec)}턴)`)
    .replace(/(\d+(?:\.\d+)?)초/g, (m, sec) => `${secToTurns(+sec)}턴`)
    .replace(/공격 속도/g, '속도');
}
