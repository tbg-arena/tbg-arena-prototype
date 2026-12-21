// 마이룸 도트 그림 (176×144 방 · 장식장 · 진열장 트로피 · 샌드백) — 디자이너 시안 (room-lab/room-art.mjs)
// 순수 함수: 설정을 받아 RGBA 버퍼를 돌려준다 (DOM 없음 — Node 로도 미리보기 PNG 를 만들 수 있게). 합성 · 움직임은 scene.js
//   renderRoom(테마 art) → 벽 · 바닥 · 매트 · 포스터 · 샌드백 거는 판 / renderCabinet(장식장 art) → { x, y, w, h, data } 방 좌표에 놓는 진열장
//   renderTrophy({ kind: cup, tier: gold|silver|bronze|entry, real }) / renderBag(art, swing) → 체인 포함 샌드백
//   LAYOUT = 캐릭터 발 · 샌드백 매다는 점 · 진열 칸 · 포스터 좌표 (어떤 테마 · 장식장이든 같다), BAG_SWING = 맞았을 때 흔들림 순서
// 마이룸 도트 그림 (176×144 방 · 진열장 트로피 · 샌드백) — 디자이너 시안 (room-lab/room-art.mjs)
// 순수 함수: 설정을 받아 RGBA 버퍼를 돌려준다 (DOM 없음 — Node 로도 미리보기 PNG 를 만들 수 있게). 합성 · 움직임은 scene.js
//   renderRoom(themeArt) → 배경 RGBA / renderCabinet(cabArt) → 좌표와 투명 RGBA
//   renderBag(art, swing) → 체인 포함 샌드백 (art: body · band · surface: leather|canvas · stitch? · tape? · mark?: ring|champion · ink?)
//   LAYOUT = 캐릭터 발 · 샌드백 매다는 점 · 진열 칸 · 포스터 좌표, BAG_SWING = 맞았을 때 흔들림 순서
export const RW = 176, RH = 144;

export const LAYOUT = {
  char: { x: 107, y: 119, hit: { x: 72, y: 76, w: 36, h: 44 } }, // hit = 히트맨 서기 칸이 놓이는 몸통 (샌드백 앞)
  bag: { x: 146, y: 52, hit: { x: 134, y: 52, w: 25, h: 58 } },
  shelf: [
    { x: 47, y: 23, w: 20, h: 23 },
    { x: 69, y: 23, w: 20, h: 23 },
    { x: 91, y: 23, w: 20, h: 23 },
    { x: 47, y: 49, w: 20, h: 23 },
    { x: 69, y: 49, w: 20, h: 23 },
    { x: 91, y: 49, w: 20, h: 23 },
  ],
  poster: { x: 11, y: 42, w: 18, h: 37 },
  // 가구 (style 마다 자리가 정해져 있어 셋을 함께 놓을 수 있음): 가구 왼쪽 끝 x · 바닥 줄 floor (가구마다 높이가 달라 아래를 맞춤)
  //   floor 가 char.y 보다 작으면 캐릭터 뒤 (뒷벽 앞 소파), 크면 앞에 그린다
  //   weights.stand = 덤벨 쓰는 캐릭터 발 · sofa.seat = 좌석에 앉은 발 기준 x 와 잘린 아래 끝
  //   bed.lie = 서기 칸을 왼쪽으로 눕힌 원점 (칸 머리 위끝 19 → 방 x 16 베개 위, 뒤통수 → 방 y 119 베개) — 머리만 그리고 몸은 renderBedCover 이불
  furniture: {
    sofa: { x: 44, floor: 98, seat: { x: 69, y: 97 } },  // 장식장 아래 뒷벽 앞 — seat.y = 앉은 칸 아래 끝 (엉덩이는 좌석 위 86, 발은 바닥 근처)
    bed: { x: 5, floor: 132, lie: { x: -3, y: 160 }, zzz: { x: 22, y: 100 } }, // 왼쪽 앞 · zzz = 자는 표시 시작점 (머리 위)
    weights: { x: 124, floor: 134, stand: { x: 110, y: 134 } }, // 오른쪽 앞 (샌드백 아래)
    rower: { x: 62, floor: 135, seat: { x: 80, y: 129 }, foot: { x: 99, y: 129 } }, // 가운데 앞 (캐릭터 발 앞) — seat.x = 좌석이 가장 뒤일 때 앉은 발 기준 · foot = 눕힌 앞다리 발끝 · 아래 끝 (발판)
  },
};

const OUTLINE = '#0b0b0b';
const rgb = (hex) => {
  const packed = Number.parseInt(hex.slice(1), 16);
  return [(packed >> 16) & 255, (packed >> 8) & 255, packed & 255];
};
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

function drawPoster({ polygon, fill }) {
  const { x, y } = LAYOUT.poster;
  const quad = (left, top, right, bottom, color) => {
    const slope = (u) => Math.floor((17 - u) / 3);
    polygon([
      [x + left, y + top + slope(left)], [x + right, y + top + slope(right)],
      [x + right, y + bottom + slope(right)], [x + left, y + bottom + slope(left)],
    ], color);
  };
  quad(2, 2, 18, 33, '#14181a');
  quad(0, 0, 17, 32, '#101315');
  quad(1, 1, 16, 31, '#bbac96');
  quad(2, 2, 15, 30, '#cfc0a6');
  quad(3, 5, 14, 21, '#9e3241');
  polygon([
    [x + 3, y + 23], [x + 6, y + 14], [x + 9, y + 14],
    [x + 11, y + 10], [x + 14, y + 10], [x + 14, y + 15],
    [x + 11, y + 17], [x + 10, y + 22],
  ], '#292b2b');
  fill(x + 10, y + 13, 3, 2, '#e1d5be');
  quad(3, 24, 14, 25, '#504941');
  quad(3, 27, 11, 28, '#6c6153');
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

function renderConcrete() {
  const room = surface(RW, RH);
  const { fill, dot, polygon } = room;
  fill(0, 0, RW, RH, '#171a1c');

  // Wall planes and the shallow cutaway floor.
  polygon([[5, 29], [35, 10], [35, 92], [5, 114]], '#292d2e');
  polygon([[35, 10], [170, 10], [170, 94], [35, 94]], '#3c3e3d');
  polygon([[35, 11], [170, 11], [170, 14], [35, 14], [5, 33], [5, 30]], '#51534f');
  polygon([[96, 14], [164, 14], [157, 90], [115, 90]], '#41433f');
  polygon([[108, 14], [153, 14], [148, 88], [121, 88]], '#464741');
  fill(35, 14, 2, 79, '#222627');
  fill(169, 14, 1, 80, '#292d2d');

  for (let y = 23; y < 91; y += 8) {
    fill(37, y, 132, 1, '#353835');
    const start = y % 16 === 7 ? 46 : 57;
    for (let x = start; x < 169; x += 22) fill(x, y + 1, 1, 7, '#363936');
  }
  for (let y = 40; y < 107; y += 10) {
    polygon([[5, y], [35, y - 19], [35, y - 18], [5, y + 1]], '#25292a');
  }
  fill(37, 89, 132, 5, '#262a2a');
  fill(37, 89, 132, 1, '#54564f');
  polygon([[5, 109], [35, 89], [35, 94], [5, 115]], '#1d2223');
  polygon([[5, 109], [35, 89], [35, 90], [5, 111]], '#414643');

  polygon([[5, 115], [35, 94], [170, 94], [170, 118], [141, 139], [5, 139]], '#424746');
  polygon([[5, 136], [141, 136], [170, 115], [170, 119], [142, 140], [5, 140]], '#232829');
  fill(5, 136, 137, 1, '#5d615b');
  for (const y of [101, 112, 124]) {
    const left = y < 115 ? 35 - Math.floor((y - 94) * 1.42) : 5;
    const right = y < 117 ? 170 : 170 - Math.floor((y - 117) * 1.4);
    fill(left, y, right - left, 1, '#333a39');
  }
  for (const [x, y] of [[32, 110], [47, 131], [62, 101], [152, 97], [18, 126]]) {
    fill(x, y, 5, 1, '#515551');
    dot(x + 6, y, '#353b39');
  }

  polygon([[90, 104], [167, 104], [166, 116], [143, 132], [67, 132], [67, 123]], '#171d1e');
  polygon([[90, 103], [166, 103], [166, 115], [142, 130], [67, 130], [67, 122]], '#563b3d');
  polygon([[91, 104], [164, 104], [164, 115], [141, 129], [69, 129], [69, 122]], '#33393a');
  polygon([[92, 106], [162, 106], [162, 114], [140, 127], [72, 127], [72, 122]], '#373b3b');
  polygon([[89, 122], [115, 122], [109, 125], [86, 125]], '#282e2e');
  polygon([[95, 121], [115, 121], [111, 124], [89, 124]], '#292f2f');
  fill(71, 127, 70, 1, '#514343');

  drawPoster(room);

  // Mounting plate stays with the wall while the chain moves.
  fill(139, 47, 15, 5, '#202526');
  fill(140, 47, 13, 1, '#6c6e64');
  fill(144, 50, 5, 3, '#141819');
  dot(141, 49, '#8e8d7e');
  dot(151, 49, '#8e8d7e');
  return room.data;
}

// 배경 테마 · 장식장 상품 목록 · 가격은 서버 lib/room/items.js (art 설정을 renderRoom · renderCabinet 에 넘긴다)
// 테마 art: style concrete | brick | night | roof | champion + wall · left · trim · floor · mat · accent (색)
// 장식장 art: style wood | steel | locker | glass + frame · edge · well · trim (색). 빈 설정이면 기본(콘크리트 · 원목)
const DEFAULT_THEME = { style: 'concrete' };
const DEFAULT_CABINET = { style: 'wood' };

const CABINET_BOUNDS = { x: 43, y: 19, w: 74, h: 60 };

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

function drawIndoorWalls({ fill, polygon }, art) {
  const { wall, left, trim, style } = art;
  polygon([[5, 29], [35, 10], [35, 94], [5, 115]], left);
  fill(35, 10, 135, 84, wall);
  fill(35, 14, 2, 80, shade(left, -11));
  fill(168, 13, 2, 81, shade(wall, -23));
  polygon([[35, 10], [170, 10], [170, 13], [35, 13], [5, 32], [5, 29]], trim);

  if (style === 'brick') {
    for (let y = 22; y < 87; y += 7) {
      fill(37, y, 131, 1, '#594038');
      const start = y % 2 ? 42 : 52;
      for (let x = start; x < 166; x += 20) {
        fill(x, y + 1, 1, 6, '#604238');
        fill(x + 1, y + 1, Math.min(17, 167 - x), 1, '#87574a');
      }
    }
    for (let y = 43; y <= 101; y += 9) {
      polygon([[5, y], [35, y - 19], [35, y - 18], [5, y + 1]], '#42322e');
    }
  } else if (style === 'night') {
    fill(37, 65, 131, 19, '#465b60');
    for (const y of [39, 64, 83]) fill(37, y, 131, 1, '#283b40');
    for (const x of [44, 76, 108, 140, 167]) {
      fill(x, 14, 1, 70, '#283d42');
      fill(x + 1, 14, 1, 70, '#40595e');
    }
    polygon([[5, 89], [35, 70], [35, 72], [5, 91]], '#496166');
  } else {
    for (let x = 39; x < 168; x += 5) {
      fill(x, 14, 1, 60, '#4d4d43');
      fill(x + 1, 14, 1, 60, '#777365');
    }
    fill(37, 73, 131, 16, '#77776b');
    fill(37, 72, 131, 1, trim);
    polygon([[5, 97], [35, 73], [35, 89], [5, 109]], '#626457');
    polygon([[5, 97], [35, 72], [35, 73], [5, 98]], trim);
  }
  fill(37, 89, 131, 1, shade(trim, -16));
  fill(37, 90, 131, 4, shade(left, -8));
  polygon([[5, 110], [35, 89], [35, 94], [5, 115]], shade(left, -14));
}

function drawRooftop({ fill, polygon, dot }, { wall, left, trim }) {
  const sky = [
    '#69596e', '#7f6171', '#996c79', '#b57d80', '#c98c82', '#dfa38b',
    '#e6ad90', '#e4b196', '#d5a795', '#bb9389', '#a38483',
  ];
  sky.forEach((color, i) => fill(35, 12 + i * 6, 135, 6, color));
  polygon([[123, 26], [132, 26], [137, 31], [137, 39], [132, 44], [123, 44],
    [118, 39], [118, 31]], '#f4c298');
  fill(107, 45, 29, 2, '#d5a398');
  fill(135, 25, 29, 2, '#b68a90');
  fill(114, 31, 21, 1, '#cf9b93');

  const skyline = [[108, 56, 12], [118, 49, 8], [126, 59, 8],
    [151, 54, 7], [158, 47, 6], [164, 57, 6]];
  for (const [x, y, width] of skyline) {
    fill(x, y, width, 74 - y, '#615c68');
    dot(x + 2, y + 6, '#b19b8a');
    dot(x + width - 2, y + 8, '#98847a');
  }
  fill(160, 43, 1, 4, '#615c68');

  polygon([[5, 29], [35, 10], [35, 94], [5, 115]], left);
  for (let y = 47; y <= 91; y += 8) {
    polygon([[5, y], [35, y - 20], [35, y - 19], [5, y + 1]], '#5a555d');
  }
  for (const x of [8, 15, 22, 29]) {
    const top = 41 - Math.floor((x - 5) * 0.6);
    fill(x, top, 1, 47, '#686269');
  }
  polygon([[5, 98], [35, 75], [35, 94], [5, 115]], '#6f6867');
  fill(35, 10, 2, 84, '#47454d');
  fill(35, 69, 135, 25, wall);
  fill(35, 69, 135, 2, trim);
  fill(35, 88, 135, 1, '#817776');
  fill(35, 91, 135, 3, '#514d52');
  for (const x of [43, 73, 102, 131, 160]) fill(x, 72, 1, 16, '#58555b');
  fill(132, 38, 27, 53, '#514d54');
  fill(134, 36, 24, 49, '#77706e');
  fill(134, 36, 24, 2, trim);
  fill(134, 39, 1, 45, '#918781');
  fill(155, 38, 3, 47, '#635e61');
  polygon([[5, 98], [35, 75], [35, 77], [5, 100]], trim);
}

function drawThemedFloor({ fill, polygon, dot }, art) {
  const { floor, mat, accent, style } = art;
  polygon([[5, 115], [35, 94], [170, 94], [170, 118], [141, 139], [5, 139]], floor);
  const floorRows = style === 'brick' ? [99, 106, 114, 122, 129] : [102, 114, 126];
  for (const [i, y] of floorRows.entries()) {
    const left = Math.max(5, 35 - Math.floor((y - 94) * 1.42));
    const right = y < 117 ? 170 : 170 - Math.floor((y - 117) * 1.4);
    fill(left, y, right - left, 1, shade(floor, -14));
    if (style === 'brick' || style === 'roof') {
      for (let x = 24 + (i % 2) * 13; x < right - 5; x += 28) {
        if (x > left + 2) fill(x, y - 4, 1, 4, shade(floor, -12));
      }
    }
  }
  for (const [i, x, y] of [[0, 37, 105], [1, 28, 117], [2, 14, 125], [3, 44, 130], [4, 66, 112], [5, 118, 99], [6, 55, 122]]) {
    fill(x, y, style === 'brick' ? 7 : 2, 1, shade(floor, i % 2 ? -10 : 16));
    dot(x + 3, y + 2, shade(floor, 11));
  }
  if (style === 'roof') {
    fill(19, 122, 18, 1, '#78898d');
    fill(14, 123, 20, 1, '#6e8388');
    fill(19, 124, 10, 1, '#8e9b99');
    fill(46, 104, 11, 1, '#8c9a95');
  }

  polygon([[83, 104], [167, 104], [166, 116], [143, 133], [60, 133], [60, 124]], shade(mat, -27));
  polygon([[83, 103], [166, 103], [165, 115], [142, 131], [60, 131], [60, 123]], mat);
  polygon([[82, 105], [164, 105], [163, 114], [141, 129], [62, 129], [62, 124]], shade(mat, 5));
  fill(63, 129, 78, 1, shade(accent, style === 'night' ? -86 : -48));
  if (style === 'night' || style === 'champion') {
    fill(117, 106, 44, 1, shade(accent, style === 'night' ? -76 : -46));
    polygon([[146, 119], [151, 119], [139, 127], [134, 127]], shade(accent, -58));
  } else {
    for (const x of [70, 74, 78]) fill(x, 126, 3, 1, shade(mat, -12));
  }
  polygon([[79, 120], [98, 120], [95, 122], [76, 122]], shade(mat, -13));
  polygon([[5, 136], [141, 136], [170, 115], [170, 119], [142, 140], [5, 140]], shade(floor, -35));
  fill(5, 136, 137, 1, shade(floor, -6));
}

function drawThemePoster({ polygon, fill }, { style, accent }) {
  const { x, y } = LAYOUT.poster;
  const frame = style === 'roof' ? '#a58b73' : style === 'night' ? '#779b99' : '#c6aa82';
  const paper = style === 'roof' ? '#d4ba8f' : style === 'night' ? '#2f4249' : '#e1c49a';
  const inks = { brick: '#873f37', night: '#a9cfc5', roof: '#6e564c', champion: '#64674e' };
  const ink = inks[style];
  const quad = (l, t, r, b, color) => {
    const slope = (u) => Math.floor((17 - u) / 3);
    polygon([[x + l, y + t + slope(l)], [x + r, y + t + slope(r)],
      [x + r, y + b + slope(r)], [x + l, y + b + slope(l)]], color);
  };
  quad(1, 1, 18, 34, '#242527');
  quad(0, 0, 17, 32, frame);
  quad(1, 1, 16, 31, paper);
  quad(3, 5, 14, 22, ink);
  if (style === 'champion') {
    fill(x + 8, y + 11, 2, 10, accent);
    fill(x + 5, y + 14, 8, 2, accent);
    fill(x + 6, y + 16, 6, 1, accent);
  } else if (style === 'roof') {
    quad(4, 10, 13, 12, '#d6aa78');
    quad(4, 16, 13, 17, '#d6aa78');
    quad(4, 20, 13, 21, '#d6aa78');
  } else {
    polygon([[x + 5, y + 20], [x + 8, y + 11], [x + 13, y + 10],
      [x + 10, y + 16], [x + 11, y + 18]], paper);
  }
  quad(3, 24, 14, 25, ink);
  quad(3, 27, 10, 28, ink);
}

function drawThemeFixture({ fill, polygon, dot }, { style, accent, trim }) {
  if (style === 'brick') {
    polygon([[121, 70], [121, 30], [126, 22], [135, 17], [151, 17], [160, 22],
      [165, 30], [165, 70]], '#4a3934');
    polygon([[124, 67], [124, 31], [130, 23], [137, 20], [149, 20],
      [156, 24], [162, 31], [162, 67]], '#b28465');
    polygon([[127, 64], [127, 32], [132, 26], [138, 23], [148, 23],
      [155, 27], [159, 33], [159, 64]], '#b99b79');
    fill(128, 45, 30, 2, '#665347');
    fill(142, 23, 2, 42, '#68594d');
    fill(122, 67, 42, 2, accent);
    polygon([[129, 70], [160, 70], [156, 88], [109, 88]], '#896454');
  } else if (style === 'night') {
    fill(120, 19, 44, 25, '#3b6266');
    fill(123, 21, 38, 21, '#273e46');
    fill(125, 24, 34, 14, '#527b7f');
    fill(126, 25, 32, 12, '#293c43');
    const pulse = [33, 33, 29, 29, 35, 35, 27, 27, 31, 31];
    for (const [i, y] of pulse.entries()) {
      const x = 128 + i * 3;
      fill(x, y, 3, 1, accent);
      if (i > 0) {
        const previous = pulse[i - 1];
        fill(x, Math.min(y, previous), 1, Math.abs(y - previous) + 1, accent);
      }
    }
    fill(127, 43, 30, 2, '#649091');
  } else if (style === 'champion') {
    fill(120, 20, 44, 25, '#38382f');
    fill(121, 20, 42, 1, trim);
    fill(121, 21, 1, 22, trim);
    for (const [x, y] of [[130, 28], [132, 32], [135, 35], [138, 37], [153, 28], [151, 32],
      [148, 35], [145, 37]]) fill(x, y, 2, 2, accent);
    polygon([[142, 25], [147, 30], [142, 35], [137, 30]], accent);
    dot(142, 29, '#ece0a9');
    fill(135, 40, 15, 1, trim);
  }

  // All mounting plates meet the existing chain anchor at (146, 52).
  const width = style === 'roof' ? 19 : 15;
  const left = 146 - Math.floor(width / 2);
  fill(left, 47, width, 5, style === 'champion' ? '#5a4d34' : '#292d2d');
  fill(left + 1, 47, width - 2, 1, trim);
  fill(144, 50, 5, 3, '#1c2223');
  dot(left + 2, 49, '#b4a890');
  dot(left + width - 3, 49, '#b4a890');
}

export function renderRoom(themeArt = DEFAULT_THEME) {
  if (!themeArt.style || themeArt.style === 'concrete') return renderConcrete();
  const room = surface(RW, RH);
  room.fill(0, 0, RW, RH, '#171a1c');
  if (themeArt.style === 'roof') drawRooftop(room, themeArt);
  else drawIndoorWalls(room, themeArt);
  drawThemedFloor(room, themeArt);
  drawThemePoster(room, themeArt);
  drawThemeFixture(room, themeArt);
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

// ── 가구 (LAYOUT.furniture[style] 에 바닥을 맞춰 놓음) — 상품 목록 · 가격은 서버 lib/room/items.js
//   art.style: 'weights' 덤벨 랙 + 케틀벨 (body · accent) | 'sofa' 소파 (body) | 'bed' 침대 (wood · cover) | 'rower' 로잉머신 (body · accent)
//   poke = 1 이면 누른 반응 (덤벨 들썩 · 소파 쿠션 꺼짐 · 이불 들썩), 2 = 캐릭터가 쓰는 중 (덤벨 하나를 들고 감)
//   로잉머신은 poke = 좌석이 앞으로 미끄러진 점 수 (0 = 가장 뒤)
const DEFAULT_FURNITURE = { style: 'weights', body: '#2f3336', accent: '#9d3746' };

function drawWeights({ fill, dot }, art, poke) {
  const body = art.body, light = shade(body, 34), steel = '#8d918c';
  const bell = (x, y, plate) => { // 덤벨 하나 (가로 9)
    fill(x, y, 3, 5, OUTLINE); fill(x + 6, y, 3, 5, OUTLINE);
    fill(x, y + 1, 3, 3, plate); fill(x + 6, y + 1, 3, 3, plate);
    dot(x, y + 1, shade(plate, 30)); dot(x + 6, y + 1, shade(plate, 30));
    fill(x + 3, y + 2, 3, 1, steel);
  };
  // 랙: 위 · 아래 봉 + 다리
  fill(1, 7, 2, 15, '#1d2022'); fill(25, 7, 2, 15, '#1d2022');
  fill(0, 7, 28, 2, '#3a3e41'); fill(0, 7, 28, 1, '#5b6062');
  fill(0, 14, 28, 2, '#3a3e41'); fill(0, 14, 28, 1, '#5b6062');
  if (poke < 2) bell(3, 2 - poke, body);
  bell(15, 2, art.accent);
  bell(9, 9, shade(body, -8));
  // 케틀벨 (바닥)
  const k = poke === 1 ? 1 : 0;
  fill(32, 8 - k, 6, 1, OUTLINE); fill(31, 9 - k, 1, 3, OUTLINE); fill(38, 9 - k, 1, 3, OUTLINE);
  fill(31, 12 - k, 8, 10, OUTLINE); fill(30, 13 - k, 10, 8, OUTLINE);
  fill(31, 13 - k, 8, 8, body); fill(32, 14 - k, 2, 3, light); fill(37, 15 - k, 1, 5, shade(body, -12));
  fill(33, 17 - k, 4, 2, art.accent);
}
function drawSofa({ fill }, art, poke) {
  const body = art.body, light = shade(body, 22), side = shade(body, -14), dark = shade(body, -26);
  fill(4, 23, 2, 3, '#151617'); fill(44, 23, 2, 3, '#151617');
  fill(3, 0, 44, 15, OUTLINE); fill(4, 1, 42, 13, body); fill(4, 1, 42, 1, light); fill(25, 2, 1, 11, dark);
  fill(2, 13, 46, 11, OUTLINE);
  fill(3, 14 + poke, 44, 3 - poke, light); fill(3, 17, 44, 6, side); fill(25, 14, 1, 3, dark);
  fill(0, 7, 7, 17, OUTLINE); fill(1, 8, 5, 15, body); fill(1, 8, 5, 1, light);
  fill(43, 7, 7, 17, OUTLINE); fill(44, 8, 5, 15, side); fill(44, 8, 5, 1, body);
}
function drawBed({ fill }, art, poke) {
  const wood = art.wood, cover = art.cover;
  fill(2, 21, 3, 3, shade(wood, -24)); fill(51, 21, 3, 3, shade(wood, -24));
  fill(6, 17, 44, 5, OUTLINE); fill(7, 18, 42, 3, shade(wood, -16));
  fill(6, 10, 44, 8, OUTLINE); fill(7, 11, 42, 6, '#c9c0b0'); fill(7, 16, 42, 1, '#a39a8c');
  fill(8, 7, 11, 5, OUTLINE); fill(9, 8, 9, 3, '#ddd5c6'); fill(9, 10, 9, 1, '#b5ad9f');
  fill(20, 9 - poke, 30, 10 + poke, OUTLINE); fill(21, 10 - poke, 28, 8 + poke, cover);
  fill(21, 10 - poke, 28, 1, shade(cover, 22)); fill(21, 17, 28, 1, shade(cover, -22)); fill(25, 11 - poke, 2, 6 + poke, shade(cover, -12));
  fill(0, 0, 7, 22, OUTLINE); fill(1, 1, 5, 20, wood); fill(1, 1, 5, 1, shade(wood, 26)); fill(5, 2, 1, 19, shade(wood, -16));
  fill(49, 8, 7, 14, OUTLINE); fill(50, 9, 5, 12, wood); fill(50, 9, 5, 1, shade(wood, 26));
}
// 로잉머신 (옆모습, 오른쪽이 앞 = 플라이휠): 긴 레일 · 좌석 · 발판 · 손잡이 걸이
function drawRower({ fill, dot }, art, slide) {
  const body = art.body, light = shade(body, 30), steel = '#8d918c';
  fill(4, 12, 44, 2, OUTLINE); fill(5, 12, 42, 1, light);             // 레일
  fill(2, 13, 4, 2, OUTLINE); fill(46, 13, 6, 2, OUTLINE);            // 뒤 · 앞 받침
  fill(40, 1, 13, 13, OUTLINE); fill(41, 2, 11, 11, body);            // 플라이휠 통
  fill(43, 4, 7, 7, shade(body, -10)); fill(45, 6, 3, 3, art.accent); // 바람 구멍 · 가운데
  dot(42, 2, light); fill(41, 2, 11, 1, light);
  fill(35, 7, 2, 5, OUTLINE); fill(36, 8, 3, 2, steel);               // 발판
  fill(39, 5, 2, 1, steel);                                            // 손잡이 (걸려 있음)
  const sx = 12 + slide;                                               // 좌석
  fill(sx, 8, 10, 4, OUTLINE); fill(sx + 1, 9, 8, 2, art.accent); fill(sx + 1, 9, 8, 1, shade(art.accent, 24));
}
const FURNITURE = { weights: [40, 22, drawWeights], sofa: [50, 26, drawSofa], bed: [56, 24, drawBed], rower: [54, 15, drawRower] };

// 침대에 누웠을 때 목부터 발까지 덮은 이불 (방 좌표 x · y 에 놓음) — 몸 모양 낮은 덩어리 (가슴 · 발끝이 살짝 솟음), 침대 옆으로 늘어짐
export function renderBedCover(art = { wood: '#5d4438', cover: '#7f3a44' }) {
  const w = 32, h = 20, { polygon, fill, data } = surface(w, h), cover = art.cover;
  polygon([[0, 19], [0, 5], [2, 2], [9, 1], [17, 3], [24, 3], [28, 0], [31, 2], [31, 19]], OUTLINE);
  polygon([[1, 19], [1, 6], [3, 3], [9, 2], [17, 4], [24, 4], [28, 1], [30, 3], [30, 19]], cover);
  fill(4, 3, 6, 1, shade(cover, 22)); fill(25, 3, 4, 1, shade(cover, 22));
  fill(1, 14, 30, 5, shade(cover, -22)); // 매트리스 아래로 늘어진 부분
  fill(13, 5, 1, 9, shade(cover, -12));
  const bed = LAYOUT.furniture.bed;
  return { x: bed.x + 18, y: bed.floor - 26, w, h, data };
}

// 방에 놓인 가구가 차지하는 칸 (누르는 칸 · 그리는 자리)
// pos = { x, floor } 회원이 옮긴 자리 (없으면 LAYOUT 기본 자리)
export function furnitureBox(style, pos) {
  const [w, h] = FURNITURE[style] || FURNITURE.weights, { x, floor } = pos || LAYOUT.furniture[style] || LAYOUT.furniture.weights;
  return { x, y: floor - h, w, h };
}
// 가구를 놓을 수 있는 자리로 맞춤 → { x, floor, ok }
//   바닥 = 뒷벽 밑(92) ~ 앞 끝(136), 방 양옆 안, 왼쪽 벽 밑 비스듬한 선(x 5 → 115, x 36 → 89)보다 앞
//   ok = false: 캐릭터 · 샌드백을 앞에서 가림 (그 앞 바닥이면서 누르는 칸과 겹침)
const FLOOR_TOP = 92, FLOOR_BOTTOM = 136;
const wallFloor = (x) => Math.round(115 - (x - 5) * 0.84);
export function fitSpot(style, pos) {
  const { w, h } = furnitureBox(style);
  const x = Math.round(Math.max(1, Math.min(RW - 1 - w, pos.x)));
  const floor = Math.round(Math.max(FLOOR_TOP, wallFloor(x), Math.min(FLOOR_BOTTOM, pos.floor)));
  const box = { x, y: floor - h, w, h }, hit = (r) => box.x < r.x + r.w && r.x < box.x + box.w && box.y < r.y + r.h && r.y < box.y + box.h;
  const bag = LAYOUT.bag.hit;
  return { x, floor, ok: !(floor > LAYOUT.char.y && hit(LAYOUT.char.hit)) && !(floor > bag.y + bag.h && hit(bag)) };
}

export function renderFurniture(art = DEFAULT_FURNITURE, poke = 0) {
  const [w, h, draw] = FURNITURE[art.style] || FURNITURE.weights;
  const s = surface(w, h);
  draw(s, art, Number(poke) || 0);
  return { w, h, data: s.data };
}
