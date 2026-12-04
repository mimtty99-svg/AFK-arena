// 퀘스트, 업적, 출석, 상점, 미궁 유물, 현상금 테이블

// 일일 퀘스트: ev = track() 이벤트 키
export const DAILY_QUESTS = [
  { id: 'd_login',  ev: 'login',   need: 1, pts: 10, name: '게임 접속하기',            reward: { gold: 20000 } },
  { id: 'd_idle',   ev: 'idle',    need: 2, pts: 10, name: '방치 보상 2회 수령',        reward: { exp: 20000 } },
  { id: 'd_fast',   ev: 'fast',    need: 1, pts: 10, name: '빠른 보상 1회 사용',        reward: { gems: 20 } },
  { id: 'd_win',    ev: 'battle',  need: 3, pts: 10, name: '캠페인/탑 전투 3회',        reward: { essence: 300 } },
  { id: 'd_summon', ev: 'summon',  need: 1, pts: 10, name: '영웅 소환 1회',            reward: { hearts: 20 } },
  { id: 'd_level',  ev: 'levelup', need: 3, pts: 10, name: '영웅 레벨업 3회',           reward: { gold: 30000 } },
  { id: 'd_arena',  ev: 'arena',   need: 2, pts: 10, name: '투기장 도전 2회',           reward: { arenacoin: 60 } },
  { id: 'd_hearts', ev: 'hearts',  need: 1, pts: 10, name: '친구에게 하트 보내기',      reward: { hearts: 20 } },
  { id: 'd_bounty', ev: 'bounty',  need: 2, pts: 10, name: '현상금 의뢰 2회 파견',      reward: { gold: 30000 } },
  { id: 'd_forge',  ev: 'forge',   need: 1, pts: 10, name: '대장간 이용 1회 (합성/강화)', reward: { enhance: 10 } },
];
export const DAILY_CHESTS = [
  { pts: 20, reward: { gold: 50000 } },
  { pts: 40, reward: { gems: 50, exp: 30000 } },
  { pts: 60, reward: { essence: 500, crystal: 10 } },
  { pts: 80, reward: { gems: 100, escroll: 1 } },
  { pts: 100, reward: { scroll: 1, gems: 100 } },
];
export const WEEKLY_QUESTS = [
  { id: 'w_login',  ev: 'login',   need: 5,  pts: 20, name: '5일 접속하기',          reward: { gems: 200 } },
  { id: 'w_battle', ev: 'battle',  need: 30, pts: 20, name: '전투 30회 진행',         reward: { essence: 2000 } },
  { id: 'w_summon', ev: 'summon',  need: 20, pts: 20, name: '영웅 소환 20회',         reward: { scroll: 2 } },
  { id: 'w_arena',  ev: 'arena',   need: 10, pts: 20, name: '투기장 도전 10회',       reward: { arenacoin: 300 } },
  { id: 'w_laby',   ev: 'laby',    need: 1,  pts: 20, name: '별무리 미궁 1회 정복',    reward: { labycoin: 600 } },
  { id: 'w_raid',   ev: 'raid',    need: 5,  pts: 20, name: '공허의 문 토벌 5회',     reward: { raidcoin: 300 } },
  { id: 'w_tower',  ev: 'tower',   need: 5,  pts: 20, name: '시련의 탑 5층 돌파',     reward: { tstone: 5 } },
  { id: 'w_ascend', ev: 'ascend',  need: 2,  pts: 20, name: '영웅 승급 2회',          reward: { crystal: 50 } },
];
export const WEEKLY_CHESTS = [
  { pts: 40, reward: { gold: 300000 } },
  { pts: 80, reward: { gems: 300 } },
  { pts: 120, reward: { scroll: 3, crystal: 60 } },
  { pts: 160, reward: { soulstone: 1, gems: 300 } },
];

// 업적: 단계형 (fn: 현재 값)
export const ACHIEVEMENTS = [
  { id: 'a_stage',  name: '끝없는 원정',     desc: '캠페인 스테이지 {n} 클리어', val: (S) => S.campaign.cleared,            steps: [10, 30, 60, 100, 150, 200, 300, 400, 500, 700, 1000], reward: (i) => ({ gems: 100 + i * 50 }) },
  { id: 'a_tower',  name: '탑의 정복자',     desc: '시련의 탑 {n}층 돌파',      val: (S) => S.tower.floor - 1,               steps: [10, 25, 50, 100, 150, 200, 300, 500], reward: (i) => ({ gems: 120 + i * 60, tstone: 3 + i }) },
  { id: 'a_heroes', name: '영웅 수집가',     desc: '영웅 {n}명 보유',          val: (S) => Object.keys(S.heroes).length,     steps: [10, 20, 30, 40, 50, 60], reward: (i) => ({ gems: 150 + i * 50 }) },
  { id: 'a_summon', name: '별을 부르는 자',   desc: '영웅 {n}회 소환',          val: (S) => S.stats.summons,                  steps: [10, 50, 100, 300, 500, 1000, 2000], reward: (i) => ({ scroll: 1 + Math.floor(i / 2) }) },
  { id: 'a_level',  name: '성장의 기록',     desc: '최고 영웅 레벨 {n} 달성',   val: (S) => Math.max(0, ...Object.values(S.heroes).map(h => h.level)), steps: [20, 40, 60, 80, 100, 140, 180, 220, 260, 300], reward: (i) => ({ gold: 100000 * (i + 1), essence: 500 * (i + 1) }) },
  { id: 'a_ascend', name: '한계 돌파',       desc: '승급 {n}회',               val: (S) => S.stats.ascends,                  steps: [1, 5, 15, 30, 60, 100], reward: (i) => ({ crystal: 30 + 20 * i }) },
  { id: 'a_arena',  name: '투기장의 별',     desc: '투기장 {n}승',             val: (S) => S.stats.arenaWins,                steps: [5, 20, 50, 100, 250, 500], reward: (i) => ({ arenacoin: 200 + 150 * i }) },
  { id: 'a_raid',   name: '공허 토벌대',     desc: '토벌 누적 피해 {n}',        val: (S) => S.stats.raidDmg,                  steps: [1e5, 1e6, 1e7, 1e8, 1e9, 1e10], reward: (i) => ({ raidcoin: 200 + 200 * i }), big: true },
  { id: 'a_plevel', name: '별지기의 길',     desc: '계정 레벨 {n} 달성',        val: (S) => S.player.level,                   steps: [5, 10, 20, 30, 50, 75, 100], reward: (i) => ({ gems: 200 + 100 * i }) },
];

// 출석 보상 (7일 주기)
export const LOGIN_REWARDS = [
  { gems: 100, gold: 50000 },
  { scroll: 1, exp: 50000 },
  { essence: 1000, crystal: 20 },
  { gems: 200, enhance: 20 },
  { escroll: 2, gold: 150000 },
  { scroll: 2, tstone: 5 },
  { soulstone: 2, gems: 300, scroll: 3 },
];

// 상점
export const SHOP_POOLS = {
  general: [
    { item: { exp: 50000 }, price: { gold: 60000 }, w: 3 },
    { item: { essence: 500 }, price: { gems: 100 }, w: 3 },
    { item: { essence: 1000 }, price: { gold: 150000 }, w: 2 },
    { item: { scroll: 1 }, price: { gems: 220 }, w: 2, disc: '-10%' },
    { item: { escroll: 1 }, price: { gems: 180 }, w: 2 },
    { item: { crystal: 20 }, price: { gems: 150 }, w: 2 },
    { item: { enhance: 20 }, price: { gold: 80000 }, w: 3 },
    { item: { hearts: 100 }, price: { gold: 50000 }, w: 2 },
    { item: { gear: 'rand3' }, price: { gold: 120000 }, w: 3 },
    { item: { gear: 'rand4' }, price: { gems: 300 }, w: 1 },
    { item: { hero: 'R' }, price: { gold: 90000 }, w: 2 },
    { item: { hero: 'SR' }, price: { gems: 260 }, w: 1 },
    { item: { tstone: 3 }, price: { gems: 240 }, w: 1 },
  ],
  arena: [
    { item: { scroll: 1 }, price: { arenacoin: 400 } },
    { item: { soulstone: 1 }, price: { arenacoin: 1500 } },
    { item: { crystal: 30 }, price: { arenacoin: 300 } },
    { item: { tstone: 5 }, price: { arenacoin: 800 } },
    { item: { gems: 150 }, price: { arenacoin: 500 } },
    { item: { gear: 'rand4' }, price: { arenacoin: 1200 } },
  ],
  laby: [
    { item: { hero: 'SSR' }, price: { labycoin: 4000 } },
    { item: { soulstone: 1 }, price: { labycoin: 1200 } },
    { item: { crystal: 40 }, price: { labycoin: 400 } },
    { item: { essence: 3000 }, price: { labycoin: 600 } },
    { item: { escroll: 2 }, price: { labycoin: 700 } },
    { item: { gear: 'rand4' }, price: { labycoin: 1000 } },
  ],
  raid: [
    { item: { tstone: 10 }, price: { raidcoin: 600 } },
    { item: { soulstone: 1 }, price: { raidcoin: 1000 } },
    { item: { gear: 'rand5' }, price: { raidcoin: 3000 } },
    { item: { nebula: 1 }, price: { raidcoin: 800 } },
    { item: { crystal: 50 }, price: { raidcoin: 500 } },
    { item: { enhance: 50 }, price: { raidcoin: 300 } },
  ],
};

// 미궁 유물
export const RELICS = [
  { id: 'r_atk1',  name: '불씨의 반지',   desc: '공격력 +12%',            stat: { atk: 0.12 }, tier: 1 },
  { id: 'r_hp1',   name: '이끼 낀 방패',   desc: '체력 +15%',              stat: { hp: 0.15 }, tier: 1 },
  { id: 'r_def1',  name: '단단한 껍질',   desc: '방어력 +18%',            stat: { def: 0.18 }, tier: 1 },
  { id: 'r_crit1', name: '매의 깃털',     desc: '치명타 확률 +10%',        stat: { crit: 0.10 }, tier: 1 },
  { id: 'r_spd1',  name: '바람 방울',     desc: '공격 속도 +12%',          stat: { haste: 0.12 }, tier: 1 },
  { id: 'r_ls1',   name: '흡혈 송곳니',   desc: '피해 흡혈 +8%',           stat: { lifesteal: 0.08 }, tier: 1 },
  { id: 'r_atk2',  name: '용의 심장석',   desc: '공격력 +25%',            stat: { atk: 0.25 }, tier: 2 },
  { id: 'r_hp2',   name: '세계수의 잎',   desc: '체력 +30%',              stat: { hp: 0.30 }, tier: 2 },
  { id: 'r_cd2',   name: '별똥별 파편',   desc: '치명타 피해 +40%',        stat: { critDmg: 0.40 }, tier: 2 },
  { id: 'r_red2',  name: '수호의 문장',   desc: '받는 피해 -12%',          stat: { dmgRed: 0.12 }, tier: 2 },
  { id: 'r_dodge2',name: '그림자 망토',   desc: '회피 +12%',              stat: { dodge: 0.12 }, tier: 2 },
  { id: 'r_all3',  name: '아스테리아의 조각', desc: '공격력·체력·방어력 +20%', stat: { atk: 0.2, hp: 0.2, def: 0.2 }, tier: 3 },
  { id: 'r_spd3',  name: '시간의 모래시계', desc: '공격 속도 +25%, 치명타 +10%', stat: { haste: 0.25, crit: 0.1 }, tier: 3 },
];

// 현상금 의뢰 템플릿
export const BOUNTY_NAMES = [
  '마을 우물의 슬라임 퇴치', '잃어버린 상단 호위', '고대 유적 지도 회수', '화산 지대 광석 채집', '서리 해안 등대 수리',
  '바람의 숲 약초 채집', '황금 협곡 도적단 소탕', '공허 균열 정찰', '천상의 신전 순례 호위', '심해 진주 인양',
  '거대 멧돼지 사냥', '왕실 서신 전달', '떠돌이 골렘 봉인', '별빛 꽃 개화 관측', '용의 둥지 탐사',
];
export const BOUNTY_GRADES = [
  { stars: 1, name: '일반', color: '#9aa3ad', dur: 1800, count: 1, reward: { gold: 30000 }, w: 30 },
  { stars: 2, name: '고급', color: '#5fd068', dur: 3600, count: 2, reward: { exp: 60000 }, w: 26 },
  { stars: 3, name: '희귀', color: '#4aa8ff', dur: 7200, count: 2, reward: { essence: 800 }, w: 20 },
  { stars: 4, name: '영웅', color: '#b46bff', dur: 14400, count: 3, reward: { gems: 120 }, w: 12 },
  { stars: 5, name: '전설', color: '#ffb52e', dur: 28800, count: 4, reward: { scroll: 1 }, w: 7 },
  { stars: 6, name: '신화', color: '#ff4d5e', dur: 28800, count: 5, reward: { soulstone: 1, gems: 100 }, w: 2 },
];
