// 마이룸 도트 그림 (240×200 방 · 장식장 · 트로피 · 샌드백 · 가구) — 순수 함수: 설정을 받아 RGBA 버퍼를 돌려준다 (DOM 없음 — Node 로도 미리보기를 만들 수 있게). 합성 · 움직임은 scene.js
//   renderRoom(테마) · renderCabinet(장식장) · renderTrophy · renderBag(art, 흔들림) · renderFurniture(art, 누름, 방향)
//   자리 계산도 여기 한 곳: fitSpot(바닥 안으로) · isFree(겹침) · nearestSpot(빈자리) · arrange(방 전체)
export const RW = 240, RH = 200;

// 방 뼈대: 왼쪽 벽 L~B (가로줄이 모두 2/3 기울기) · 뒷벽 B~R, T~W · 바닥 W~F (오른쪽 앞은 CX,F ~ R,CY 로 비스듬히 잘림)
export const G = { L: 5, B: 41, R: 234, T: 10, W: 112, F: 194, CX: 198, CY: 170 };
const FLOOR = [[G.L, G.W + 24], [G.B, G.W], [G.R, G.W], [G.R, G.CY], [G.CX, G.F], [G.L, G.F]];
export const floorPath = FLOOR;
const leftAt = (y) => Math.max(G.L, G.B - (y - G.W) * 1.5);                                  // 바닥 줄 y 의 왼쪽 끝
const rightAt = (y) => (y <= G.CY ? G.R : G.R - (y - G.CY) * (G.R - G.CX) / (G.F - G.CY));   // 오른쪽 끝

// 장식장 칸 (renderCabinet 안 좌표 — 방에 놓일 땐 cabinetAt 만큼 옮김) · 포스터 자리
export const LAYOUT = {
  shelf: [
    { x: 47, y: 23, w: 20, h: 23 },
    { x: 69, y: 23, w: 20, h: 23 },
    { x: 91, y: 23, w: 20, h: 23 },
    { x: 47, y: 49, w: 20, h: 23 },
    { x: 69, y: 49, w: 20, h: 23 },
    { x: 91, y: 49, w: 20, h: 23 },
  ],
  poster: { x: 14, y: 44, w: 18, h: 37 },
};

const OUTLINE = '#0b0b0b';
const rgb = (hex) => {
  const packed = Number.parseInt(hex.slice(1), 16);
  return [(packed >> 16) & 255, (packed >> 8) & 255, packed & 255];
};
const hexOf = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
const shade = (color, offset) =>
  rgb(color).map((channel) => Math.max(0, Math.min(255, channel + offset)));

function surface(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  function fill(x, y, width, height, color) {
    const [r, g, b] = typeof color === 'string' ? rgb(color) : color;
    for (let row = Math.max(0, y); row < Math.min(h, y + height); row++) {
      for (let col = Math.max(0, x); col < Math.min(w, x + width); col++) {
        const offset = (row * w + col) * 4;
        data[offset] = r;
        data[offset + 1] = g;
        data[offset + 2] = b;
        data[offset + 3] = 255;
      }
    }
  }
  const dot = (x, y, color) => fill(x, y, 1, 1, color);

  function polygon(points, color) {
    const ys = points.map(([, y]) => y);
    for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
      const edges = [];
      const scan = y + 0.5;
      points.forEach(([x1, y1], i) => {
        const [x2, y2] = points[(i + 1) % points.length];
        if (scan >= Math.min(y1, y2) && scan < Math.max(y1, y2)) {
          edges.push(x1 + (scan - y1) * (x2 - x1) / (y2 - y1));
        }
      });
      edges.sort((a, b) => a - b);
      for (let i = 0; i < edges.length; i += 2) {
        const from = Math.ceil(edges[i] - 0.5), to = Math.ceil(edges[i + 1] - 0.5);
        fill(from, y, to - from, 1, color);
      }
    }
  }
  return { w, h, data, fill, dot, polygon };
}

function drawCabinet({ fill, dot }) {
  fill(44, 22, 73, 57, '#242727');
  fill(45, 24, 72, 54, '#202325');
  fill(43, 19, 72, 57, '#181819');
  fill(44, 20, 70, 55, '#60483e');
  fill(44, 20, 70, 1, '#927263');
  fill(44, 21, 1, 53, '#886759');
  fill(113, 21, 1, 53, '#412f2c');

  for (const { x, y, w, h } of LAYOUT.shelf) {
    fill(x, y, w, h, '#242427');
    fill(x + 1, y + 2, w - 2, h - 5, '#333134');
    fill(x + 2, y + 2, w - 4, 5, '#2c2b2e');
    fill(x + 1, y + h - 3, w - 1, 3, '#29272a');
    fill(x, y + h, w, 1, '#a17b63');
    fill(x, y + h + 1, w, 1, '#4c3630');
  }
  fill(43, 74, 72, 1, '#765747');
  fill(44, 75, 70, 1, '#352a29');
  for (const x of [45, 112]) {
    dot(x, 22, '#b08c76');
    dot(x, 73, '#967867');
  }
}

// 배경 테마 · 장식장 상품 목록 · 가격은 서버 lib/room/items.js (art 설정을 renderRoom · renderCabinet 에 넘긴다)
// 테마 art: style concrete | brick | night | roof | champion + wall · left · trim · floor · mat · accent (색)
// 장식장 art: style wood | steel | locker | glass + frame · edge · well · trim (색). 빈 설정이면 기본(콘크리트 · 원목)
const DEFAULT_THEME = { style: 'concrete' };
const DEFAULT_CABINET = { style: 'wood' };

const CABINET_BOUNDS = { x: 43, y: 19, w: 74, h: 60 };
export const CABINET_ORIGIN = CABINET_BOUNDS; // LAYOUT.shelf 좌표의 원점

export function renderCabinet(cabArt = DEFAULT_CABINET) {
  const { x, y, w, h } = CABINET_BOUNDS;
  const cabinet = surface(w, h);
  const rect = (left, top, width, height, color) =>
    cabinet.fill(left - x, top - y, width, height, color);
  const dot = (left, top, color) => rect(left, top, 1, 1, color);
  if (!cabArt.style || cabArt.style === 'wood') {
    drawCabinet({ fill: rect, dot });
    return { x, y, w, h, data: cabinet.data };
  }

  const { style, frame, edge, well, trim } = cabArt;
  rect(45, 22, 72, 57, '#242629');
  rect(43, 19, 73, 57, '#222325');
  rect(44, 20, 71, 55, frame);
  rect(44, 20, 71, 1, edge);
  rect(44, 21, 1, 53, edge);
  rect(113, 21, 2, 54, shade(frame, -23));
  rect(45, 73, 68, 2, edge);

  for (const slot of LAYOUT.shelf) {
    const { x: left, y: top, w: width, h: height } = slot;
    rect(left, top, width, height, shade(well, -15));
    rect(left + 1, top + 2, width - 2, height - 3, well);
    rect(left + 3, top + 3, width - 6, 4, shade(well, 4));
    rect(left, top + height, width, 1, edge);
    rect(left, top + height + 1, width, 1, shade(frame, -13));

    if (style === 'steel') {
      rect(left - 1, top, 1, height, '#515659');
      rect(left + 1, top + height + 1, width - 2, 1, '#777b79');
      dot(left - 1, top + 1, trim);
      dot(left - 1, top + height - 2, trim);
    } else if (style === 'locker') {
      rect(left + 3, top + 1, 14, 2, trim);
      for (let n = 4; n <= 14; n += 5) rect(left + n, top + 2, 3, 1, '#484941');
      rect(left + 17, top + 10, 2, 4, shade(trim, 22));
      dot(left + 18, top + 12, '#333831');
    } else if (style === 'glass') {
      rect(left, top, width, 1, trim);
      rect(left, top + 1, 1, height - 1, edge);
      rect(left + 2, top + 3, 1, 5, '#697872');
      rect(left + 3, top + 2, 4, 1, '#7e8c81');
      dot(left + 2, top + 9, '#58665f');
      dot(left + width - 2, top + height - 2, trim);
    }
  }
  if (style === 'steel') {
    rect(43, 19, 3, 57, '#26282b');
    rect(112, 19, 4, 57, '#26282b');
    for (const col of [44, 113]) {
      for (const row of [22, 46, 72]) dot(col, row, trim);
    }
    rect(45, 74, 68, 2, '#2b2f33');
  } else if (style === 'locker') {
    rect(44, 74, 70, 1, '#7a7865');
    rect(46, 76, 5, 2, '#4c4b42');
    rect(107, 76, 5, 2, '#4c4b42');
  } else if (style === 'glass') {
    rect(45, 21, 67, 1, trim);
    rect(45, 74, 67, 1, trim);
    dot(44, 21, '#eee0ad');
    dot(113, 21, '#eee0ad');
  }
  return { x, y, w, h, data: cabinet.data };
}

// 옥상에선 걸 벽이 없어서 장식장 뒤에 세우는 받침: 지붕틀에서 바닥까지 내려온 기둥 둘 + 골함석 판. 장식장 왼쪽 끝 - ox 에 놓음 (장식장을 따라 움직임)
export function renderStand() {
  const ox = 5, top = G.T + 6, w = CABINET_BOUNDS.w + 9, h = G.W - top + 2, { fill, data } = surface(w, h), panel = h - 24;
  fill(0, 4, w, panel, OUTLINE); fill(1, 5, w - 2, panel - 2, '#6d6668');
  for (let x = 2; x < w - 2; x += 4) { fill(x, 5, 1, panel - 2, '#827a79'); fill(x + 2, 5, 1, panel - 2, '#585256'); }
  fill(1, 5, w - 2, 1, '#a79a90');
  for (const x of [8, w - 13]) {
    fill(x - 1, 0, 6, h, OUTLINE); fill(x, 0, 4, h, '#3a3e42'); fill(x, 0, 1, h, '#74787a');
    fill(x - 4, h - 3, 12, 3, OUTLINE); fill(x - 3, h - 3, 10, 2, '#565b5e'); // 바닥판
  }
  return { ox, top, w, h, data };
}

// ── 배경 (테마 6종 공용 뼈대 + 테마별 무늬)
// 왼쪽 벽의 가로줄: 뒷벽 높이 y 에서 시작해 앞으로 오며 내려옴
const leftLine = ({ polygon }, y, t, color) => polygon([[G.L, y + 24], [G.B, y], [G.B, y + t], [G.L, y + 24 + t]], color);

function drawWalls(s, art) {
  const { fill, polygon } = s, { wall, left, trim, style } = art, W = G.R - G.B;
  leftLine(s, G.T, G.W - G.T, left);
  fill(G.B, G.T, W, G.W - G.T, wall);
  if (style === 'concrete') {
    polygon([[112, 14], [214, 14], [204, 107], [128, 107]], shade(wall, 4)); // 위에서 떨어지는 빛
    polygon([[132, 14], [196, 14], [188, 107], [144, 107]], shade(wall, 8));
    for (let y = 24, n = 0; y < 106; y += 9, n++) {
      fill(G.B + 2, y, W - 3, 1, shade(wall, -8));
      for (let x = n % 2 ? 52 : 64; x < G.R - 1; x += 24) fill(x, y + 1, 1, 8, shade(wall, -7));
      leftLine(s, y, 1, shade(left, -5));
    }
  } else if (style === 'brick') {
    for (let y = 22, n = 0; y < 106; y += 7, n++) {
      fill(G.B + 2, y, W - 4, 1, '#594038');
      for (let x = n % 2 ? 48 : 58; x < G.R - 4; x += 20) {
        fill(x, y + 1, 1, 6, '#604238');
        fill(x + 1, y + 1, Math.min(17, G.R - 3 - x), 1, '#87574a');
      }
      if (n % 2 === 0) leftLine(s, y, 1, '#42322e');
    }
  } else if (style === 'night') {
    fill(G.B + 2, 78, W - 4, 24, '#465b60');
    for (const y of [45, 77, 101]) fill(G.B + 2, y, W - 4, 1, '#283b40');
    for (let x = 50; x < G.R; x += 32) { fill(x, 14, 1, 88, '#283d42'); fill(x + 1, 14, 1, 88, '#40595e'); }
    leftLine(s, 77, 2, '#496166');
  } else if (style === 'cyber') { // 금속 판벽: 이음매 · 나사 · 아래 배선 띠
    for (let x = 60; x < G.R; x += 36) { fill(x, 14, 1, 92, '#171430'); fill(x + 1, 14, 1, 92, '#332d56'); for (const y of [20, 80]) fill(x + 4, y, 1, 1, '#4b4378'); }
    fill(G.B + 2, 84, W - 4, 20, '#1b1832'); fill(G.B + 2, 84, W - 4, 1, trim); leftLine(s, 84, 20, '#141128'); leftLine(s, 84, 1, trim);
    leftLine(s, 48, 1, '#120f24');
  } else {
    for (let x = G.B + 4; x < G.R - 2; x += 5) { fill(x, 14, 1, 74, '#4d4d43'); fill(x + 1, 14, 1, 74, '#777365'); }
    fill(G.B + 2, 88, W - 4, 19, '#77776b');
    fill(G.B + 2, 87, W - 4, 1, trim);
    leftLine(s, 88, 19, '#626457'); leftLine(s, 87, 1, trim);
  }
  fill(G.B, G.T + 4, 2, G.W - G.T - 4, shade(left, -8)); // 모서리 그늘
  fill(G.R - 2, G.T + 3, 2, G.W - G.T - 3, shade(wall, -20));
  fill(G.B, G.T, W, 4, trim); leftLine(s, G.T, 4, trim);  // 위 몰딩
  fill(G.B, 106, W, 6, shade(left, -6)); fill(G.B, 106, W, 1, shade(trim, -10)); // 걸레받이
  leftLine(s, 106, 6, shade(left, -14)); leftLine(s, 106, 1, shade(left, 16));
}

// far = 장식장 반대편으로 옮겨 그리는 붓 (해 · 물탱크 · 안테나 · 새)
function drawRooftop(s, far, { wall, left, trim }) {
  const { fill, polygon, dot } = s, W = G.R - G.B;
  ['#69596e', '#7f6171', '#996c79', '#b57d80', '#c98c82', '#dfa38b', '#e6ad90', '#e4b196', '#d5a795', '#bb9389', '#a38483']
    .forEach((color, i) => fill(G.B, G.T + i * 7, W, 7, color));
  far.polygon([[160, 36], [174, 36], [182, 44], [182, 58], [174, 66], [160, 66], [152, 58], [152, 44]], '#f4c298'); far.polygon([[161, 39], [173, 39], [179, 45], [179, 57], [173, 63], [161, 63], [155, 57], [155, 45]], '#fad7ae'); // 떠오르는 해
  fill(124, 51, 34, 2, '#d5a398'); fill(160, 27, 34, 2, '#b68a90'); fill(134, 35, 24, 1, '#cf9b93'); fill(54, 33, 40, 2, '#a5727c');
  for (const [x, y, w] of [[43, 66, 14], [58, 58, 9], [68, 70, 12], [82, 61, 10], [94, 68, 12], [108, 57, 9], [118, 64, 13],
    [133, 55, 9], [143, 66, 12], [157, 70, 9], [167, 68, 10], [179, 58, 10], [190, 66, 12], [203, 54, 10], [214, 63, 9], [222, 60, 11]]) {
    fill(x, y, w, 86 - y, '#615c68');
    dot(x + 2, y + 6, '#b19b8a'); dot(x + w - 3, y + 9, '#98847a'); dot(x + 4, y + 13, '#98847a');
  }
  for (const x of [139, 144]) far.fill(x, 48, 1, 20, '#4d4957'); far.fill(138, 41, 8, 7, '#4d4957'); far.polygon([[137, 41], [142, 37], [147, 41]], '#4d4957'); // 물탱크 · 안테나 · 새
  far.fill(208, 40, 1, 28, '#4d4957'); far.fill(206, 44, 5, 1, '#4d4957'); far.dot(208, 39, '#b51d38');
  for (const [x, y] of [[196, 34], [203, 30], [148, 31]]) { far.dot(x, y, '#5a4f63'); far.dot(x + 1, y + 1, '#5a4f63'); far.dot(x + 2, y, '#5a4f63'); }
  leftLine(s, G.T + 6, G.W - G.T - 6, left);
  for (let y = 28; y <= 84; y += 8) leftLine(s, y, 1, '#5a555d');       // 철망
  for (const x of [8, 15, 22, 29, 36]) fill(x, Math.round(16 + (G.B - x) * 2 / 3), 1, 72, '#686269');
  leftLine(s, 86, 26, '#6f6867'); leftLine(s, 86, 2, trim);
  fill(G.B, G.T, 2, G.W - G.T, '#47454d');
  fill(G.B, 84, W, 28, wall); fill(G.B, 84, W, 2, trim);                 // 난간
  fill(G.B, 105, W, 1, '#817776'); fill(G.B, 108, W, 4, '#514d52');
  for (let x = 52; x < G.R; x += 30) fill(x, 87, 1, 18, '#58555b');
  // 철골 지붕틀: 뒤 가로보 · 양끝 기둥 · 왼쪽 난간 위 보 — 장식장 받침(renderStand)과 샌드백 체인이 걸리는 곳
  fill(G.B, G.T, W, 7, '#2f3236'); fill(G.B, G.T, W, 1, '#7d7f80'); fill(G.B, G.T + 5, W, 1, '#1d2023');
  for (let x = G.B + 8; x < G.R; x += 16) dot(x, G.T + 3, '#8b8d8c');
  leftLine(s, G.T, 6, '#26292c'); leftLine(s, G.T, 1, '#63666a');
  fill(G.R - 5, G.T, 5, G.W - G.T, '#2f3236'); fill(G.R - 5, G.T, 1, G.W - G.T, '#63666a');
  fill(0, 0, RW, 5, '#2f3236'); fill(0, 0, RW, 1, '#7d7f80'); fill(0, 4, RW, 1, '#1d2023'); // 샌드백이 걸리는 앞 가로보
}

const mixColor = (a, b) => { const p = rgb(a), q = rgb(b); return p.map((v, i) => Math.round(v * 0.72 + q[i] * 0.28) - 8); }; // 매트 테두리: 매트에 포인트 색을 조금

function drawFloor({ fill, polygon, dot }, art) {
  const { floor, mat, accent, style } = art;
  polygon(FLOOR, floor);
  for (let y = style === 'brick' ? 119 : 124, n = 0; y < G.F - 2; y += style === 'brick' ? 8 : 14, n++) { // 마루 · 줄눈
    const x0 = Math.ceil(leftAt(y)), x1 = Math.floor(rightAt(y));
    fill(x0, y, x1 - x0, 1, shade(floor, -12));
    if (style === 'brick' || style === 'roof') for (let x = 24 + (n % 2) * 17; x < x1 - 4; x += 36) if (x > x0 + 12) for (let k = 0; k < 6; k++) dot(x - Math.round(k * 1.5), y - 6 + k, shade(floor, -10));
  }
  for (const [i, x, y] of [[0, 46, 120], [1, 30, 141], [2, 14, 158], [3, 44, 187], [4, 70, 117], [5, 160, 118], [6, 24, 176], [7, 205, 120], [8, 120, 188]]) {
    fill(x, y, style === 'brick' ? 7 : 4, 1, shade(floor, i % 2 ? -10 : 14)); dot(x + 5, y + 2, shade(floor, 9)); // 긁힌 자국
  }
  if (style === 'champion') for (let n = 0; n < 260; n++) { const y = 114 + (n * n * 7 + n * 29) % 79, x = 6 + (n * n * 31 + n * 97) % 227; if (x > leftAt(y) + 1 && x < rightAt(y) - 2) fill(x, y, n % 3 ? 1 : 2, 1, ['#a8a591', '#76745f', '#b89a5a', '#a07a6c'][n % 4]); } // 테라조
  if (style === 'cyber') { // 바닥판 눈금 (매트 밑으로)
    for (let y = 118; y < G.F - 2; y += 10) { const x0 = Math.ceil(leftAt(y)); fill(x0, y, Math.floor(rightAt(y)) - x0, 1, '#2c2850'); }
    for (let x = 60; x < 330; x += 30) for (let y = G.W + 1; y < G.F - 1; y++) { const u = Math.round(x - (y - G.W) * 1.5); if (u > leftAt(y) + 1 && u < rightAt(y) - 1) dot(u, y, '#2c2850'); }
  }
  if (style === 'roof') { fill(20, 170, 22, 1, '#78898d'); fill(14, 171, 26, 2, '#6e8388'); fill(20, 173, 13, 1, '#8e9b99'); } // 물웅덩이
  // 운동 매트
  const slab = (l, t, r, b, color) => polygon([[l, t], [r, t], [r - (b - t) * 1.5, b], [l - (b - t) * 1.5, b]], color); // 위 변 l~r, 줄 t~b
  slab(122, 128, 231, 182, shade(mat, -24));
  slab(122, 126, 230, 180, mixColor(mat, accent));
  slab(122, 127, 227, 179, mat);
  slab(120, 130, 219, 176, shade(mat, 5));
  if (style === 'cyber') { // 매트 테두리를 네온 선으로
    slab(122, 126, 230, 127, accent); slab(41, 180, 149, 181, '#ff4d9d');
    for (let y = 127; y < 180; y++) { dot(Math.round(121 - (y - 127) * 1.5), y, accent); dot(Math.round(228 - (y - 127) * 1.5), y, '#ff4d9d'); }
  }
  for (const x of [62, 67, 72]) fill(x, 173, 3, 1, ['night', 'champion', 'cyber'].includes(style) ? shade(accent, -58) : shade(mat, -12));
  // 앞 단면
  polygon([[G.L, G.F], [G.CX, G.F], [G.R, G.CY], [G.R, G.CY + 5], [G.CX + 1, G.F + 5], [G.L, G.F + 5]], shade(floor, -35));
  fill(G.L, G.F - 1, G.CX - G.L, 1, shade(floor, 12));
}

function drawWallPoster({ polygon, fill }, { style, accent }) {
  const { x, y } = LAYOUT.poster;
  const frame = { concrete: '#bbac96', roof: '#a58b73', night: '#779b99', cyber: '#ff4d9d' }[style] || '#c6aa82';
  const paper = { concrete: '#cfc0a6', roof: '#d4ba8f', night: '#2f4249', cyber: '#17132c' }[style] || '#e1c49a';
  const ink = { concrete: '#9e3241', brick: '#873f37', night: '#a9cfc5', roof: '#6e564c', champion: '#64674e', cyber: '#38e1e8' }[style];
  const at = (u) => Math.round((17 - u) * 2 / 3); // 벽과 같은 기울기
  const quad = (l, t, r, b, color) => polygon([[x + l, y + t + at(l)], [x + r, y + t + at(r)], [x + r, y + b + at(r)], [x + l, y + b + at(l)]], color);
  quad(1, 1, 18, 34, '#181a1c'); quad(0, 0, 17, 32, frame); quad(1, 1, 16, 31, paper); quad(3, 5, 14, 22, ink);
  if (style === 'champion') { fill(x + 8, y + 15, 2, 10, accent); fill(x + 5, y + 18, 8, 2, accent); fill(x + 6, y + 20, 6, 1, accent); }
  else if (style === 'roof') for (const t of [10, 16, 20]) quad(4, t, 13, t + 1, '#d6aa78');
  else polygon([[x + 4, y + 27], [x + 7, y + 17], [x + 13, y + 14], [x + 10, y + 21], [x + 11, y + 23]], style === 'concrete' ? '#292b2b' : paper);
  quad(3, 24, 14, 25, ink); quad(3, 27, 10, 28, ink);
}

// 벽에 찍은 글씨 (3×5 도트, k 배)
const GLYPH = { T: '111010010010010', B: '110101110101110', G: '111100101101111', 2: '111001111100111', 4: '101101111001001', H: '101101111101101' };
const stencil = (fill, text, x, y, k, color) => [...text].forEach((ch, n) => [...GLYPH[ch]].forEach((on, i) => { if (on === '1') fill(x + n * 4 * k + (i % 3) * k, y + (i / 3 | 0) * k, k, k, color); }));

// 번짐: 이미 그린 그림 위에 빛을 더한다 (네온 관 둘레 r 점까지 점점 약하게). s.data 를 바로 고침
function glow({ data }, x, y, w, h, color, r, power = 0.5) {
  const c = rgb(color);
  for (let py = Math.max(0, y - r); py < Math.min(RH, y + h + r); py++) for (let px = Math.max(0, x - r); px < Math.min(RW, x + w + r); px++) {
    const d = Math.max(x - px, px - (x + w - 1), y - py, py - (y + h - 1), 0), i = (py * RW + px) * 4;
    if (d) for (let k = 0; k < 3; k++) data[i + k] += (c[k] - data[i + k]) * power * (1 - d / (r + 1)) ** 2;
  }
}
// 세로 간판 글자 (9칸 폭)
const HANGUL = [['.#.....#.', '.#######.', '.#.....#.', '.#######.', '....#....', '#########', '.........', '.#######.', '.......#.', '.......#.'],
  ['...#....#', '..#.#...#', '.#...#..#', '#.....#.#', '........#', '..#####..', '.#.....#.', '.#.....#.', '..#####..']]; // 복 · 싱

// 뒷벽 붙박이: 테마마다 그 장소다운 물건. 가구 뒤에 깔리므로 벽과 바닥 무늬로만
//   s = 장식장 반대편 벽에 그림 (오른쪽 벽 x 136~231 좌표로 적고, 장식장이 오른쪽이면 통째로 왼쪽으로 옮겨짐) · all = 벽 전체 폭에 걸치는 것
const FIXTURES = {
  // 날것의 체육관: 노출 배관 · 라운드 종 · 스텐실 · 분필로 센 라운드
  concrete({ fill, dot, polygon }, all, { wall }) {
    for (const [y, h, c] of [[17, 4, '#5d6362'], [17, 1, '#7c8380'], [20, 1, '#33383a']]) all.fill(G.B + 2, y, 188, h, c);
    for (const x of [72, 134, 200]) { all.fill(x, 15, 5, 8, '#474d4e'); all.fill(x, 15, 5, 1, '#7c8380'); }
    fill(225, 17, 4, 90, '#5d6362'); fill(225, 17, 1, 90, '#7c8380'); fill(228, 21, 1, 86, '#33383a'); // 내려오는 배관 + 밸브
    fill(223, 64, 8, 5, '#474d4e'); fill(221, 57, 12, 3, '#9e3241'); fill(226, 60, 2, 4, '#7d2835');
    fill(172, 27, 48, 24, '#25292a'); fill(174, 29, 44, 19, '#55625f'); fill(174, 29, 44, 7, '#66736e'); // 철망 유리창
    for (const x of [188, 203]) fill(x, 29, 2, 19, '#2f3434');
    for (let x = 178; x < 218; x += 5) fill(x, 29, 1, 19, '#4b5754');
    fill(171, 50, 50, 2, '#6a6c65');
    polygon([[147, 28], [155, 28], [159, 32], [159, 40], [155, 44], [147, 44], [143, 40], [143, 32]], '#23282a'); // 라운드 종
    polygon([[148, 30], [154, 30], [157, 33], [157, 39], [154, 42], [148, 42], [145, 39], [145, 33]], '#a33a49');
    fill(148, 32, 4, 1, '#c9606c'); fill(150, 35, 3, 3, '#d8c9a4'); fill(150, 44, 3, 3, '#474d4e');
    stencil(fill, 'TBG', 140, 58, 3, shade(wall, 20));
    for (const n of [0, 1, 2]) { for (const i of n < 2 ? [0, 1, 2, 3] : [0, 1]) fill(142 + n * 13 + i * 2, 80, 1, 6, '#8e918a'); if (n < 2) for (let i = 0; i < 9; i++) dot(141 + n * 13 + i, 85 - Math.floor(i / 2), '#8e918a'); }
  },
  // 옛 체육관: 깃발 줄 · 흑백 사진 · 못에 건 글러브 · 아치 창 · 라디에이터
  brick({ fill, dot, polygon }, all, { accent }) {
    const X = 58, Y = 4, at = (p) => p.map(([x, y]) => [x + X, y + Y]);
    polygon(at([[104, 101], [129, 70], [160, 70], [156, 101]]), '#896454');
    polygon(at([[121, 70], [121, 30], [126, 22], [135, 17], [151, 17], [160, 22], [165, 30], [165, 70]]), '#4a3934');
    polygon(at([[124, 67], [124, 31], [130, 23], [137, 20], [149, 20], [156, 24], [162, 31], [162, 67]]), '#b28465');
    polygon(at([[127, 64], [127, 32], [132, 26], [138, 23], [148, 23], [155, 27], [159, 33], [159, 64]]), '#b99b79');
    fill(186, 49, 30, 2, '#665347'); fill(200, 27, 2, 42, '#68594d'); fill(180, 71, 42, 2, accent);
    fill(179, 84, 44, 23, '#3a2b28'); // 라디에이터
    for (let x = 181; x < 220; x += 5) { fill(x, 82, 4, 23, '#a08e7c'); fill(x, 82, 1, 23, '#c4b19b'); fill(x + 3, 84, 1, 21, '#74645a'); }
    fill(179, 87, 43, 2, '#85756a'); fill(179, 100, 43, 2, '#85756a');
    const photo = (x, y, w, h) => { // 가드 올린 선수의 흑백 사진
      fill(x + 1, y + 1, w, h, '#432e2a'); fill(x, y, w, h, '#2e2422'); fill(x + 1, y + 1, w - 2, h - 2, '#d9c9ab'); fill(x + 2, y + 2, w - 4, h - 4, '#8d8274');
      const c = x + (w >> 1); fill(c - 1, y + 4, 3, 3, '#37302d'); fill(c - 3, y + 7, 7, h - 10, '#4b423d'); fill(c - 4, y + 7, 2, 3, '#cdbfa6'); fill(c + 2, y + 8, 2, 3, '#cdbfa6');
    };
    photo(138, 32, 17, 22); photo(159, 30, 13, 16); photo(159, 50, 13, 16);
    dot(146, 60, '#d9c9ab'); fill(143, 61, 1, 5, '#d9c9ab'); fill(149, 61, 1, 5, '#d9c9ab'); // 못에 건 글러브
    for (const x of [139, 147]) { fill(x + 1, 66, 6, 3, '#d9c9ab'); fill(x, 69, 8, 8, '#8f2f33'); fill(x + 1, 77, 6, 2, '#6e2328'); fill(x + 1, 70, 2, 4, '#b5534f'); }
    const flags = ['#d9c9ab', '#8f2f33', '#4f6472', '#c08a4e'];
    for (let x = 44, n = 0; x < 228; x += 11, n++) { const y = 15 + Math.round(Math.sin(((x - 44) % 62) / 62 * Math.PI) * 4); all.fill(x, y, 11, 1, '#3f2f2b'); all.polygon([[x + 1, y + 1], [x + 10, y + 1], [x + 6, y + 9], [x + 5, y + 9]], flags[n % 4]); }
  },
  // 밤샘 체육관: 야경 창 · 글러브 네온 · 24H · 천장과 모서리의 조명 띠
  night({ fill, dot, polygon }, all, { accent }) {
    const pink = '#d98aa0';
    fill(168, 24, 58, 52, '#1c282d'); fill(170, 26, 54, 48, '#1d2a42'); fill(170, 50, 54, 24, '#243350');
    polygon([[206, 30], [212, 30], [215, 33], [215, 39], [212, 42], [206, 42], [209, 39], [209, 33]], '#e6e2c4'); // 초승달
    for (const [x, y] of [[176, 31], [184, 37], [197, 33], [202, 45], [219, 47], [179, 44]]) dot(x, y, '#9fb0c9');
    for (const [x, y, w] of [[170, 58, 8], [178, 50, 9], [187, 61, 7], [194, 47, 8], [202, 57, 9], [211, 52, 7], [218, 62, 6]]) {
      fill(x, y, w, 74 - y, '#121b2b');
      for (let j = y + 3; j < 72; j += 4) for (let i = x + 1; i < x + w - 1; i += 3) if ((i * 7 + j * 5) % 11 < 5) dot(i, j, (i + j) % 3 ? '#e0c078' : '#8fc7bd');
    }
    fill(196, 26, 2, 48, '#1c282d'); fill(170, 49, 54, 1, '#1c282d'); fill(166, 76, 62, 2, '#607b7e');
    // 네온은 번짐 없이: 밝은 관 + 벽에 비친 한 톤 밝은 면
    fill(136, 28, 27, 47, '#3f5960');
    const tube = (list, c) => list.forEach(([x, y, w, h]) => fill(x, y, w, h, c));
    tube([[142, 32, 11, 1], [140, 33, 2, 1], [139, 34, 1, 11], [153, 33, 2, 1], [155, 34, 1, 5], [156, 38, 3, 1], [159, 39, 1, 5], [156, 44, 3, 1], [155, 45, 1, 3], [140, 45, 2, 1], [142, 46, 1, 2], [142, 48, 14, 1], [142, 50, 1, 4], [155, 50, 1, 4], [142, 54, 14, 1]], pink);
    stencil(fill, '24H', 139, 60, 2, accent);
    all.fill(G.B, 14, G.R - G.B - 2, 1, accent); leftLine(all, 14, 1, shade(accent, -60)); all.fill(G.B, 15, 1, 91, shade(accent, -60));
  },
  // 사이버펑크: 비 오는 네온 도시 창 · '복싱' 세로 간판 · 배선함 · 천장과 바닥의 네온 띠 · 젖은 바닥 반사
  cyber({ fill, dot }, all, { accent }, dx) {
    const pink = '#ff4d9d', violet = '#9b5cff', yellow = '#ffd75e';
    fill(166, 21, 62, 57, '#0c0a1a'); // 창틀
    ['#120f2e', '#1d1442', '#321a5a', '#54216e', '#7a2a7c', '#a33a85'].forEach((c, i) => fill(168, 23 + i * 9, 58, 9, c));
    for (const [x, y, w] of [[168, 45, 8], [178, 38, 7], [188, 48, 9], [199, 34, 8], [209, 44, 7], [218, 39, 8]]) fill(x, y, w, 76 - y, '#3a1f5e'); // 먼 고층 건물
    for (const [x, y, w] of [[168, 56, 11], [181, 50, 9], [192, 60, 9], [203, 52, 10], [215, 58, 11]]) {
      fill(x, y, w, 76 - y, '#110e24');
      for (let j = y + 2; j < 75; j += 3) for (let i = x + 1; i < x + w - 1; i += 2) if ((i * 7 + j * 5) % 11 < 4) dot(i, j, [accent, pink, yellow][(i + j) % 3]);
    }
    fill(202, 29, 1, 5, '#3a1f5e'); dot(202, 28, pink);                                   // 안테나
    fill(182, 53, 7, 5, pink); fill(183, 54, 5, 1, '#ffd0e4'); fill(183, 56, 3, 1, '#ffd0e4'); // 전광판
    fill(205, 55, 2, 11, accent); fill(218, 61, 5, 4, violet);
    fill(172, 33, 9, 1, yellow); dot(181, 33, '#ffffff'); fill(210, 29, 7, 1, accent); dot(209, 29, '#ffffff'); // 날아가는 차의 불빛
    for (let n = 0; n < 34; n++) { const x = 169 + (n * 37) % 56, y = 24 + (n * 23) % 49; dot(x, y, '#8d7fc4'); dot(x, y + 1, '#6a5da0'); } // 비
    fill(196, 23, 2, 53, '#0c0a1a'); fill(164, 78, 66, 2, '#3d3566');
    // 세로 간판
    fill(136, 20, 26, 55, '#0c0a1a'); fill(137, 21, 24, 53, '#1a1030');
    const tubes = [[137, 21, 24, 1, pink], [137, 73, 24, 1, pink], [137, 22, 1, 51, pink], [160, 22, 1, 51, pink]];
    HANGUL.forEach((rows, n) => rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') tubes.push([140 + x * 2, 26 + n * 25 + y * 2, 2, 2, n ? pink : accent]); })));
    for (const [x, y, w, h, c] of tubes) fill(x, y, w, h, c);
    // 배선함
    fill(170, 87, 26, 15, '#0f0c20'); fill(171, 88, 24, 13, '#2a2549');
    for (let n = 0; n < 8; n++) { const h = 2 + (n * 5) % 8; fill(173 + n * 2, 99 - h, 1, h, n % 3 ? accent : pink); }
    dot(191, 90, '#7dff9a'); dot(191, 93, yellow); dot(191, 96, pink);
    for (const [x, c] of [[202, violet], [205, accent], [208, pink]]) { fill(x, 80, 1, 25, c); } // 드러난 케이블
    const W = G.R - G.B - 2;
    all.fill(G.B, 14, W, 1, accent); leftLine(all, 14, 1, accent); all.fill(G.B, 105, W, 1, pink); leftLine(all, 105, 1, pink); all.fill(G.B, 15, 1, 90, violet);
    // 번짐 (모두 그린 뒤 한 번에)
    for (const [x, y, w, h, c] of [[137, 21, 24, 53, pink], [168, 23, 58, 53, violet]]) glow(all, x + dx, y, w, h, c, 9, 0.45);
    for (const n of [0, 1]) glow(all, 142 + dx, 28 + n * 25, 14, 14, n ? pink : accent, 5, 0.3);
    glow(all, G.B, 14, W, 1, accent, 8, 0.4); glow(all, G.B, 105, W, 1, pink, 7, 0.45);
    // 젖은 바닥에 비친 불빛: 간판 · 창 아래로 끊어진 가로줄 (매트 뒤쪽까지만)
    for (const [x, w, c] of [[140, 18, pink], [150, 10, accent], [172, 12, violet], [186, 10, pink], [204, 12, accent], [218, 9, violet], [60, 14, violet], [92, 12, accent]])
      for (let y = G.W + 1, n = 0; y < 125; y += 2, n++) { const k = (n * 7 + x) % 5; glow(all, x + (x > 130 ? dx : 0) + k, y - 1, w - k * 2, 1, c, 1, 0.9 - n * 0.1); }
  },
  // 옥상: 전구 줄 · 실외기 (하늘 · 해 · 난간은 drawRooftop)
  roof({ fill, polygon }, all) {
    for (let x = G.B + 2; x < 228; x++) { const k = ((x - 43) % 46) / 46, y = 18 + Math.round(Math.sin(k * Math.PI) * 7); all.dot(x, y, '#2f2c33'); if ((x - 43) % 46 % 9 === 4) { all.fill(x - 1, y + 1, 2, 1, '#2f2c33'); all.fill(x - 1, y + 2, 2, 3, '#ffe3a3'); all.dot(x - 1, y + 2, '#fff6dc'); } }
    fill(193, 80, 31, 28, '#3b393f'); fill(194, 81, 29, 25, '#b9b4aa'); fill(194, 81, 29, 1, '#d6d1c6'); fill(219, 82, 4, 24, '#98938b'); // 실외기
    polygon([[202, 84], [212, 84], [217, 89], [217, 98], [212, 103], [202, 103], [197, 98], [197, 89]], '#5b5a5e');
    for (const [x, y, w, h] of [[206, 85, 2, 17], [198, 92, 18, 2]]) fill(x, y, w, h, '#8c8883'); fill(205, 91, 4, 4, '#3b393f');
    fill(196, 106, 4, 3, '#3b393f'); fill(216, 106, 4, 3, '#3b393f');
  },
  // 챔피언 라커룸: 벽에 건 벨트 · 가운이 걸린 라커 · 천장 조명
  champion({ fill, dot, polygon }, all, { accent, trim }) {
    for (const x of [70, 116, 162, 208]) { all.polygon([[x, 14], [x + 9, 14], [x + 15, 40], [x - 6, 40]], '#747364'); all.fill(x - 1, 14, 11, 2, '#f0e3b4'); }
    fill(146, 20, 32, 5, '#2c2a26'); fill(198, 20, 24, 5, '#2c2a26'); // 벨트 가죽
    polygon([[172, 16], [200, 16], [204, 20], [204, 27], [200, 31], [172, 31], [168, 27], [168, 20]], '#8f7431');
    polygon([[173, 17], [199, 17], [203, 21], [203, 26], [199, 30], [173, 30], [169, 26], [169, 21]], accent);
    polygon([[181, 18], [191, 18], [195, 22], [195, 25], [191, 29], [181, 29], [177, 25], [177, 22]], '#8f2f33'); fill(184, 21, 4, 5, '#f0e3b4'); fill(182, 23, 8, 1, '#f0e3b4');
    for (const x of [154, 213]) { fill(x, 18, 9, 9, '#8f7431'); fill(x + 1, 19, 7, 7, accent); fill(x + 3, 21, 3, 3, '#8f2f33'); }
    fill(138, 38, 92, 69, '#2f2c24'); // 라커 네 칸
    for (let n = 0; n < 4; n++) {
      const x = 140 + n * 22;
      fill(x, 40, 21, 65, '#6e5a3c'); fill(x, 40, 21, 1, trim); fill(x + 2, 50, 17, 49, '#3a3226'); fill(x + 2, 99, 17, 4, '#5a4930'); // 열린 칸 · 서랍
      fill(x + 7, 43, 7, 4, accent); fill(x + 9 + (n % 2), 44, 2, 2, '#3a3226'); fill(x + 2, 58, 17, 1, '#6e5a3c'); fill(x + 9, 100, 3, 1, trim);
    }
    fill(147, 59, 7, 1, trim); polygon([[146, 60], [155, 60], [158, 66], [157, 94], [144, 94], [143, 66]], '#8f2f33'); fill(150, 60, 1, 34, '#5f1f25'); fill(144, 92, 13, 2, accent); fill(145, 75, 11, 2, accent); // 가운
    fill(166, 92, 6, 7, '#d8d2c0'); fill(174, 92, 6, 7, '#d8d2c0'); fill(166, 97, 6, 2, '#8f2f33'); fill(174, 97, 6, 2, '#8f2f33'); // 복싱화
    fill(188, 53, 13, 5, '#e6dfcc'); fill(188, 55, 13, 1, '#b9b19c'); fill(192, 59, 1, 6, '#d8d2c0'); fill(198, 59, 1, 6, '#d8d2c0'); // 수건 · 글러브
    for (const x of [189, 196]) { fill(x, 65, 6, 8, '#b98b2f'); fill(x + 1, 66, 1, 4, '#e2bd62'); }
    fill(210, 60, 12, 30, '#d8d2c0'); fill(210, 60, 12, 1, '#f3eedf'); fill(210, 78, 12, 3, '#8f2f33'); dot(209, 60, trim); dot(222, 60, trim); // 걸어 둔 수건
  },
};

const CONCRETE = { style: 'concrete', wall: '#3c3e3d', left: '#292d2e', trim: '#51534f', floor: '#424746', mat: '#33393a', accent: '#9e3241' };
// cabinetX = 장식장 왼쪽 끝. 벽 장식은 그 반대편에 그려서 가리지 않음
export const cabinetOnRight = (cabinetX) => cabinetX > 96;
export function renderRoom(themeArt = DEFAULT_THEME, onRight = false) {
  const art = !themeArt.style || themeArt.style === 'concrete' ? CONCRETE : themeArt, room = surface(RW, RH);
  room.fill(0, 0, RW, RH, '#171a1c');
  const dx = onRight ? -92 : 0, far = { fill: (x, y, w, h, c) => room.fill(x + dx, y, w, h, c), dot: (x, y, c) => room.dot(x + dx, y, c), polygon: (p, c) => room.polygon(p.map(([x, y]) => [x + dx, y]), c) };
  if (art.style === 'roof') drawRooftop(room, far, art); else drawWalls(room, art);
  drawFloor(room, art);
  drawWallPoster(room, art);
  FIXTURES[art.style](far, room, art, dx);
  return room.data;
}

const METALS = {
  gold:   ['#68451f', '#a9742e', '#d9ae49', '#f3d786'],
  silver: ['#474e53', '#727d82', '#a3afb0', '#dbe1dd'],
  bronze: ['#57372d', '#8d5c45', '#bc8260', '#d7a889'],
  entry:  ['#343b40', '#515a5d', '#768081', '#a3aaa4'],
};

const CUP = {
  gold:   { w: 14, h: 20, rim: 2, grip: 5, bowl: 8 },
  silver: { w: 12, h: 18, rim: 2, grip: 4, bowl: 7 },
  bronze: { w: 10, h: 16, rim: 1, grip: 4, bowl: 6 },
  entry:  { w: 8, h: 13, rim: 1, grip: 3, bowl: 5 },
};

function drawCup(tier) {
  const { w, h, rim, grip, bowl } = CUP[tier];
  const sprite = surface(w, h);
  const { fill, dot, polygon } = sprite;
  const [dark, mid, light, glint] = METALS[tier];
  const cx = w / 2;

  fill(0, grip, w, 3, OUTLINE);
  fill(1, grip, w - 2, 1, light);
  fill(1, grip + 1, 1, 3, mid);
  fill(w - 2, grip + 1, 1, 3, mid);
  fill(2, grip + 3, w - 4, 1, dark);

  polygon([[rim, 1], [w - rim, 1], [w - rim - 1, bowl + 2], [cx + 2, bowl + 4],
    [cx - 2, bowl + 4], [rim + 1, bowl + 2]], OUTLINE);
  fill(rim, 0, w - rim * 2, 2, dark);
  fill(rim + 1, 1, w - rim * 2 - 2, 1, glint);
  polygon([[rim + 1, 2], [w - rim - 1, 2], [w - rim - 2, bowl + 1],
    [cx + 1, bowl + 3], [cx - 1, bowl + 3], [rim + 2, bowl + 1]], mid);
  fill(rim + 1, 2, w - rim * 2 - 2, 1, light);
  fill(rim + 2, 3, 1, Math.max(1, bowl - 2), glint);
  dot(cx - 1, bowl + 1, light);

  fill(cx - 1, bowl + 2, 2, h - bowl - 5, mid);
  fill(cx - 1, bowl + 3, 1, h - bowl - 6, light);
  fill(1, h - 3, w - 2, 3, '#251c1d');
  fill(2, h - 4, w - 4, 1, dark);
  fill(2, h - 2, w - 4, 1, '#b94350');
  if (tier === 'gold') {
    dot(0, 2, glint);
    dot(w - 1, 1, glint);
    dot(cx, 5, glint);
  }
  return { w, h, data: sprite.data };
}

export function renderTrophy({ kind, tier, real }) {
  if (real) return drawCup(Object.hasOwn(CUP, tier) ? tier : 'entry');
  const [dark, mid, light] = METALS[Object.hasOwn(METALS, tier) ? tier : 'bronze'];
  const shapes = { medal: [10, 15], plaque: [12, 13], belt: [18, 10] };
  const shape = Object.hasOwn(shapes, kind) ? kind : 'plaque';
  const [w, h] = shapes[shape];
  const { data, fill, dot, polygon } = surface(w, h);

  if (shape === 'medal') {
    polygon([[0, 0], [3, 0], [6, 7], [4, 9]], '#563d46');
    polygon([[7, 0], [10, 0], [6, 9], [4, 7]], '#775460');
    fill(2, 0, 1, 3, '#987582');
    fill(4, 6, 2, 2, mid);
    polygon([[3, 7], [7, 7], [9, 9], [9, 13], [7, 15], [3, 15], [1, 13], [1, 9]], dark);
    fill(3, 8, 4, 1, light);
    fill(2, 9, 6, 4, mid);
    fill(3, 13, 4, 1, mid);
    fill(4, 10, 2, 2, light);
  } else if (shape === 'plaque') {
    polygon([[2, 1], [9, 1], [11, 3], [11, 11], [1, 11], [1, 3]], '#1c1d20');
    fill(3, 2, 6, 8, dark);
    fill(4, 3, 4, 6, mid);
    fill(5, 4, 2, 2, light);
    fill(4, 8, 4, 1, light);
    fill(0, 11, 12, 2, '#1b191b');
    fill(1, 11, 10, 1, '#696364');
  } else {
    polygon([[0, 3], [4, 4], [14, 4], [18, 3], [18, 7], [14, 9],
      [4, 9], [0, 7]], '#232026');
    fill(1, 4, 4, 1, '#69616a');
    fill(13, 4, 4, 1, '#69616a');
    dot(2, 6, mid);
    dot(15, 6, mid);
    polygon([[6, 2], [12, 2], [14, 4], [13, 8], [10, 10], [8, 10], [5, 8], [4, 4]], dark);
    fill(6, 3, 6, 4, mid);
    fill(7, 3, 4, 1, light);
    fill(8, 5, 2, 3, light);
  }
  return { w, h, data };
}

// 샌드백 상품 목록 · 가격은 서버 lib/room/items.js (art 설정을 renderBag 에 넘긴다)
const DEFAULT_ART = { body: '#4c5051', band: '#2c3031', surface: 'leather' };

export const BAG_SWING = [1, 2, 2, 1, 0, -1, -1, 0];

function drawBagMark(fill, art) {
  if (art.mark === 'ring') {
    fill(11, 32, 7, 5, art.ink);
    fill(12, 33, 5, 3, '#693744');
    fill(12, 34, 5, 1, art.ink);
  } else if (art.mark === 'champion') {
    fill(10, 32, 9, 1, art.ink);
    fill(12, 33, 5, 1, art.ink);
    fill(13, 31, 3, 4, art.ink);
    fill(14, 30, 1, 6, art.ink);
  }
}

export function renderBag(art = DEFAULT_ART, swing = 0) {
  const w = 30, h = 58, ax = 14, ay = 0;
  const { fill, dot, data } = surface(w, h);
  const drift = Math.max(-2, Math.min(2, Math.round(swing)));
  const shift = (y) => Math.round(drift * (y / (h - 1)));
  const row = (x, y, width, color) => fill(x + shift(y), y, width, 1, color);
  const span = (x, y, width, height, color) => {
    for (let dy = 0; dy < height; dy++) row(x, y + dy, width, color);
  };
  const dark = shade(art.body, -21), side = shade(art.body, -12);
  const light = shade(art.body, art.surface === 'canvas' ? 13 : 19);
  const dull = shade(art.body, 5);
  const bandLight = shade(art.band, 23), bandDark = shade(art.band, -20);
  dot(ax, ay, '#aaa194');
  for (let y = 1; y < 11; y++) {
    row(13, y, 3, '#252929');
    row(y % 3 === 0 ? 13 : 14, y, 1, y % 2 ? '#72766f' : '#a3a193');
  }
  for (let dy = 0; dy < 8; dy++) {
    const wing = Math.floor(dy * 0.78);
    row(14 - wing, 10 + dy, 2, dy % 2 ? '#98988b' : '#4e534f');
    row(14 + wing, 10 + dy, 2, dy % 2 ? '#73766e' : '#393f3d');
  }

  for (let y = 16; y < h; y++) {
    const inset = y === 16 || y === 57 ? 3 : y === 17 || y === 56 ? 1 : 0;
    row(4 + inset, y, 21 - inset * 2, OUTLINE);
    if (y === 16 || y === 57) continue;
    const band = y <= 23 || y >= 50;
    row(5 + inset, y, 19 - inset * 2, band ? art.band : art.body);
    row(6 + inset, y, 4, band ? bandLight : light);
    row(18 - inset, y, 6, band ? bandDark : side);
    row(22 - inset, y, 2, band ? bandDark : dark);
    if (y === 18 || y === 51) row(8, y, 13, bandLight);
    if (y === 23 || y === 55) row(6, y, 17, bandDark);
  }

  if (art.surface === 'canvas') {
    for (let y = 25; y < 49; y += 2) {
      for (let x = 8 + (y % 4); x < 22; x += 4) {
        row(x, y, 1, (x + y) % 3 === 0 ? side : dull);
      }
    }
  } else {
    span(7, 26, 1, 15, shade(art.body, 26));
    span(8, 26, 1, 21, light);
    span(11, 27, 1, 18, dull);
  }
  if (art.stitch) {
    for (let y = 25; y < 49; y += 3) {
      row(7, y, 1, art.stitch);
      row(20, y, 1, art.stitch);
    }
  }
  if (art.tape) {
    row(6, 42, 9, art.tape);
    row(9, 43, 14, art.tape);
    row(7, 47, 13, art.tape);
    row(14, 48, 9, shade(art.tape, -17));
  }
  drawBagMark(span, art);
  return { w, h, data, ax, ay };
}

// ── 가구: 상자를 쌓아 만들고 방과 같은 각도로 투영한다 — 어느 방향으로 돌려도 벽 · 바닥선과 각도가 맞음. 상품 목록 · 가격은 서버 lib/room/items.js
//   상자 = [x, y, z, 폭, 깊이, 높이, 색]. x 오른쪽 · y 앞(보는 쪽) · z 위, 가구 왼쪽 뒤 바닥이 0,0,0
//   투영: 깊이 1 = 왼쪽 0.6 · 아래 0.4 (왼쪽 벽 밑선과 같은 3:2). 보이는 면 = 위(밝게) · 앞 · 오른쪽(어둡게)
//   art.style: 'weights' 덤벨 랙 + 케틀벨 (body · accent) | 'sofa' 소파 (body) | 'bed' 침대 (wood · cover) | 'rower' 로잉머신 (body · accent)
//   poke = 1 누른 반응 (들썩), 2 = 캐릭터가 쓰는 중 (덤벨 하나를 들고 감 · 이불이 몸만큼 솟음). 로잉머신은 쓰는 중이면 -1 - (좌석이 앞으로 미끄러진 점 수)
const DEFAULT_FURNITURE = { style: 'weights', body: '#2f3336', accent: '#9d3746' };
export const DX = 0.6, DY = 0.4;
const STEEL = '#8d918c', RACK = '#4a4f52';

function weightsBoxes({ body, accent }, poke) {
  const k = poke === 1 ? 1 : 0;
  const bell = (x, z, c) => [[x, 3, z, 3, 7, 5, c], [x + 3, 5, z + 2, 3, 3, 1, STEEL], [x + 6, 3, z, 3, 7, 5, c]];
  return [
    ...[0, 26].flatMap((x) => [[x, 0, 0, 2, 2, 14, RACK], [x, 11, 0, 2, 2, 14, RACK], [x, 2, 12, 2, 9, 2, RACK]]), [2, 1, 4, 24, 11, 2, RACK], [2, 1, 12, 24, 11, 2, RACK],
    ...(poke < 2 ? bell(3, 14 + k, body) : []), ...bell(15, 14, accent), ...bell(9, 6, body),
    [31, 2, k, 8, 9, 8, body], [33, 11, 2 + k, 4, 1, 3, accent], [32, 5, 8 + k, 1, 3, 3, body], [37, 5, 8 + k, 1, 3, 3, body], [32, 5, 11 + k, 6, 3, 1, STEEL],
  ];
}
function sofaBoxes({ body }, poke) {
  const base = hexOf(shade(body, -8)), cushion = hexOf(shade(body, 10)), sink = poke ? 1 : 0;
  return [
    ...[[1, 1], [42, 1], [1, 22], [42, 22]].map(([x, y]) => [x, y, 0, 3, 3, 2, '#2a2422']),
    [0, 0, 2, 46, 8, 22, body], [0, 8, 2, 6, 18, 14, body], [40, 8, 2, 6, 18, 14, body],
    [6, 8, 2, 34, 18, 7, base], [6, 8, 9, 17, 18, 4 - sink, cushion], [23, 8, 9, 17, 18, 4 - sink, cushion],
  ];
}
function bedBoxes({ wood, cover }, poke) {
  const lift = poke === 1 ? 1 : 0, sheet = '#c9c0b0';
  return [
    [0, 0, 0, 5, 30, 22, wood], [51, 0, 0, 5, 30, 14, wood], [5, 1, 2, 46, 28, 4, hexOf(shade(wood, -10))],
    [5, 1, 6, 15, 28, 6, sheet], [7, 6, 12, 10, 18, 3, '#e3dccf'],
    [20, 0, 6, 31, 30, 7 + lift, cover], [20, 0, 13 + lift, 4, 30, 1, hexOf(shade(cover, 26))],
    ...(poke === 2 ? [[24, 9, 13, 18, 13, 4, cover], [42, 11, 13, 6, 9, 6, cover]] : []), // 이불 속 몸통 · 발
  ];
}
function rowerBoxes({ body, accent }, poke) {
  const slide = poke < 0 ? -poke - 1 : poke; // 쓰는 중엔 걸린 손잡이가 없음 (캐릭터가 쥠 — puppet.js)
  return [
    [2, 1, 0, 3, 12, 5, body], [2, 5, 5, 38, 4, 2, STEEL], [5 + slide, 3, 7, 10, 8, 3, accent],
    [34, 1, 4, 3, 4, 5, RACK], [34, 9, 4, 3, 4, 5, RACK], ...(poke < 0 ? [] : [[37, 4, 10, 2, 6, 1, STEEL]]),
    [44, 1, 0, 5, 12, 2, RACK], [40, 3, 2, 13, 8, 13, body], [44, 11, 6, 5, 1, 5, accent],
  ];
}

// 가구마다 at 기본 자리 · size [폭, 깊이, 높이] · boxes
//   act = 캐릭터가 쓰는 자리: p 몸이 닿는 점, body 몸이 차지하는 상자(이보다 앞 상자는 캐릭터를 가림), flips = 좌우를 뒤집는 방향들, along = 몸이 가구 길이를 따라감 (세로로 놓으면 깊이 각도로 기울여 그림)
const FURNITURE = {
  weights: { at: { x: 156, floor: 184 }, size: [40, 14, 20], boxes: weightsBoxes, act: {} },
  sofa: { at: { x: 60, floor: 124 }, size: [46, 26, 24], boxes: sofaBoxes, act: { p: [23, 13, 12], body: [15, 8, 13, 16, 18, 30], flips: [0, 3] } },
  bed: { at: { x: 8, floor: 188 }, size: [56, 30, 22], boxes: bedBoxes, act: { p: [13, 16, 15], body: [7, 8, 15, 13, 14, 16], flips: [2, 3], along: true } },
  rower: { at: { x: 72, floor: 188 }, size: [54, 14, 15], boxes: rowerBoxes, act: { p: [0, 7, 0], body: [3, 4, 10, 36, 6, 30], flips: [2, 3], along: true } },
};
export const FURNITURE_STYLES = Object.keys(FURNITURE);

// 방향 dir 만큼 돌린 상자 (90도씩): 0 앞 · 1 오른쪽 · 2 뒤 · 3 왼쪽을 봄 (소파 기준)
const turn = ([x, y, z, w, d, h, c], [W, D], dir) => [
  [x, y, z, w, d, h, c], [y, W - x - w, z, d, w, h, c], [W - x - w, D - y - d, z, w, d, h, c], [D - y - d, x, z, d, w, h, c]][dir];
const turnedSize = ([W, D, H], dir) => (dir % 2 ? [D, W, H] : [W, D, H]);
// 그리는 순서: 뒤 · 아래 · 왼쪽에 있는 것부터 (보는 쪽이 오른쪽 앞 위). [x, y, z, 폭, 깊이, 높이] 상자들 → 번호 순서
export function paintOrder(boxes) {
  const behind = (a, b) => a[1] + a[4] <= b[1] || a[2] + a[5] <= b[2] || a[0] + a[3] <= b[0];
  const left = new Set(boxes.keys()), out = [];
  while (left.size) {
    const free = [...left].find((i) => ![...left].some((j) => j !== i && behind(boxes[j], boxes[i]) && !behind(boxes[i], boxes[j]))) ?? [...left][0];
    left.delete(free); out.push(free);
  }
  return out;
}

// layer: 'all' | 'back' 캐릭터 뒤 상자만 | 'front' 캐릭터를 가리는 상자만. 그림 둘레에 외곽선 1점
export function renderFurniture(art = DEFAULT_FURNITURE, poke = 0, dir = 0, layer = 'all') {
  const f = FURNITURE[art.style] || FURNITURE.weights, [W, D, H] = turnedSize(f.size, dir);
  const w = W + Math.round(D * DX) + 2, h = H + Math.round(D * DY) + 2, img = surface(w, h), ids = surface(w, h);
  let boxes = f.boxes(art, Number(poke) || 0);
  if (layer !== 'all') {
    const order = paintOrder([...boxes, f.act.body].map((b) => turn(b, f.size, dir))), cut = order.indexOf(boxes.length);
    boxes = (layer === 'back' ? order.slice(0, cut) : order.slice(cut + 1)).map((i) => boxes[i]);
  }
  boxes = boxes.map((b) => turn(b, f.size, dir));
  const at = (x, y, z) => [1 + Math.round(x + (D - y) * DX), h - 1 - Math.round((D - y) * DY) - z];
  paintOrder(boxes).forEach((n) => {
    const [x, y, z, bw, bd, bh, color] = boxes[n], X = x + bw, Y = y + bd, Z = z + bh;
    const face = (points, light) => { img.polygon(points, shade(color, light)); ids.polygon(points, [n + 1, 0, 0]); };
    face([at(x, y, Z), at(X, y, Z), at(X, Y, Z), at(x, Y, Z)], 20);  // 위
    face([at(X, y, Z), at(X, Y, Z), at(X, Y, z), at(X, y, z)], -20); // 오른쪽
    face([at(x, Y, Z), at(X, Y, Z), at(X, Y, z), at(x, Y, z)], 0);   // 앞
  });
  // 상자끼리 만나는 곳은 어두운 선, 바깥은 외곽선
  const id = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : ids.data[(y * w + x) * 4]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const me = id(x, y), near = [id(x + 1, y), id(x, y + 1), id(x - 1, y), id(x, y - 1)], o = (y * w + x) * 4;
    if (!me && near.some(Boolean)) img.fill(x, y, 1, 1, OUTLINE);
    else if (me && near.slice(0, 2).some((n) => n && n !== me)) img.fill(x, y, 1, 1, [0, 1, 2].map((i) => Math.max(0, img.data[o + i] - 30)));
  }
  return { w, h, data: img.data };
}

// ── 네온사인: 뒷벽에 거는 꾸미기 (여러 개 — 자리는 NEON_BOX 칸, 그림은 칸 가운데)
//   art: { shape: NEON_SHAPES 하나, color: 관 색, color2?: 두 번째 색 (모양의 'o' 칸) }
//   lit: 1 켜짐 · 0~1 사이 = 깜빡이며 흐려짐 · 0 꺼짐 (회색 유리관만)
//   그리는 법: 가운데 1점 선(흰빛 심) → 그 둘레 1점(관 색) → 바깥 3점 번짐(반투명, 벽 위에 겹침)
export const NEON_BOX = { w: 48, h: 20 }; // 겹침 · 누르는 칸 (그림의 번짐은 칸 밖으로 조금 나가도 됨)
// 모양 = 가운데 선 격자 ('#' 관 색 · 'o' 두 번째 색). scale 2 = 두 배로 키운 선 (선 굵기는 그대로 1점)
const NEON_FONT = {
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  G: ['.###.', '#...#', '#....', '#..##', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
};
const neonText = (word, gap) => NEON_FONT.K.map((_, y) => [...word].map((ch) => NEON_FONT[ch][y]).join('.'.repeat(gap)));
const NEON = {
  ko: { scale: 2, rows: neonText('KO', 2) },
  fight: { scale: 1, rows: neonText('FIGHT', 3) },
  tbg: { scale: 2, rows: neonText('TBG', 2) },
  glove: { scale: 1, rows: [
    '....########....',
    '..##........##..',
    '.#............#.',
    '#..............#',
    '#..............#',
    '#..............#',
    '##.............#',
    '#.#............#',
    '#..#...........#',
    '.#..#.........#.',
    '..#..#........#.',
    '...#..########..',
    '....#.......#...',
    '....#########...',
    '....#.o.o.o.#...',
    '....#########...',
  ] },
  bolt: { scale: 1, rows: [
    '......#####.',
    '.....#....#.',
    '....#....#..',
    '...#....#...',
    '..#....#####',
    '.#.........#',
    '#####.....#.',
    '....#....#..',
    '...#....#...',
    '...#...#....',
    '..#...#.....',
    '..#..#......',
    '..#.#.......',
    '..##........',
  ] },
  heart: { scale: 2, rows: [
    '.##...##.',
    '#..#.#..#',
    '#...#...#',
    '#.......#',
    '.#.....#.',
    '..#...#..',
    '...#.#...',
    '....#....',
  ] },
  crown: { scale: 1, rows: [
    '....o.........o.........o....',
    '...#.#.......#.#.......#.#...',
    '...#..#.....#...#.....#..#...',
    '...#...#...#.....#...#...#...',
    '...#....#.#.......#.#....#...',
    '...#.....#.........#.....#...',
    '...#.....................#...',
    '...#.....................#...',
    '...###########o###########...',
    '...#.....................#...',
    '...#######################...',
  ] },
};
export const NEON_SHAPES = Object.keys(NEON);
const DEFAULT_NEON = { shape: 'ko', color: '#ff3b5c' };
// 가운데 선 칸들 [[x, y, 색 번호 0|1]] — scale 2 는 칸을 두 배 자리에 찍고, 이웃한 칸 사이(가로 · 세로 · 대각)를 한 점으로 이음
function neonCore({ rows, scale }) {
  const cells = [];
  rows.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') cells.push([x, y, c === 'o' ? 1 : 0]); }));
  if (scale === 1) return cells;
  const at = new Map(cells.map(([x, y, c]) => [`${x},${y}`, c])), out = new Map();
  for (const [x, y, c] of cells) {
    out.set(`${x * 2},${y * 2}`, c);
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) if (at.has(`${x + dx},${y + dy}`)) out.set(`${x * 2 + dx},${y * 2 + dy}`, c);
  }
  return [...out].map(([k, c]) => [...k.split(',').map(Number), c]);
}
const mixRgb = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
export function renderNeon(art = DEFAULT_NEON, lit = 1) {
  const glyph = NEON[art.shape] || NEON.ko, core = neonCore(glyph), PAD = 4;
  const cw = Math.max(...core.map(([x]) => x)) + 1, ch = Math.max(...core.map(([, y]) => y)) + 1, w = cw + PAD * 2, h = ch + PAD * 2;
  const data = new Uint8ClampedArray(w * h * 4);
  const tone = [rgb(art.color || DEFAULT_NEON.color), rgb(art.color2 || art.color || DEFAULT_NEON.color)];
  // 칸마다 가장 가까운 심까지 거리(체스판 거리)와 그 심의 색 번호
  const dist = new Int8Array(w * h).fill(99), col = new Uint8Array(w * h);
  for (const [x, y, c] of core) for (let dy = -PAD; dy <= PAD; dy++) for (let dx = -PAD; dx <= PAD; dx++) {
    const i = (y + PAD + dy) * w + x + PAD + dx, d = Math.max(Math.abs(dx), Math.abs(dy));
    if (d < dist[i]) { dist[i] = d; col[i] = c; }
  }
  const glass = [74, 79, 83], k = Math.max(0, Math.min(1, lit));
  for (let i = 0; i < w * h; i++) {
    const d = dist[i], c = tone[col[i]];
    let px = null, a = 0;
    if (d === 0) { px = mixRgb(mixRgb(glass, c, 0.35), mixRgb(c, [255, 255, 255], 0.72), k); a = 255; }      // 흰빛 심
    else if (d === 1) { px = mixRgb(mixRgb(glass, c, 0.15).map((v) => v - 22), c, k); a = 255; }             // 관
    else if (d <= PAD) { px = c; a = Math.round([0, 0, 0.42, 0.2, 0.08][d] * 255 * k); }                      // 번짐
    if (px && a) data.set([...px, a], i * 4);
  }
  return { w, h, data };
}

// ── 자리: 방에 놓는 것은 모두 { x 앞면 왼쪽 끝, floor 앞면 바닥 줄, dir 방향 0~3 }
//   'bag' = 샌드백 + 그 왼쪽에 서는 캐릭터가 한 덩어리 (dir 없음) · 'cabinet' = 뒷벽에 걸려 x 만 옮김
export const BAG_X = 72, BAG_TOP = 67;   // 덩어리 왼쪽 끝 → 샌드백 매단 점 x, 바닥 줄 → 매단 점 높이
export const CABINET_TOP = 26;
// neon = 뒷벽에 거는 네온사인: x 왼쪽 끝 · floor 자리에 벽에서의 위쪽 끝 줄 (바닥이 아니라 벽 높이 — 상하좌우로 옮김)
//   기본 자리는 장식장 바로 아래 (arrange — 장식장 반대편 벽은 테마 붙박이 장식으로 차 있어서 가리지 않게)
const DEFAULT_SPOT = { bag: { x: 116, floor: 152, dir: 0 }, cabinet: { x: 56, floor: 0, dir: 0 }, neon: { x: 68, floor: 88, dir: 0 } };
const onWall = (style) => style === 'cabinet' || style === 'neon'; // 벽에 걸린 것끼리만 겹침을 따짐 (바닥 가구와는 상관없음)
export const defaultSpot = (style) => ({ dir: 0, ...(DEFAULT_SPOT[style] || FURNITURE[style].at) });
// 바닥에서 차지하는 폭 · 화면에서 바닥 깊이(줄 수)
const floorSize = (style, dir) => {
  if (style === 'bag') return [84, 8];
  const [W, D] = turnedSize(FURNITURE[style].size, dir || 0);
  return [W, Math.round(D * DY)];
};
// 그림이 차지하는 칸
export function spotBox(style, pos) {
  if (style === 'cabinet') return { x: pos.x, y: CABINET_TOP, w: CABINET_BOUNDS.w, h: CABINET_BOUNDS.h };
  if (style === 'neon') return { x: pos.x, y: pos.floor, w: NEON_BOX.w, h: NEON_BOX.h };
  if (style === 'bag') return { x: pos.x, y: pos.floor - BAG_TOP, w: 84, h: BAG_TOP };
  const [W, D, H] = turnedSize(FURNITURE[style].size, pos.dir), w = W + Math.round(D * DX) + 2, h = H + Math.round(D * DY) + 2;
  return { x: pos.x - 1, y: pos.floor + 1 - h, w, h };
}
// 바닥 칸 (겹침 · 그리는 순서). u = 깊이 기울기를 편 가로 자리 — 바닥의 평행사변형이 u · y 에서는 네모가 된다
export function footOf(style, pos) {
  const [w, d] = floorSize(style, pos.dir);
  return { u: pos.x + (pos.floor - G.W) * 1.5, y: pos.floor - d, w, h: d };
}
// 캐릭터가 쓰는 자리 → { x, y, flip, tilt } (tilt = 몸이 앞을 보며 향하는 깊이: -1 안쪽 · 1 앞쪽 · 0 가로). 덤벨은 랙 옆 바닥 — 왼쪽이 벽이거나 다른 가구(all = 방의 가구들)가 있으면 오른쪽
export function actSpot(style, pos, all = []) {
  const { size, act } = FURNITURE[style], dir = pos.dir || 0;
  if (!act.p) {
    const b = spotBox(style, pos), y = pos.floor, left = { x: b.x - 9, y, flip: false }, right = { x: b.x + b.w + 9, y, flip: true };
    const ok = ({ x }) => x - 9 > leftAt(y) && x + 9 < rightAt(y) && all.every((f) => {
      if (f.style === style) return true;
      const o = footOf(f.style, f.pos), u = x - 9 + (y - G.W) * 1.5;
      return u >= o.u + o.w || o.u >= u + 18 || y - 4 >= o.y + o.h || o.y >= y;
    });
    return !ok(left) && ok(right) ? right : left;
  }
  const [x, y, z] = turn([...act.p, 0, 0, 0], size, dir), D = turnedSize(size, dir)[1];
  return { x: Math.round(pos.x + x + (D - y) * DX), y: Math.round(pos.floor - (D - y) * DY) - z, flip: act.flips.includes(dir), tilt: act.along && dir % 2 ? dir - 2 : 0 };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 바닥 안으로 맞춘 자리 (4점 간격). 한계도 4의 배수로 — 저장한 자리를 다시 맞춰도 밀리지 않게
const within = (v, lo, hi) => clamp(Math.round(v / 4) * 4, Math.ceil(lo / 4) * 4, Math.floor(hi / 4) * 4);
export function fitSpot(style, pos) {
  const dir = pos.dir || 0;
  if (style === 'cabinet') return { x: cabinetOnRight(pos.x) ? within(pos.x, 140, G.R - 3 - CABINET_BOUNDS.w) : within(pos.x, G.B + 3, 60), floor: 0, dir: 0 }; // 왼쪽 벽 · 오른쪽 벽 두 자리 — 가운데면 벽 장식을 가림
  if (style === 'neon') return { x: within(pos.x, G.B + 2, G.R - 2 - NEON_BOX.w), floor: within(pos.floor, G.T + 6, G.W - 4 - NEON_BOX.h), dir: 0 }; // 몰딩 아래 ~ 걸레받이에 살짝 걸칠 때까지
  const [w, d] = floorSize(style, dir), floor = within(pos.floor, G.W + d, G.F - 2);
  const right = Math.min(rightAt(floor), rightAt(floor - d) - d * 1.5); // 앞 · 뒤 오른쪽 모서리 모두 바닥 안
  return { x: within(pos.x, leftAt(floor) + 1, right - 2 - w), floor, dir };
}
// others = [{ style, pos }] 와 겹치지 않는지 — 바닥 가구는 바닥 칸끼리, 벽에 걸린 것(장식장 · 네온)은 벽 칸끼리 (2점 띄움)
export function isFree(style, pos, others) {
  if (onWall(style)) {
    const a = spotBox(style, pos);
    return others.every((o) => { if (!onWall(o.style)) return true; const b = spotBox(o.style, o.pos); return a.x >= b.x + b.w + 2 || b.x >= a.x + a.w + 2 || a.y >= b.y + b.h + 2 || b.y >= a.y + a.h + 2; });
  }
  const a = footOf(style, pos);
  return others.every((o) => { if (onWall(o.style)) return true; const b = footOf(o.style, o.pos); return a.u >= b.u + b.w || b.u >= a.u + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h; });
}
// pos 에서 가장 가까운 빈자리 (없으면 null)
export function nearestSpot(style, pos, others) {
  const here = fitSpot(style, pos);
  if (isFree(style, here, others)) return here;
  let best = null, min = Infinity;
  for (let floor = style === 'neon' ? G.T : G.W; floor <= (style === 'neon' ? G.W : G.F); floor += 4) for (let x = 4; x < G.R; x += 4) { // 네온은 벽 높이를 훑음
    const p = fitSpot(style, { x, floor, dir: pos.dir }), far = Math.abs(p.x - here.x) + Math.abs(p.floor - here.floor) * 1.5;
    if (far < min && isFree(style, p, others)) { best = p; min = far; }
  }
  return best;
}
// 방 전체 자리. bag · cabinet = 저장된 자리(없으면 null), list = [{ style, pos }] 바닥 가구 · neons = [pos | null] 네온 → 같은 순서의 자리들
//   저장된 자리가 먼저, 아직 안 옮긴 가구는 기본 자리 — 막혀 있으면 가장 가까운 빈자리 (네온은 장식장 · 다른 네온을 피해 벽에서)
export function arrange({ bag, cabinet, list, neons = [] }) {
  const fit = (style, pos) => fitSpot(style, pos || defaultSpot(style));
  const bagAt = fit('bag', bag), out = [], placed = [{ style: 'bag', pos: bagAt }];
  for (const saved of [true, false]) list.forEach((f, i) => {
    if (!!f.pos !== saved) return;
    out[i] = nearestSpot(f.style, f.pos || defaultSpot(f.style), placed) || fit(f.style, f.pos);
    placed.push({ style: f.style, pos: out[i] });
  });
  const cabAt = fit('cabinet', cabinet), wall = [{ style: 'cabinet', pos: cabAt }], neonOut = [];
  const underCabinet = { x: cabAt.x + Math.round((CABINET_BOUNDS.w - NEON_BOX.w) / 2), floor: G.W - 4 - NEON_BOX.h, dir: 0 }; // 네온 기본 자리: 장식장 바로 아래
  for (const saved of [true, false]) neons.forEach((p, i) => {
    if (!!p !== saved) return;
    neonOut[i] = nearestSpot('neon', p || underCabinet, wall) || fit('neon', p || underCabinet);
    wall.push({ style: 'neon', pos: neonOut[i] });
  });
  return { bag: bagAt, cabinet: cabAt, list: out, neons: neonOut };
}
