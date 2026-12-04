// ASTERIA — 게임 전역 설정 데이터
export const VERSION = '1.0.0';
export const GAME_TITLE = 'ASTERIA';
export const GAME_SUBTITLE = '잊혀진 별의 영웅들';

export const ELEMENTS = {
  blaze:   { key: 'blaze',   name: '화염', color: '#ff6a3d', glow: '#ffb26b', icon: 'icons/el_blaze' },
  gale:    { key: 'gale',    name: '질풍', color: '#3fd28b', glow: '#9dffc9', icon: 'icons/el_gale' },
  terra:   { key: 'terra',   name: '대지', color: '#d89b3a', glow: '#ffd88a', icon: 'icons/el_terra' },
  tide:    { key: 'tide',    name: '해류', color: '#3aa6ff', glow: '#9fd6ff', icon: 'icons/el_tide' },
  radiant: { key: 'radiant', name: '광휘', color: '#ffe066', glow: '#fff6c2', icon: 'icons/el_radiant' },
  void:    { key: 'void',    name: '공허', color: '#a663ff', glow: '#d7b3ff', icon: 'icons/el_void' },
};
export const MAIN_ELEMENTS = ['blaze', 'gale', 'terra', 'tide'];
// 상성: key가 value에게 강하다
export const ADVANTAGE = { blaze: 'gale', gale: 'terra', terra: 'tide', tide: 'blaze' };
export const ADV_BONUS = 0.3;

export function hasAdvantage(a, b) {
  if (ADVANTAGE[a] === b) return true;
  if ((a === 'radiant' && b === 'void') || (a === 'void' && b === 'radiant')) return true;
  return false;
}

export const CLASSES = {
  warrior:  { key: 'warrior',  name: '전사',   icon: 'icons/cl_warrior',  hp: 1292,  atk: 68, def: 30, aspd: 1.25, crit: 0.08, dodge: 0.03, melee: true },
  guardian: { key: 'guardian', name: '수호자', icon: 'icons/cl_guardian', hp: 1700, atk: 46, def: 46, aspd: 1.5,  crit: 0.05, dodge: 0.03, melee: true },
  assassin: { key: 'assassin', name: '암살자', icon: 'icons/cl_assassin', hp: 1100,  atk: 90, def: 18, aspd: 1.0,  crit: 0.18, dodge: 0.1,  melee: true },
  ranger:   { key: 'ranger',   name: '궁수',   icon: 'icons/cl_ranger',   hp: 884,  atk: 78, def: 16, aspd: 1.15, crit: 0.12, dodge: 0.05 },
  mage:     { key: 'mage',     name: '마법사', icon: 'icons/cl_mage',     hp: 850,  atk: 88, def: 14, aspd: 1.6,  crit: 0.08, dodge: 0.03 },
  support:  { key: 'support',  name: '지원가', icon: 'icons/cl_support',  hp: 1054,  atk: 58, def: 22, aspd: 1.45, crit: 0.05, dodge: 0.05 },
};

export const RARITY = {
  R:   { key: 'R',   name: '희귀', color: '#4aa8ff', mult: 0.85, startTier: 1, maxTier: 4 },
  SR:  { key: 'SR',  name: '영웅', color: '#b46bff', mult: 0.93, startTier: 3, maxTier: 8 },
  SSR: { key: 'SSR', name: '전설', color: '#ffb52e', mult: 1.0,  startTier: 3, maxTier: 14 },
};

// 승급 단계
export const TIERS = [
  { name: '브론즈',    cls: 'bronze',   cap: 20,  mult: 0.70 },
  { name: '실버',      cls: 'silver',   cap: 40,  mult: 0.80 },
  { name: '실버+',     cls: 'silver',   cap: 60,  mult: 0.90, plus: true },
  { name: '골드',      cls: 'gold',     cap: 80,  mult: 1.00 },
  { name: '골드+',     cls: 'gold',     cap: 100, mult: 1.12, plus: true },
  { name: '플래티넘',  cls: 'plat',     cap: 120, mult: 1.26 },
  { name: '플래티넘+', cls: 'plat',     cap: 140, mult: 1.42, plus: true },
  { name: '다이아',    cls: 'diamond',  cap: 160, mult: 1.58 },
  { name: '다이아+',   cls: 'diamond',  cap: 180, mult: 1.76, plus: true },
  { name: '초월',      cls: 'trans',    cap: 200, mult: 1.98 },
  { name: '초월 ★1',   cls: 'trans',    cap: 220, mult: 2.10, star: 1 },
  { name: '초월 ★2',   cls: 'trans',    cap: 240, mult: 2.22, star: 2 },
  { name: '초월 ★3',   cls: 'trans',    cap: 260, mult: 2.34, star: 3 },
  { name: '초월 ★4',   cls: 'trans',    cap: 280, mult: 2.46, star: 4 },
  { name: '초월 ★5',   cls: 'trans',    cap: 300, mult: 2.60, star: 5 },
];

// tier 로 올라가기 위한 비용 (같은 영웅 복제본, 원소 결정, 초월석)
export const ASCEND_COST = {
  2:  { copies: 1, crystal: 10 },
  3:  { copies: 1, crystal: 20 },
  4:  { copies: 1, crystal: 30 },
  5:  { copies: 2, crystal: 50 },
  6:  { copies: 2, crystal: 70 },
  7:  { copies: 2, crystal: 100 },
  8:  { copies: 3, crystal: 140 },
  9:  { copies: 3, crystal: 200 },
  10: { copies: 1, crystal: 120, tstone: 10 },
  11: { copies: 1, crystal: 140, tstone: 20 },
  12: { copies: 2, crystal: 160, tstone: 30 },
  13: { copies: 2, crystal: 180, tstone: 40 },
  14: { copies: 3, crystal: 200, tstone: 60 },
};

// 패시브 해금 단계 (희귀 영웅은 더 빨리 해금)
export const PASSIVE_UNLOCK = { R: [2, 4, 99], SR: [4, 6, 8], SSR: [4, 6, 8] };

export const GEAR_SLOTS = {
  weapon: { key: 'weapon', name: '무기', icon: 'icons/gear_weapon', main: 'atk' },
  helmet: { key: 'helmet', name: '투구', icon: 'icons/gear_helmet', main: 'hp' },
  armor:  { key: 'armor',  name: '갑옷', icon: 'icons/gear_armor',  main: 'def' },
  boots:  { key: 'boots',  name: '신발', icon: 'icons/gear_boots',  main: 'haste' },
};
export const GEAR_QUALITY = [
  { name: '일반', color: '#9aa3ad' },
  { name: '고급', color: '#5fd068' },
  { name: '희귀', color: '#4aa8ff' },
  { name: '영웅', color: '#b46bff' },
  { name: '전설', color: '#ffb52e' },
  { name: '신화', color: '#ff4d5e' },
];
// 장비 품질별 주 능력치 % 보너스
export const GEAR_MAIN = {
  atk:   [0.05, 0.10, 0.16, 0.24, 0.34, 0.46],
  hp:    [0.06, 0.12, 0.19, 0.28, 0.39, 0.52],
  def:   [0.06, 0.12, 0.19, 0.28, 0.39, 0.52],
  haste: [0.02, 0.04, 0.06, 0.09, 0.12, 0.16],
};

export const RESOURCES = {
  gold:      { name: '골드',          icon: 'icons/gold' },
  gems:      { name: '별빛 보석',     icon: 'icons/gem' },
  exp:       { name: '영웅 경험치',   icon: 'icons/exp' },
  essence:   { name: '영혼 정수',     icon: 'icons/essence' },
  scroll:    { name: '별의 두루마리', icon: 'icons/scroll' },
  escroll:   { name: '원소 두루마리', icon: 'icons/escroll' },
  hearts:    { name: '우정 포인트',   icon: 'icons/heart' },
  nebula:    { name: '성운 카드',     icon: 'icons/nebula' },
  crystal:   { name: '원소 결정',     icon: 'icons/crystal' },
  tstone:    { name: '초월석',        icon: 'icons/tstone' },
  soulstone: { name: '전설 영혼석',   icon: 'icons/soulstone' },
  arenacoin: { name: '투기장 주화',   icon: 'icons/arenacoin' },
  labycoin:  { name: '미궁 주화',     icon: 'icons/labycoin' },
  raidcoin:  { name: '토벌 주화',     icon: 'icons/raidcoin' },
  enhance:   { name: '강화석',        icon: 'icons/enhance' },
  pexp:      { name: '계정 경험치',   icon: 'icons/pexp' },
};

export const BIOMES = [
  { key: 'grass',     name: '별빛 초원',   bg: 'bg/grass',     els: ['terra', 'gale'],    boss: 'minotaur' },
  { key: 'volcano',   name: '잿빛 화산',   bg: 'bg/volcano',   els: ['blaze'],            boss: 'wyvern' },
  { key: 'forest',    name: '바람의 숲',   bg: 'bg/forest',    els: ['gale'],             boss: 'griffin' },
  { key: 'desert',    name: '황금 협곡',   bg: 'bg/desert',    els: ['terra'],            boss: 'golem' },
  { key: 'ice',       name: '서리 해안',   bg: 'bg/ice',       els: ['tide'],             boss: 'kraken' },
  { key: 'void',      name: '공허의 균열', bg: 'bg/void',      els: ['void', 'blaze', 'tide'], boss: 'lich' },
  { key: 'celestial', name: '천상의 신전', bg: 'bg/celestial', els: ['radiant', 'gale', 'terra'], boss: 'colossus' },
];
export const STAGES_PER_CHAPTER = 10;
export const IDLE_MAX_HOURS = 12;

export const SERVERS = [
  { id: 'S1',  name: '별빛의 서막',   status: 2 },
  { id: 'S2',  name: '새벽의 맹세',   status: 2 },
  { id: 'S3',  name: '황혼의 성채',   status: 1 },
  { id: 'S4',  name: '은하의 노래',   status: 1 },
  { id: 'S5',  name: '불꽃의 왕관',   status: 2 },
  { id: 'S6',  name: '심해의 속삭임', status: 1 },
  { id: 'S7',  name: '폭풍의 날개',   status: 0 },
  { id: 'S8',  name: '대지의 심장',   status: 1 },
  { id: 'S9',  name: '광휘의 정원',   status: 0 },
  { id: 'S10', name: '공허의 문',     status: 0 },
  { id: 'S11', name: '천공의 탑',     status: 0 },
  { id: 'S12', name: '영원의 성좌',   status: 0, isNew: true },
];
export const SERVER_STATUS = [
  { name: '원활', color: '#4be37a' },
  { name: '혼잡', color: '#ffc63d' },
  { name: '포화', color: '#ff5a5a' },
];

// 기능 해금 (캠페인 스테이지 클리어 기준, stageIndex = 클리어한 스테이지 수)
export const UNLOCKS = {
  forge:     { stage: 3,  name: '대장간' },
  tower:     { stage: 5,  name: '시련의 탑' },
  bounty:    { stage: 7,  name: '현상금 게시판' },
  arena:     { stage: 10, name: '투기장' },
  labyrinth: { stage: 13, name: '별무리 미궁' },
  resonance: { stage: 16, name: '공명의 성배' },
  raid:      { stage: 20, name: '공허의 문 (토벌)' },
  shrine:    { stage: 4,  name: '영혼의 사당' },
};

export const NICK_A = ['용감한', '빛나는', '고요한', '날쌘', '푸른', '붉은', '은빛', '황금', '깊은', '조용한', '무적의', '전설의', '방랑하는', '졸린', '배고픈', '반짝이는'];
export const NICK_B = ['별지기', '모험가', '여행자', '기사', '마법사', '궁수', '수호자', '방랑자', '고양이', '용사', '탐험가', '현자', '사냥꾼', '음유시인'];

export const AI_NAMES = ['별을쫓는자', '새벽검', '하늘고래', '루나틱', '모카라떼', '철벽수호', '불꽃여우', '은하수', '바람개비', '용감한감자', '그림자춤', '천둥번개', '얼음공주', '심연의눈', '방치의신', '가챠중독', '황금손', '무과금전사', '레전드헌터', '초월각', '미궁탐험가', '탑의정복자', '파란장미', '흑요석', '세라핀', '나비효과', '수정구슬', '고독한늑대', '해적왕', '밤하늘'];
