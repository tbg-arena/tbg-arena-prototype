// 마이룸 꾸미기 상품 (옷과 같은 코인으로 산다 · 꾸미기 전용이라 경기에 영향 없음) — 종류마다 완성품을 통째로 바꿔 끼운다
//   kind: 'theme' 배경 테마(벽 · 바닥 · 매트 · 포스터 한 세트) | 'cabinet' 장식장(트로피 진열장) | 'bag' 샌드백
//   basic: 처음부터 누구나 가짐 / require: 구매 조건 (lib/shop/items.js REQUIRE_LABEL 과 같은 이름 + trophies = 대회 트로피 개수)
//   godOnly: 신 등급 회원만 보고 가질 수 있음 (가격 0 이면 신 등급 회원은 처음부터 가짐)
//   art: 그림 설정 — public/js/features/room/art.js 가 그린다 (renderRoom · renderCabinet · renderBag, 설정 항목은 그 파일 참고)
const KINDS = [['theme', '배경'], ['cabinet', '장식장'], ['bag', '샌드백']];

// 배경 테마 art: style 'concrete' | 'brick' | 'night' | 'roof' | 'champion' + 색 wall(뒷벽 · 옥상 난간) · left(왼쪽 벽) · trim(몰딩 · 거는 판) · floor · mat · accent(포스터 · 사인 · 매트 포인트)
const THEMES = [
  { id: 'theme-basic', name: '콘크리트 체육관', desc: '그을린 블록 벽과 복싱 포스터, 차콜 매트', price: 0, basic: true,
    art: { style: 'concrete' } },
  { id: 'theme-red-brick', name: '올드스쿨 레드 브릭', desc: '붉은 벽돌, 아치형 채광창, 낡은 나무 마루', price: 100,
    art: { style: 'brick', wall: '#794d43', left: '#543931', trim: '#b2795a', floor: '#8a7160', mat: '#5e504a', accent: '#d3a478' } },
  { id: 'theme-night', name: '심야 체육관', desc: '청록 네온과 철제 패널, 푸른 고무 매트', price: 160,
    art: { style: 'night', wall: '#354a50', left: '#233136', trim: '#607b7e', floor: '#526366', mat: '#435757', accent: '#9be9d7' } },
  { id: 'theme-rooftop', name: '새벽 옥상', desc: '해 뜨는 스카이라인과 출입 철망, 빗물 자국이 남은 옥상', price: 190,
    art: { style: 'roof', wall: '#656365', left: '#49484e', trim: '#a79a90', floor: '#777c79', mat: '#5d6868', accent: '#d18b72' } },
  { id: 'theme-champion', name: '챔피언 라커룸', desc: '세로 목재 패널, 샴페인색 월계수, 테라조 바닥 — 대회에 나가 본 사람만', price: 240, require: { trophies: 1 },
    art: { style: 'champion', wall: '#656457', left: '#494b42', trim: '#ad985e', floor: '#8e8c7a', mat: '#5b5d51', accent: '#d6bc76' } },
];
// 장식장 art: style 'wood' | 'steel' | 'locker' | 'glass' + 색 frame(틀) · edge(선반 끝 · 모서리) · well(칸 안쪽) · trim(볼트 · 통풍구 · 유리 테두리)
const CABINETS = [
  { id: 'cabinet-basic', name: '원목 장식장', desc: '따뜻한 목재 틀과 짙은 칸 안쪽', price: 0, basic: true,
    art: { style: 'wood' } },
  { id: 'cabinet-steel', name: '블랙 스틸 랙', desc: '볼트가 드러난 무광 각관과 폭이 넓은 선반', price: 80,
    art: { style: 'steel', frame: '#373b40', edge: '#747c80', well: '#3e4144', trim: '#969d9d' } },
  { id: 'cabinet-locker', name: '빈티지 철제 사물함', desc: '크림 철판의 통풍구와 올리브색 안감', price: 125,
    art: { style: 'locker', frame: '#ada58c', edge: '#d5cbb0', well: '#484b41', trim: '#737760' } },
  { id: 'cabinet-brass', name: '금테 유리 장식장', desc: '얇은 황동 테두리, 유리 모서리 반사, 어두운 녹색 안감', price: 180,
    art: { style: 'glass', frame: '#65553c', edge: '#bc9b61', well: '#343e3b', trim: '#dfc884' } },
];

// 샌드백 art: body 몸통 색 · band 위아래 띠 색 · surface 'leather' | 'canvas'
//   stitch? 이중 봉제선 색 · tape? 아래쪽 테이프 색 · mark? 'ring'(사각 링) | 'champion'(챔피언 심볼) · ink? 심볼 색
const BAGS = [
  { id: 'bag-basic-charcoal', name: '기본 차콜', desc: '차콜 가죽과 짙은 띠', price: 0, basic: true,
    art: { body: '#4c5051', band: '#2c3031', surface: 'leather' } },
  { id: 'bag-basic-brick', name: '기본 벽돌', desc: '벽돌색 가죽과 차콜 띠', price: 0, basic: true,
    art: { body: '#9d3746', band: '#2c262c', surface: 'leather' } },
  { id: 'bag-dawn-canvas', name: '새벽 캔버스', desc: '회백색 캔버스와 회색 띠', price: 80,
    art: { body: '#9e9a88', band: '#41474a', surface: 'canvas' } },
  { id: 'bag-double-stitch', name: '더블 스티치', desc: '밤색 가죽에 미색 이중 봉제', price: 100,
    art: { body: '#754a3c', band: '#463034', surface: 'leather', stitch: '#c2a388' } },
  { id: 'bag-tape-repair', name: '테이프 리페어', desc: '올리브 캔버스에 테이프 두 줄 — 오래 친 흔적', price: 120,
    art: { body: '#686e52', band: '#373d35', surface: 'canvas', tape: '#a8a38d' } },
  { id: 'bag-corner-stamp', name: '코너 스탬프', desc: '검붉은 가죽에 사각 링 스탬프', price: 150,
    art: { body: '#6c303b', band: '#301d25', surface: 'leather', mark: 'ring', ink: '#d9baa3' } },
  { id: 'bag-champion-gold', name: '챔피언 골드', desc: '검정 가죽, 금색 띠와 챔피언 심볼', price: 250, require: { wins: 10 },
    art: { body: '#343237', band: '#c69942', surface: 'leather', mark: 'champion', ink: '#d9ae49' } },
  { id: 'bag-hermit', name: '은둔 고수의 샌드백', desc: '로고 하나 없는 올블랙 가죽. 고수는 샌드백도 말이 없다', price: 0, godOnly: true,
    art: { body: '#2b2c30', band: '#1d1e22', surface: 'leather' } },
];

const ITEMS = [
  ...THEMES.map((it) => ({ ...it, kind: 'theme' })),
  ...CABINETS.map((it) => ({ ...it, kind: 'cabinet' })),
  ...BAGS.map((it) => ({ ...it, kind: 'bag' })),
];
// 아무것도 안 고른 방
const DEFAULT_DECOR = { theme: 'theme-basic', cabinet: 'cabinet-basic', bag: 'bag-basic-charcoal' };

module.exports = { KINDS, ITEMS, DEFAULT_DECOR };
