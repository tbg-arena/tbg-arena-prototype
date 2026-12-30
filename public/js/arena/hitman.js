// 경기 캐릭터 꾸미기: 히트맨 시트(Sayleok 체험판, 102×67 칸)를 프레임마다 훑어 회원 장비대로 색 · 헤어 · 상의를 바꾼 시트를 만든다
// 시트는 11색뿐 — 색마다 역할이 정해져 있어 부위를 정확히 찾을 수 있다 (외곽선 없음, 가장 어두운 색 = 머리카락)
export const CW = 102, CH = 67;
const K = (r, g, b) => `${r},${g},${b}`;
const P = {
  hair: K(24, 21, 38), skinL: K(255, 206, 147), skinM: K(221, 133, 92), skinD: K(183, 79, 73),
  glove: K(181, 29, 56), gloveD: K(125, 27, 73), blue: K(34, 92, 153), navy: K(30, 35, 112),
  g1: K(185, 211, 214), g2: K(135, 160, 174), white: K(250, 239, 230),
};
const SKIN = new Set([P.skinL, P.skinM, P.skinD]);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// 그늘 색 = 본색을 어둡게. 거의 검은 장비(세 값 모두 64 미만 — 남색처럼 한 값이 큰 색은 제외)는 더 어둡게 해도 티가 안 나서(주름 · 입체감이 사라짐) 반대로 밝은 하이라이트
const darken = (c, t) => c.map((v) => Math.round(v * (1 - t)));
const shade = (c, t) => (Math.max(...c) < 64 ?c.map((v) => Math.round(v + (255 - v) * t * 0.5)) : darken(c, t));
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const isTrim = (k) => k === P.g1 || k === P.g2, isGlove = (k) => k === P.glove || k === P.gloveD, isBlue = (k) => k === P.blue || k === P.navy;

// 왼손 · 오른손은 몸이 반대로 돈다: 오른손(밝은 팔)은 가슴을 보이며 당겼다가 등을 보이며 치고, 왼손(어두운 팔)은 등을 보이며 당겼다가 가슴을 보이며 친다
// 시트에는 펀치마다 한쪽 손뿐이라, 다른 줄의 몸통 · 팔 · 궤적을 겹쳐 없는 쪽을 만들어 시트 밑에 덧붙인다 (arena.js HROW 22~25)
// 조각 = { from: [줄, 칸], box: [x0, y0, x1, y1], cut: 뺄 자리, part: 'trail' 흰 궤적만 | 'arm' 살 · 글러브만, tone: 'L' 밝은 팔 | 'D' 어두운 팔로, dx, dy, flip: 위아래 뒤집기(y → flip - y) }
const RIGHT_REACH = [62, 24, 101, 37], LEFT_REACH = [61, 24, 101, 37];
const PIECED = [
  [ // 스트레이트(오른손)
    [{ from: [11, 0] }], [{ from: [11, 1] }],
    [{ from: [8, 2], part: 'trail', dx: -7, dy: -3 }, { from: [17, 0], cut: RIGHT_REACH }, { from: [8, 2], box: [67, 28, 101, 38], part: 'arm', tone: 'L', dx: -7, dy: -3 }],
    [{ from: [8, 3], part: 'trail', dx: -6, dy: -2 }, { from: [17, 0], cut: RIGHT_REACH }, { from: [8, 3], box: [66, 28, 101, 38], part: 'arm', tone: 'L', dx: -6, dy: -2 }],
    [{ from: [17, 1] }],
  ],
  [ // 왼손 훅
    [{ from: [8, 0] }], [{ from: [8, 1] }],
    [{ from: [10, 2], part: 'trail', dx: 4, dy: -3 }, { from: [16, 0] }], [{ from: [10, 3], part: 'trail', dx: 4, dy: -6 }, { from: [16, 1] }], [{ from: [16, 1] }],
  ],
  [ // 왼손 어퍼컷: 주먹을 아래로 당겼다가 올려 친다
    [{ from: [8, 0], cut: [28, 24, 42, 37] }, { from: [8, 0], box: [28, 24, 42, 37], flip: 63 }], [{ from: [8, 1], cut: [28, 24, 43, 37] }, { from: [8, 1], box: [28, 24, 43, 37], flip: 63 }],
    [{ from: [9, 2], part: 'trail' }, { from: [16, 0], cut: LEFT_REACH }, { from: [9, 2], box: [56, 14, 101, 25], part: 'arm', tone: 'D', dy: 2 }, { from: [9, 2], box: [61, 26, 101, 31], part: 'arm', tone: 'D', dy: 2 }],
    [{ from: [9, 3], part: 'trail' }, { from: [16, 0], cut: LEFT_REACH }, { from: [9, 3], box: [59, 14, 101, 23], part: 'arm', tone: 'D', dy: 2 }, { from: [9, 3], box: [61, 24, 101, 30], part: 'arm', tone: 'D', dy: 2 }],
    [{ from: [16, 1] }],
  ],
  // 오른손 훅: 원본에 팔은 밝은데 글러브만 어두운 칸이 있어 맞춤
  [[24, 22, 40, 34], [24, 22, 41, 34], [58, 28, 72, 41], [58, 28, 72, 41], [57, 30, 72, 40]].map((box, i) => [{ from: [10, i] }, { from: [10, i], box, part: 'arm', tone: 'L' }]),
];
export function withHands(img) {
  const W = img.width, c = document.createElement('canvas'); c.width = W; c.height = img.height + PIECED.length * CH;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const id = g.getImageData(0, 0, W, c.height), d = id.data, inBox = (b, x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
  const at = (row, cell, x, y) => { const i = ((row * CH + y) * W + cell * CW + x) * 4; return y < CH && d[i + 3] ? K(d[i], d[i + 1], d[i + 2]) : null; };
  PIECED.forEach((cells, r) => cells.forEach((layers, cell) => {
    for (const { from: [row, col], box, cut, part, tone, dx = 0, dy = 0, flip } of layers) for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      let k = at(row, col, x, y);
      if (!k || (box && !inBox(box, x, y)) || (cut && inBox(cut, x, y)) || (part === 'trail' && k !== P.white)) continue;
      const cuff = isTrim(k), skin = SKIN.has(k);
      if (part === 'arm' && !skin && !isGlove(k) && !cuff) continue;
      if (tone === 'L') k = isGlove(k) ? P.glove : cuff ? P.g1 : k === P.skinD ? (at(row, col, x, y + 1) === P.skinD ? P.skinL : P.skinM) : k;
      if (tone === 'D') k = isGlove(k) ? P.gloveD : cuff ? P.g2 : P.skinD;
      const tx = x + dx, ty = (flip === undefined ? y : flip - y) + dy;
      if (tx >= 0 && tx < CW && ty >= 0 && ty < CH) d.set([...k.split(',').map(Number), 255], (((img.height / CH + r) * CH + ty) * W + cell * CW + tx) * 4);
    }
  }));
  g.putImageData(id, 0, 0);
  return c;
}

// kit = { gloves, trunks, shoes, boxy?(박스핏 — 트렁크 밑단을 허벅지로 2줄 늘림), top?, topKind?: 'tank' | 'bra',
//         cuff?(글러브 손목), accent?(투톤 글러브 두 번째 색), band?(트렁크 허리 밴드), trim?(트렁크 옆선 · 밑단), sole?(복싱화 밑창) — 없으면 히트맨 회색 그대로
//         shoeH?: 'high' | 'mid' | 'low'(복싱화 높이), shoeAccent?(복싱화 사선), print?(상의 가슴 프린트), collar?(상의 목깃)
//         hair: 'spiky'|'buzz'|'bald'|'blond'|'mohawk'|'ponytail'|'bob'|'bun'|'bandana'|'bandana-f'|'long'|'cornrow', hairColor?, tie? }
export function customize(sheetImg, kit) {
  const W = sheetImg.width, H = sheetImg.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.drawImage(sheetImg, 0, 0);
  const id = g.getImageData(0, 0, W, H), d = id.data;
  const tpl = scalpTemplate(d, W); // 칸을 꾸미기 전(원본)에서 뜸
  const swap = !['spiky', 'bald'].includes(kit.hair || 'spiky'), raw = swap && d.slice(); // 삐죽머리 · 빡빡이는 어느 칸이든 원본 모양으로 충분
  for (let cy = 0; cy < H / CH; cy++) for (let cx = 0; cx < W / CW; cx++) frame(d, W, cx * CW, cy * CH, kit, cy, cx, tpl);
  if (swap) swapHeads(d, raw, W, kit, tpl);
  g.putImageData(id, 0, 0);
  return c;
}
// 경기 종료 칸(KO 로 눕는 7,0 · 승리 21,0~3): 고개를 숙이거나 돌린 그림이라 아래 헤어 규칙(똑바로 선 옆모습 기준)이 깨진다
// → 얼굴이 다 보이는 옆모습 머리 하나(얼굴 맞기 18,2)만 떼어 꾸민 뒤, 원래 머리를 지우고 그 자리에 붙인다
// at: 떼어 온 머리의 칸 → 붙일 칸. 7,0 은 arena.js 가 왼쪽으로 90° 눕혀 그리므로 오른쪽으로 90° 돌려 붙여 두면 화면에서 바로 보인다
// face: 머리카락과 함께 지울 원래 얼굴 피부 자리 (팔 · 어깨는 남긴다)
const HEAD = { row: 18, cell: 2, x0: 40, x1: 51, y0: 19, y1: 27 };
const up = (dx) => ({ at: (x, y) => [x + dx, y + 1], face: (x, y) => y <= 27 && x >= dx + 40 && x <= dx + 48 });
const HEAD_AT = {
  '7,0': { at: (x, y) => [78 - y, x - 15], face: (x, y) => x >= 53 && y >= 31 && y <= 35 },
  '21,0': up(11), '21,1': up(10), '21,2': up(5), '21,3': up(6),
};
function swapHeads(d, raw, W, kit, tpl) {
  const px = (cx, cy, x, y) => ((cy * CH + y) * W + cx * CW + x) * 4;
  const head = new Uint8ClampedArray(CW * CH * 4);
  for (let y = HEAD.y0; y <= HEAD.y1; y++) for (let x = HEAD.x0; x <= HEAD.x1; x++) {
    const i = px(HEAD.cell, HEAD.row, x, y);
    head.set(raw.subarray(i, i + 4), (y * CW + x) * 4);
  }
  frame(head, CW, 0, 0, kit, -1, 0, tpl); // 줄 -1 = 몸 없이 머리만
  for (const [key, { at, face }] of Object.entries(HEAD_AT)) {
    const [cy, cx] = key.split(',').map(Number);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const i = px(cx, cy, x, y), k = K(raw[i], raw[i + 1], raw[i + 2]);
      if (raw[i + 3] && (k === P.hair || (SKIN.has(k) && face(x, y)))) d[i + 3] = 0;
    }
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const i = (y * CW + x) * 4, [tx, ty] = at(x, y);
      if (head[i + 3] && tx >= 0 && ty >= 0 && tx < CW && ty < CH) d.set(head.subarray(i, i + 4), px(cx, cy, tx, ty));
    }
  }
}
// 눈: 원본은 눈을 머리카락과 같은 색으로 그렸다 → 바로 위가 피부인 머리카락 칸
// (머리 앞쪽 절반 · 꼭대기에서 3칸 아래부터만: 맞을 때 머리를 숙이면 어깨 피부 밑 머리카락이 눈으로 잘못 잡힘). 눈이 안 보이는 칸(막기 등)은 []
function eyesOf(hair, col) {
  const xs = hair.map((p) => p[0]), hy0 = Math.min(...hair.map((p) => p[1])), hcx = Math.round((Math.min(...xs) + Math.max(...xs)) / 2);
  return hair.filter(([x, y]) => x >= hcx - 1 && y > hy0 + 2 && SKIN.has(col(x, y - 1)));
}
// 두피가 단단한 머리 (빡빡이 · 스포츠 · 금태양 · 모히칸 · 콘로우 · 남자 두건)
// 원본 머리카락은 칸마다 앞쪽 삐침 · 안쪽 모양이 흔들리게 그려져 있어서(눈 기준 뒤통수 -7 · 정수리 -6 은 고정), 그 윤곽을 따라 두피를 그리면 두피가 찰랑거림
// → 서기 0칸의 머리카락 모양 하나를 눈 기준 상대 위치로 떼어 두고, 칸마다 그 칸의 눈 위치에 붙인다
const RIGID = new Set(['bald', 'mohawk', 'buzz', 'blond', 'cornrow', 'bandana']);
// 금태양 탈색 금발 3단 (상점 그림과 같은 계열): 안 · 아랫경계(진하게) · 윗선과 삐침 끝(밝게)
const GOLD = { body: hex('#e8b53a'), dark: hex('#9c6b1e'), light: hex('#fbe38a') };
function scalpTemplate(d, W) {
  const col = (x, y) => { if (x < 0 || y < 0 || x >= CW || y >= CH) return null; const i = (y * W + x) * 4; return d[i + 3] ? K(d[i], d[i + 1], d[i + 2]) : null; };
  const hair = [];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (col(x, y) === P.hair) hair.push([x, y]);
  const eyes = hair.length ? eyesOf(hair, col) : [];
  if (!eyes.length) return null;
  const ax = Math.max(...eyes.map((p) => p[0])), ay = Math.min(...eyes.map((p) => p[1])), isEye = new Set(eyes.map(([x, y]) => x + ',' + y));
  return hair.filter(([x, y]) => !isEye.has(x + ',' + y)).map(([x, y]) => [x - ax, y - ay]);
}
// 고개를 젖히거나 푹 숙인 칸 '줄,칸' (시트 줄 순서는 arena.js HROW: 6 = 바디 맞기, 7 = 다운, 14 = 스웨이, 15 = 더킹, 18 = 얼굴 맞기, 19 = 어퍼 맞기)
// 머리 모양 규칙은 똑바로 선 옆모습(왼쪽 = 뒤통수, 위 = 정수리) 기준이라, 이 칸들에선 원본 머리 모양에 색만 입힌다
const BENT = new Set(['6,1', '6,2', '7,0', '7,1', '7,2', '7,3', '7,4', '7,5', // 다운 0 · 5 는 고개가 턱 높이까지 내려와 단발 뒷머리가 턱을 덮음
  '14,0', '14,1', '14,2', '15,0', '15,1', '18,0', '19,0']);
const LOW = new Set([6, 7, 15]); // 머리가 어깨 높이로 내려오는 줄 (바디 맞기 · 다운 · 더킹)

function frame(d, W, ox, oy, kit, row, cell, tpl) {
  const bent = BENT.has(row + ',' + cell), low = LOW.has(row), back = row === 14 || row === 18, lying = row === 14 && cell < 3; // back = 몸을 뒤로 젖힌 줄, lying = 거의 누운 칸
  const idx = (x, y) => ((oy + y) * W + ox + x) * 4;
  const col = (x, y) => { if (x < 0 || y < 0 || x >= CW || y >= CH) return null; const i = idx(x, y); return d[i + 3] ? K(d[i], d[i + 1], d[i + 2]) : null; };
  const put = (x, y, rgb) => { if (x < 0 || y < 0 || x >= CW || y >= CH) return; const i = idx(x, y); if (!rgb) { d[i + 3] = 0; return; } d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255; };
  // 칸 안 그림 범위 · 머리카락 칸
  let bottom = -1, hair = [];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const k = col(x, y); if (!k) continue; bottom = y; if (k === P.hair) hair.push([x, y]); }
  if (bottom < 0) return; // 빈 칸
  const shoeTop = bottom - 9;                              // 맨 아래 9줄 = 신발 (트렁크와 같은 파랑을 씀)
  // 같은 종류 색끼리 이어진 덩어리들
  const blobs = (is) => {
    const seen = new Set(), out = [];
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      if (!is(col(x, y)) || seen.has(x + ',' + y)) continue;
      const pts = [], st = [[x, y]]; seen.add(x + ',' + y);
      while (st.length) {
        const [px, py] = st.pop(); pts.push([px, py]);
        for (const [dx, dy] of N4) { const nx = px + dx, ny = py + dy, key = nx + ',' + ny; if (!seen.has(key) && is(col(nx, ny))) { seen.add(key); st.push([nx, ny]); } }
      }
      out.push(pts);
    }
    return out;
  };
  // 0) 연회색 · 회색 = 장비 테두리 (글러브 손목 · 트렁크 허리 밴드 · 옆선 · 밑단 · 복싱화 밑창). 색을 바꾸기 전에, 덩어리마다 어느 장비에 붙었는지 정한다
  //    글러브 색에 더 많이 닿으면 글러브, 아니면 파랑(트렁크 · 신발)인데 신발 높이면 신발. 장비에 안 닿은 회색은 그대로
  const trim = [];
  for (const pts of blobs(isTrim)) {
    let gl = 0, bl = 0, sy = 0;
    for (const [x, y] of pts) { sy += y; for (const [dx, dy] of N4) { const k = col(x + dx, y + dy); if (isGlove(k)) gl++; else if (isBlue(k)) bl++; } }
    if (!gl && !bl) continue;
    const part = gl > bl ? 'glove' : sy / pts.length >= shoeTop ? 'shoe' : 'trunks';
    for (const [x, y] of pts) trim.push([x, y, col(x, y) === P.g2, part]);
  }
  // 0-1) 투톤 글러브: 글러브 덩어리마다 오른쪽 아래 사선 절반을 두 번째 색으로 (상점 그림과 같은 방향)
  const A = kit.accent && hex(kit.accent), acc = new Set();
  if (A) for (const pts of blobs(isGlove)) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
    const lim = ((Math.max(...xs) - x0) + (Math.max(...ys) - y0) * 0.62) * 0.55;
    for (const [x, y] of pts) if ((x - x0) + (y - y0) * 0.62 > lim) acc.add(x + ',' + y);
  }
  // 1) 글러브 · 트렁크 · 신발 색
  const G = hex(kit.gloves), T = hex(kit.trunks), S = hex(kit.shoes);
  let tTop = 1e9, tx0 = 1e9, tx1 = -1;
  const trunkPx = [], shoePx = [];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const k = col(x, y);
    if (isGlove(k)) { const c = acc.has(x + ',' + y) ? A : G; put(x, y, k === P.gloveD ? shade(c, 0.4) : c); }
    else if (k === P.blue || k === P.navy) {
      const dark = k === P.navy;
      if (y >= shoeTop) { put(x, y, dark ? shade(S, 0.35) : S); shoePx.push([x, y, dark]); }
      else { put(x, y, dark ? shade(T, 0.35) : T); if (y < tTop) tTop = y; trunkPx.push([x, y, dark]); }
    }
  }
  for (let x = 0; x < CW; x++) for (let y = tTop; y <= tTop + 2; y++) { const k = col(x, y); if (k && !SKIN.has(k) && k !== P.hair) { if (x < tx0) tx0 = x; if (x > tx1) tx1 = x; } }
  // 1-0) 장비 테두리 색 (상품 설정에 그 색이 있을 때만). 트렁크는 맨 윗줄 2줄 = 허리 밴드, 나머지 = 옆선 · 밑단
  for (const [x, y, dark, part] of trim) {
    const c = part === 'glove' ? kit.cuff : part === 'shoe' ? kit.sole : y <= tTop + 1 ? kit.band : kit.trim;
    if (c) put(x, y, dark ? shade(hex(c), 0.3) : hex(c));
  }
  // 1-1) 박스핏: 다리(세로 줄)마다 트렁크 맨 아랫칸 밑의 허벅지 피부 2줄을 트렁크로 — 길고 넉넉한 기장
  if (kit.boxy && trunkPx.length) {
    const bot = {}; for (const [x, y] of trunkPx) bot[x] = Math.max(bot[x] ?? -1, y);
    for (const [x, b] of Object.entries(bot)) for (let dy = 1; dy <= 2; dy++) if (SKIN.has(col(+x, b + dy))) put(+x, b + dy, dy === 2 ? shade(T, 0.2) : T);
  }
  // 1-2) 복싱화 높이: 하이컷 = 신발 위 정강이 피부 2줄을 신발 색, 로우컷 = 신발 맨 윗줄을 바로 위 피부 색으로 (미드 = 히트맨 원본 그대로)
  if (shoePx.length && (kit.shoeH === 'high' || kit.shoeH === 'low')) {
    const top = {}; for (const [x, y] of shoePx) top[x] = Math.min(top[x] ?? 1e9, y);
    for (const [x, t] of Object.entries(top)) {
      if (kit.shoeH === 'high') { for (let dy = 1; dy <= 2 && SKIN.has(col(+x, t - dy)); dy++) put(+x, t - dy, dy === 2 ? shade(S, 0.2) : S); }
      else { const up = col(+x, t - 1); if (SKIN.has(up)) put(+x, t, up.split(',').map(Number)); }
    }
  }
  // 1-3) 복싱화 사선 포인트: 신발 덩어리마다 가운데에 앞으로 올라가는 사선 2칸
  if (kit.shoeAccent && shoePx.length) {
    const C = hex(kit.shoeAccent), left = new Map(shoePx.filter((p) => !SKIN.has(col(p[0], p[1]))).map((p) => [p[0] + ',' + p[1], p]));
    for (const start of [...left.keys()]) {
      if (!left.has(start)) continue;
      const st = [left.get(start)], g = new Set(); left.delete(start);
      while (st.length) { const [x, y] = st.pop(); g.add(x + ',' + y); for (const [dx, dy] of N4) { const k = (x + dx) + ',' + (y + dy); if (left.has(k)) { st.push(left.get(k)); left.delete(k); } } }
      if (g.size < 8) continue; // 신발 끝만 보이는 작은 조각은 건너뜀
      const pts = [...g].map((k) => k.split(',').map(Number)), xs = pts.map((p) => p[0]), mid = Math.round((Math.min(...xs) + Math.max(...xs)) / 2), y0 = Math.min(...pts.map((p) => p[1]));
      for (const [x, y] of [[mid, y0 + 2], [mid + 1, y0 + 1]]) if (g.has(x + ',' + y)) put(x, y, C);
    }
  }
  // 2) 상의: 트렁크 바로 위 몸통 피부 (탱크 = 7줄, 스포츠 브라 = 위쪽 3줄만 — 배가 보임, 반팔 티 = 턱 아래부터 + 소매)
  if (kit.top && tTop < 1e9) {
    const Tp = hex(kit.top), TpD = shade(Tp, 0.35), tee = kit.topKind === 'tee';
    // 맞기 · 다운 줄은 머리가 몸통 바로 앞 · 위로 내려와, 머리카락이 시작하는 x 부터 앞(얼굴 · 턱)은 옷을 안 칠함 (소매 번짐 포함)
    const faceX = low && hair.length ? Math.min(...hair.map((q) => q[0])) : 1e9;
    const paint = (x, y) => { if (x >= faceX) return false; const k = col(x, y); if (k === P.skinL || k === P.skinM) { put(x, y, Tp); return true; } if (k === P.skinD) { put(x, y, TpD); return true; } return false; };
    // 몸통 = 트렁크 폭보다 양쪽 1칸 안쪽 (이 자세는 앞팔이 몸통 앞을 지나서, 넓게 칠하면 팔까지 칠해져 긴소매처럼 보임)
    // 어깨는 머리카락 바로 아래부터 (펀치 때 어깨가 턱 높이까지 올라옴). 단 머리 가운데보다 앞쪽(오른쪽) 몇 줄은 얼굴 · 턱이라 비움
    const hy1 = hair.length ? Math.max(...hair.map((q) => q[1])) : tTop - 12, hcx = hair.length ? Math.round((Math.min(...hair.map((q) => q[0])) + Math.max(...hair.map((q) => q[0]))) / 2) : 1e9;
    const chin = hy1 + 1;
    // 맞기 · 다운 줄은 고개가 턱 아래 높이까지 내려와서, 턱 밑까지 올리면 얼굴 아래쪽이 옷 색(마스크처럼)이 됨 → 어깨 높이까지만 (얼굴 쪽은 faceX 가 막음, 가슴부터면 오프숄더처럼 보임)
    const y0 = tee ? (low ? tTop - 10 : Math.min(chin, tTop - 7)) : tTop - 7, y1 = kit.topKind === 'bra' ? tTop - 5 : tTop - 1;
    const done = [];
    // 몸을 뒤로 젖힌 칸 (14 = 스웨이, 18 = 얼굴 맞기): 몸통이 트렁크 바로 위가 아니라 뒤쪽(왼쪽)으로 비스듬히 있음
    // 거의 누운 스웨이(0~2칸)는 머리 오른쪽부터 트렁크까지, 나머지는 턱 밑부터 뒤로 넓게
    if (back && hair.length) {
      const hx = Math.max(...hair.map((q) => q[0])), bra = kit.topKind === 'bra';
      const [xa, xb, ya, yb] = lying ? [hx + 3, bra ? hx + 8 : tx1 - 1, 0, tTop + 6] : [tx0 - 8, tx1 - 1, hy1 + 5, bra ? hy1 + 8 : tTop - 1];
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) if (paint(x, y)) done.push([x, y]);
    }
    // 윗가슴 줄(반팔 티만)은 앞쪽으로 넓게: 펀치 때 몸이 앞(오른쪽)으로 기울어 윗가슴 · 어깨가 트렁크 폭보다 앞으로 나감
    if (!back) for (let y = y0; y <= y1; y++) { const upper = tee && y < tTop - 7; for (let x = upper ? tx0 - 1 : tx0 + 1; x <= (upper ? Math.min(tx1 + 6, y <= hy1 + 3 ? hcx - 1 : hcx + 2) : tx1 - 1); x++) if (paint(x, y)) done.push([x, y]); }
    // 소매: 어깨(몸통 맨 위 4줄)에서 이어진 피부를 3칸까지만 — 어깨에 붙은 위팔만 소매, 몸 앞을 지나는 아래팔 · 주먹 쪽은 맨살
    if (tee && !back) {
      const seen = new Set(done.map(([x, y]) => x + ',' + y));
      let front = done.filter(([, y]) => y <= y0 + 3);
      for (let step = 0; step < 3; step++) {
        const next = [];
        for (const [x, y] of front) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, key = nx + ',' + ny;
          if (ny < y0 || seen.has(key)) continue; // 어깨선 위(목 · 얼굴)로는 안 번짐
          seen.add(key);
          if (paint(nx, ny)) next.push([nx, ny]);
        }
        front = next;
      }
    }
    // 목깃: 몸통 맨 윗줄을 목깃 색 (맞기 · 다운은 고개가 목을 가려서 안 함)
    const on = new Set(done.map(([x, y]) => x + ',' + y));
    if (kit.collar && !low && !back && done.length) { const C = hex(kit.collar), top = Math.min(...done.map((p) => p[1])); for (const [x, y] of done) if (y === top) put(x, y, C); }
    // 가슴 프린트: 가슴 높이 몸통 가운데에서 1칸 앞(오른쪽)에 2×2 — 캐릭터가 작아 로고 글자 대신 프린트 색 점
    // (몸통 앞 끝에 두면 흰 프린트가 바깥 배경과 붙어 옷에 구멍 난 것처럼 보임)
    const py = tTop - 6, row = done.filter(([, y]) => y === py);
    if (kit.print && row.length) { const C = hex(kit.print), xs = row.map((p) => p[0]), fx = Math.round((Math.min(...xs) + Math.max(...xs)) / 2); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (on.has((fx + dx) + ',' + (py + dy))) put(fx + dx, py + dy, C); }
  }
  // 3) 헤어: 원래 머리카락 칸이 머리 위치. 오른쪽을 보므로 왼쪽이 뒤통수
  if (!hair.length) return;
  const HC = hex(kit.hairColor || '#1f1a26'), HD = darken(HC, 0.35); // 머리는 검어도 그늘 = 더 어둡게 (장비 하이라이트 규칙 안 씀)
  const style = kit.hair || 'spiky';
  if (HEAD_AT[row + ',' + cell] && style !== 'spiky' && style !== 'bald') return; // 머리는 swapHeads 가 통째로 바꿔 붙임
  const draw = (pts, rgb) => pts.forEach(([x, y]) => put(x, y, rgb));
  // 머리 범위 · 깎은 머리(cap = 가장자리 1칸 깎기, 삐죽한 끝이 사라져 둥근 머리). 두피형 머리는 머리 모양을 바꾼 뒤 다시 잰다
  let set, has, hx0, hx1, hy0, hy1, hcx, cap;
  const measure = () => {
    set = new Set(hair.map(([x, y]) => x + ',' + y)); has = (x, y) => set.has(x + ',' + y);
    hx0 = 1e9; hx1 = -1; hy0 = 1e9; hy1 = -1;
    for (const [x, y] of hair) { if (x < hx0) hx0 = x; if (x > hx1) hx1 = x; if (y < hy0) hy0 = y; if (y > hy1) hy1 = y; }
    hcx = Math.round((hx0 + hx1) / 2);
    cap = hair.filter(([x, y]) => has(x - 1, y) && has(x + 1, y) && has(x, y - 1) && (has(x, y + 1) || col(x, y + 1)));
  };
  measure();
  // 눈은 어느 머리든 원래 색 그대로 둔다 (머리카락과 같이 지우면 얼굴에 구멍)
  const eyes = eyesOf(hair, col);
  const isEye = new Set(eyes.map(([x, y]) => x + ',' + y));
  // 빡빡이 = 스님 머리: 모든 칸에서 같은 크기의 동그란 머리 (머리카락 윤곽을 안 따름 → 안 흔들림, 고개 숙인 칸도 동그람)
  // 크기 · 위치: 원본을 재 보면 뒤통수 = 눈 -7, 정수리 = 눈 -6 → 머리 = 반지름 5 원
  // 가운데 = 눈에서 (-3.5, -1.5): 원의 가장 넓은 곳이 이마 높이라, 가운데를 눈 바로 뒤(-2.5)에 두면 정수리가 얼굴보다 앞으로 쏠림(앞머리 올린 것처럼)
  // → 덩어리를 뒤로 보내고, 눈 앞선을 넘는 칸은 자름 (이마 = 얼굴 앞선과 일직선, 뒤통수가 둥글게 나옴)
  // 가운데를 반 칸 자리에 두는 이유: 정수리 칸 가운데에 두면 맨 위에 1칸만 혼자 솟음. 반 칸이면 맨 윗줄이 4칸으로 둥긂
  // 고개 숙인 칸은 눈 기준이 없어서 원래 머리카락 덩어리의 가운데. 눈이 가려진 칸은 뒤통수 · 정수리로 눈 위치를 되살림
  if (style === 'bald') {
    const R = 5, up = !bent;
    const ax = eyes.length ? Math.max(...eyes.map((p) => p[0])) : hx0 + 7, ay = eyes.length ? Math.min(...eyes.map((p) => p[1])) : hy0 + 6;
    const cx = up ? ax - 3.5 : hair.reduce((s, p) => s + p[0], 0) / hair.length, cy = up ? ay - 1.5 : hair.reduce((s, p) => s + p[1], 0) / hair.length;
    draw(hair.filter(([x, y]) => !isEye.has(x + ',' + y)), null);
    // 칠하기 (사용자가 준 대머리 복서 참고 그림 방식): 안은 밝은 피부 한 색으로 평평하게, 그림자 · 반짝임 없음
    const L = hex('#ffce93'), M = hex('#dd855c'), head = [], face = [];
    for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy > R * R || isEye.has(x + ',' + y)) continue;
      // 이마 곡선: 눈 앞선에서 수직으로 자르면 이마가 평평한 벽처럼 보임 → 다른 머리의 이마 곡선(아래 4번)과 같은 규칙으로 위로 갈수록 뒤로
      // 눈썹(눈 -2) 줄과 그 위 1줄 = 눈 앞선 (눈 앞 1칸까지 내면 눈 바로 위에 뾰족하게 튀어나옴), 그 위로 2줄마다 1칸씩 뒤로
      if (up && y < ay - 1) { const dy = ay - 2 - y; if (x > ax - (dy < 2 ? 0 : dy < 4 ? 1 : 2)) continue; }
      const k = col(x, y), wasHair = set.has(x + ',' + y);
      // 눈썹 아래 앞쪽 = 얼굴: 원래 그림 그대로. 단 눈보다 뒤에서 머리카락이던 칸은 채움 (안 채우면 눈 옆에 구멍, 눈 앞 삐침 끝을 채우면 점이 떠 보임)
      if (up && y >= ay - 1 && x > ax - 4 && !(wasHair && x <= ax)) { if (k === P.skinM) face.push([x, y]); continue; }
      if (k && !(up && SKIN.has(k))) continue;          // 글러브 · 옷 · 몸은 안 덮음 (고개 숙인 칸은 얼굴 · 목 피부도 그대로)
      put(x, y, L); head.push([x, y]);
    }
    // 얼굴: 원본은 눈 둘레를 머리카락 그늘로 중간 피부로 칠했다 → 민머리엔 그늘이 없으니 밝은 피부로 (둘레는 아래 테두리가 다시 중간 피부)
    draw(face, L); head.push(...face);
    // 테두리: 다른 머리보다 음영을 덜 줌 → 머리 둘레(바깥이 빈 칸) 중 뒤쪽 절반(정수리 뒤 · 뒤통수 · 그 아래)에만 중간 피부 1칸
    // 앞쪽 절반(이마 · 얼굴)은 테두리 없이 밝은 피부 그대로 — 이마 앞선에 테두리를 두르면 눈 바로 위에 어두운 점이 뾰족하게 남음
    const empty = (x, y) => !col(x, y);
    const rim = head.filter(([x, y]) => x <= cx && (empty(x - 1, y) || empty(x + 1, y) || empty(x, y - 1) || empty(x, y + 1)));
    draw(rim, M);
    // 귀: 똑바로 선 옆모습만, 뒤통수 쪽 가운데(눈 5칸 뒤) · 눈 높이에 중간 피부 'ㄱ' 모양 3칸 (위 2칸 + 뒤 아래 1칸 → 귓바퀴)
    // 눈 바로 옆(2칸 뒤)에 두면 작게 볼 때 눈이 하나 더 있거나 멍든 것처럼 보임. 고개 숙인 칸은 귀 방향이 달라 생략
    if (up) {
      const ex = ax - 6, ey = ay, inHead = new Set(head.map(([x, y]) => x + ',' + y));
      for (const [x, y] of [[ex, ey], [ex + 1, ey], [ex, ey + 1]]) if (inHead.has(x + ',' + y)) put(x, y, M);
    }
    return; // 이마 곡선(4) 필요 없음: 원이라 이미 둥긂
  }
  // 두피형 머리 · 똑바로 선 칸: 흔들리는 원래 머리카락을 지우고, 고정 두피 모양(tpl)을 이 칸의 눈 위치에 붙임
  // 눈이 안 보이는 칸(대시 2 · 막기 0)은 눈과 고정 관계인 뒤통수 · 정수리로 (눈 = 뒤통수 +7, 정수리 +6). 글러브 · 옷 칸은 안 덮음
  const hair0 = hair; // 원래 머리카락 자리 (아래 구멍 메우기에서도 봄)
  if (RIGID.has(style) && !bent && tpl) {
    const ax = eyes.length ? Math.max(...eyes.map((p) => p[0])) : hx0 + 7, ay = eyes.length ? Math.min(...eyes.map((p) => p[1])) : hy0 + 6;
    draw(hair.filter(([x, y]) => !isEye.has(x + ',' + y)), null);
    const free = (k) => !k || SKIN.has(k) || k === P.hair;
    hair = [...eyes, ...tpl.map(([dx, dy]) => [ax + dx, ay + dy]).filter(([x, y]) => !isEye.has(x + ',' + y) && free(col(x, y)))];
    measure();
  }
  // 얼굴 앞선 = 눈 바로 앞 칸 (이마 곡선 · 민머리 두피의 기준)
  const front = eyes.length ? Math.max(...eyes.map(([x]) => x)) + 1 : hx1 - 2;
  const eyeY = eyes.length ? Math.min(...eyes.map(([, y]) => y)) : null;
  // 고개를 젖히거나 숙인 칸: 원본 머리 모양 그대로 색만 (눈은 남김). 민머리 계열 = 피부 (가장자리는 그늘), 두건 = 흰 천
  // 삐죽머리는 원래도 원본 모양이라 아래 규칙 그대로. 금태양은 금색 3단(안 · 가장자리 진하게 · 윗선 밝게)으로 피부와 구분
  if (bent && style !== 'spiky') {
    const inner = ([x, y]) => has(x - 1, y) && has(x + 1, y) && has(x, y - 1) && has(x, y + 1);
    // 두피형 머리(스포츠 · 금태양 · 모히칸 · 콘로우 · 남자 두건): 원본 모양을 쓰면 원래 삐죽머리 윤곽이 다시 보여 '머리가 풀리는' 것처럼 보임
    // → 빡빡이처럼 원래 머리 덩어리 가운데에 같은 크기(반지름 5)의 둥근 머리를 그리고, 그 머리 무늬로 칠함 (얼굴 · 몸 · 옷은 안 덮음)
    if (RIGID.has(style)) {
      const R = 5, cx = hair.reduce((s, p) => s + p[0], 0) / hair.length, cy = hair.reduce((s, p) => s + p[1], 0) / hair.length;
      draw(hair.filter(([x, y]) => !isEye.has(x + ',' + y)), null);
      const disk = [];
      for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= R * R && !isEye.has(x + ',' + y) && !col(x, y)) disk.push([x, y]);
      const inDisk = new Set(disk.map(([x, y]) => x + ',' + y));
      const edge = ([x, y]) => N4.some(([dx, dy]) => !col(x + dx, y + dy) && !inDisk.has((x + dx) + ',' + (y + dy)));
      const L = hex('#ffce93'), M = hex('#dd855c'), top = Math.min(...disk.map(([, y]) => y));
      for (const p of disk) {
        const [x, y] = p, e = edge(p);
        put(x, y, style === 'buzz' ? (e ? HC : HC.map((v) => Math.min(255, v + 45))) // 똑바로 선 칸과 같은 회색 털 한 색, 둘레만 어둡게
          : style === 'blond' ? (e ? (y < cy ? GOLD.light : GOLD.dark) : GOLD.body)
          : style === 'cornrow' ? (e ? HC : (y - top) % 3 === 2 ? M : (x + y - top) % 3 === 0 ? HC.map((v) => Math.min(255, v + 55)) : HC) // 똑바로 선 칸과 같은 가로 땋은 줄, 둘레는 검정
          : style === 'mohawk' ? (e && y < cy ? HC.map((v) => Math.min(255, v + 45)) : e ? M : L)
          : (e ? hex('#b9d3d6') : hex('#faefe6'))); // 남자 두건
      }
      return;
    }
    if (style === 'blond') {
      for (const p of hair) if (!isEye.has(p[0] + ',' + p[1])) put(p[0], p[1], !has(p[0], p[1] - 1) ? GOLD.light : inner(p) ? GOLD.body : GOLD.dark);
      return;
    }
    const [c1, c2] = style === 'bald' || style === 'mohawk' ? [hex('#ffce93'), hex('#dd855c')]
      : style === 'bandana' || style === 'bandana-f' ? [hex('#faefe6'), hex('#b9d3d6')] : [HC, HD];
    for (const p of hair) if (!isEye.has(p[0] + ',' + p[1])) put(p[0], p[1], inner(p) || c1 === HC ? c1 : c2);
    return; // 4) 이마 곡선도 똑바로 선 머리 기준이라 건너뜀
  }
  if (style === 'spiky') draw(hair, HC);
  else if (style === 'bald' || style === 'mohawk') {
    // 얼굴 앞선보다 앞으로 뻗은 삐죽머리 끝은 지움 → 앞으로 튀어나온 '부리'가 없는 둥근 두피
    const scalp = hair.filter(([x, y]) => !isEye.has(x + ',' + y) && x <= front);
    const top = Math.min(...scalp.map(([, y]) => y));
    const rowMin = {}, rowMax = {};
    for (const [x, y] of scalp) { rowMin[y] = Math.min(rowMin[y] ?? 1e9, x); rowMax[y] = Math.max(rowMax[y] ?? -1, x); }
    const corner = ([x, y]) => y === top && (x === rowMin[y] || x === rowMax[y]); // 맨 윗줄 양끝을 깎아 둥글게
    draw(hair.filter(([x, y]) => !isEye.has(x + ',' + y) && (x > front || corner([x, y]))), null);
    // 두피 = 얼굴과 같은 밝은 피부색, 그늘은 뒤통수(왼쪽) 끝 1칸만 — 얼굴 · 몸과 같은 명암 규칙
    const skinL = hex('#ffce93'), skinM = hex('#dd855c');
    for (const p of scalp) if (!corner(p)) put(p[0], p[1], p[0] === rowMin[p[1]] ? skinM : skinL);
    // 모히칸의 민 옆머리 = 파르스름하게 깎은 자국. 회색으로 칠하면 헬멧처럼 보여서, 중간 피부색(얼굴 그늘과 같은 색)으로
    // 머리 선 아래(눈 위 2줄 · 이마 앞 2열)는 밝은 피부 그대로
    if (style === 'mohawk') for (const p of scalp) if (!corner(p) && p[1] < (eyeY ?? 1e9) - 2 && p[0] < front - 1) put(p[0], p[1], skinM);
    if (style === 'mohawk') {
      // 옆모습 모히칸: 이마에서 뒤통수까지 정수리를 따라 앞뒤로 난 머리 → 두피 윗선을 따라가는 지느러미 띠
      // 열(x)마다 두피 맨 윗칸 위로 솟게, 정수리(가운데)가 가장 높고 이마 · 뒤통수 쪽으로 낮아짐. 뒤통수 선을 따라 조금 내려옴
      const colTop = {};
      for (const [x, y] of scalp) colTop[x] = Math.min(colTop[x] ?? 1e9, y);
      const xs = Object.keys(colTop).map(Number).sort((a, b) => a - b), x0 = xs[0], x1 = xs.at(-1) - 1; // 맨 앞 1열(이마)은 비움
      // 기본 검은 머리색은 경기장 밤 배경(arena.js ST.night)과 같은 색이라, 솟은 부분을 그 색으로 칠하면 사라지고 윤기 점만 떠 보인다
      // → 솟은 부분은 조금 밝힌 머리색, 맨 윗칸은 더 밝은 윤기색. 정수리 4칸 → 양끝 1칸
      const body = HC.map((v) => Math.min(255, v + 45)), shine = HC.map((v) => Math.min(255, v + 85));
      for (const x of xs) {
        if (x > x1) continue;
        const t = (x - x0) / Math.max(1, x1 - x0), rise = Math.max(1, Math.round(4 - Math.abs(t - 0.45) * 6));
        for (let y = colTop[x] - rise; y <= colTop[x]; y++) put(x, y, y === colTop[x] - rise ? shine : body);
      }
      // 뒤통수: 두피 왼쪽 끝 선을 따라 위에서 절반쯤 내려오게
      const backRows = Object.keys(rowMin).map(Number).sort((a, b) => a - b);
      backRows.slice(0, Math.ceil(backRows.length / 2)).forEach((y) => put(rowMin[y], y, HC));
    }
  }
  else {
    draw(hair.filter(([x, y]) => !isEye.has(x + ',' + y) && !cap.some(([a, b]) => a === x && b === y)), null); // 깎이는 가장자리 지우기 (눈은 남김)
    const capTop = Math.min(...cap.map(([, y]) => y)), skinL = hex('#ffce93'), skinM = hex('#dd855c');
    if (style === 'buzz') {
      // 스포츠머리 = 바짝 깎은 머리: 삐죽머리(검은 덩어리)와 구분되게 (사용자 요청)
      // 색 = 검정보다 밝은 회색 털 한 색 (피부색 점을 섞으면 머리에 구멍 난 것처럼 보임), 뒤통수 쪽 둘레만 한 단계 어둡게
      // 앞머리 선 = 이마 앞 3열 · 아래 줄은 밝은 피부 (삐죽머리는 눈높이까지 덮음)
      const stub = HC.map((v) => Math.min(255, v + 45)), back = Math.min(...cap.map(([x]) => x)), inCap = new Set(cap.map(([x, y]) => x + ',' + y));
      const rimBack = (x, y) => x <= hcx && N4.some(([dx, dy]) => !inCap.has((x + dx) + ',' + (y + dy)));
      for (const [x, y] of cap) put(x, y, x >= front - 3 && y >= capTop + 2 ? skinL : rimBack(x, y) || x === back ? HC : stub);
    }
    else if (style === 'bandana') { draw(cap, HC); cap.filter(([x, y]) => (x + y) % 3 === 0).forEach(([x, y]) => put(x, y, HD)); }
    else if (style === 'cornrow') {
      // 콘로우: 옆에서 보면 이마 → 뒤통수로 땋은 줄 = 머리카락(검정) 부분이 가로줄 (사용자 확인)
      // 땋은 줄 2줄 + 두피가 보이는 가르마 1줄(중간 피부) 반복 → 검정 가로줄이 주가 되고 가르마는 가늘게
      // 땋은 줄엔 3칸마다 밝은 매듭점(땋은 마디), 뒤통수 아래로 짧은 땋은 꼬리 2가닥
      // 정수리 → 뒤통수 윤곽(머리 둘레 칸)과 뒤통수 맨 뒤 2열은 끊김 없는 검정 머리 (땋은 줄이 뒤에서 모임). 가르마 · 매듭점은 그 안쪽에만
      const knot = HC.map((v) => Math.min(255, v + 55)), back = Math.min(...cap.map(([x]) => x)), inCap = new Set(cap.map(([x, y]) => x + ',' + y));
      const rim = (x, y) => N4.some(([dx, dy]) => !inCap.has((x + dx) + ',' + (y + dy))) || x <= back + 1;
      for (const [x, y] of cap) { const r = y - capTop; put(x, y, rim(x, y) ? HC : r % 3 === 2 ? skinM : (x + r) % 3 === 0 ? knot : HC); }
      const low = Math.max(...cap.filter(([x]) => x <= back + 1).map(([, y]) => y));
      for (const x of [back, back + 2]) for (let k = 1; k <= 2; k++) { const c = col(x, low + k); if (!c || SKIN.has(c)) put(x, low + k, k === 2 ? HD : HC); }
    }
    else if (style === 'blond') {
      // 금태양: 윗머리(맨 위 3줄)만 짧고 삐죽한 탈색 금발, 그 아래 옆 · 뒤는 바짝 민 두피(중간 피부, 이마 앞 2열만 밝은 피부)
      // 금발이 피부와 밝기가 비슷해 묻혀서: 안 = 금색 한 덩어리, 윗선 · 삐침 끝 = 밝은 금색, 뒤쪽 아랫경계만 진한 금색 (줄무늬처럼 안 보이게)
      const top = cap.filter(([, y]) => y <= capTop + 2), inTop = new Set(top.map(([x, y]) => x + ',' + y));
      for (const [x, y] of cap) if (y > capTop + 2) put(x, y, x >= front - 2 ? skinL : skinM);
      // 윗선은 금색 그대로 두고 3칸마다만 1칸 솟은 삐침(밝은 금색) — 고르게 다 솟으면 왕관처럼 보임
      for (const [x, y] of top) put(x, y, !inTop.has(x + ',' + (y + 1)) && x < front - 2 ? GOLD.dark : GOLD.body);
      for (const [x, y] of top) if (!inTop.has(x + ',' + (y - 1)) && x % 3 === 0 && !col(x, y - 1)) { put(x, y, GOLD.light); put(x, y - 1, GOLD.light); }
    }
    else {
      // 여자 헤어: 깎은 둥근 머리 + 뒤쪽 덧붙임
      draw(cap, HC); cap.filter(([x, y]) => y === hy0 + 1 && x % 2).forEach(([x, y]) => put(x, y, HC.map((v) => Math.min(255, v + 40)))); // 윤기 점
      const tie = hex(kit.tie || '#e23d6b');
      if (style === 'ponytail') {
        const tail = [[0, 2], [-1, 3], [-1, 4], [-2, 5], [-2, 6], [-2, 7], [-2, 8], [-1, 9]];
        for (const [dx, dy] of tail) { put(hx0 + dx, hy0 + dy, HC); put(hx0 + dx - 1, hy0 + dy, HD); }
        put(hx0, hy0 + 2, tie); put(hx0 + 1, hy0 + 2, tie);
      } else if (row === -1 && (style === 'bob' || style === 'bandana-f' || style === 'long')) {
        // 머리만 따로 꾸미는 칸: 얼굴을 안 가리게 뒤통수 4열만 늘어뜨리고, 맨 끝 줄은 양옆 1칸씩 줄여 둥글게
        const end = hy0 + (style === 'long' ? 15 : 9);
        for (let y = hy0 + 3; y <= end; y++) for (let x = hx0 - 1 + (y === end); x <= hx0 + 2 - (y === end); x++) put(x, y, x <= hx0 - 1 ? HD : HC);
      } else if (style === 'bob' || style === 'bandana-f' || style === 'long') {
        for (let y = hy1 - 1; y <= hy1 + 3; y++) for (let x = hx0 - 1; x <= hcx; x++) { const k = col(x, y); if (!k || SKIN.has(k) || k === P.hair) put(x, y, x <= hx0 ? HD : HC); }
        // 긴 생머리: 단발에서 이어져 등을 덮으며 늘어진 머리. 줄마다 뒤통수 쪽에서 왼쪽으로 가다 몸 그림이 끝나는 곳(등선)을 찾아
        // 등선 바깥 1칸 ~ 안쪽 2칸을 머리로 (피부 · 상의만 덮고 글러브 · 손목은 안 덮음), 끝 2줄은 가늘게
        // 몸이 앞으로 숙여 등이 멀어지면(잽 등) 머리가 몸 뒤로 가려진 것으로 보고 거기서 멈춘다
        if (style === 'long') {
          const Tp = kit.top && hex(kit.top), body = new Set([...SKIN, ...(Tp ? [K(...Tp), K(...shade(Tp, 0.35))] : []), ...(kit.collar ? [K(...hex(kit.collar))] : [])]); // 목깃(등 쪽 윗줄)도 머리가 덮음
          for (let y = hy1, n = 0, px = null; n < 11; y++, n++) {
            let x = hx0 + 1; while (x > hx0 - 6 && col(x, y)) x--;
            if (col(x, y) || (px != null && Math.abs(x - px) > 2)) break;
            const w = n >= 9 ? 1 : 3;
            for (let i = 0; i <= w; i++) { const k = col(x + i, y); if (!k || body.has(k) || k === K(...HC) || k === K(...HD)) put(x + i, y, i ? HC : HD); }
            px = x;
          }
        }
      } else if (style === 'bun') {
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y <= 5) put(hx0 + 2 + x, hy0 - 2 + y, y > 0 ? HD : HC);
        put(hx0 + 1, hy0, tie); put(hx0 + 2, hy0, tie); put(hx0 + 3, hy0, tie);
      }
    }
    // 두건: 정수리 ~ 이마 위쪽 3줄을 흰 천으로 (뒤통수 쪽 1칸은 연회색 그늘) + 뒤통수에 묶은 매듭 끈 두 가닥
    if (style === 'bandana' || style === 'bandana-f') {
      const Wt = hex('#faefe6'), WD = hex('#b9d3d6');
      const cloth = cap.filter(([, y]) => y <= hy0 + 3);
      if (cloth.length) {
        const bx = Math.min(...cloth.map(([x]) => x)), by = Math.max(...cloth.map(([, y]) => y));
        cloth.forEach(([x, y]) => put(x, y, x <= bx ? WD : Wt));
        // 매듭 = 천 뒤 끝 바로 바깥, 끈은 거기서 뒤 아래로 (원본 삐죽머리 끝 기준으로 두면 깎은 머리와 떨어져 떠 보임)
        for (const [dx, dy, dk] of [[-1, -1, 0], [-1, 0, 0], [-2, 0, 1], [-2, 1, 0], [-3, 2, 1]]) put(bx + dx, by + dy, dk ? WD : Wt);
      }
    }
  }
  // 구멍 메우기 (머리를 다 그린 뒤): 원래 머리카락이던 칸 중 비었는데 상하좌우 3칸 이상이 그림인 칸 = 이마 · 눈 옆 얼굴 자리 → 밝은 피부
  // 두피형 머리는 원래 머리카락을 지우고 고정 두피를 붙여서, 둘이 안 겹치는 눈 옆 칸이 투명 구멍으로 남음. 두 번 돌려 2칸짜리 구멍도 메움
  // 눈 앞선부터 앞은 안 메움 (메우면 눈 바로 위에 피부 칸이 뾰족하게 튀어나옴)
  for (let pass = 0; pass < 2; pass++) for (const [x, y] of [...hair0, ...hair]) if (x < front && !col(x, y) && N4.filter(([dx, dy]) => col(x + dx, y + dy)).length >= 3) put(x, y, hex('#ffce93'));
  // 4) 이마 곡선: 옆모습 이마는 눈썹에서 정수리로 갈수록 뒤로 넘어가는데, 원본 앞선은 수직이라 상자 머리처럼 보임
  // 눈썹(눈 2줄 위)보다 위 줄은 얼굴 앞선에서 높이에 따라 1 → 2 → 3칸 뒤로 깎는다 (모든 머리 공통)
  // 눈이 안 보이는 칸(막기 등)은 기준이 없어 건너뛰고, 글러브 칸은 지우지 않음
  if (eyeY == null || bent) return;
  const glove = new Set([K(...G), K(...shade(G, 0.4)), ...(A ? [K(...A), K(...shade(A, 0.4))] : [])]);
  for (let y = eyeY - 3; y >= eyeY - 14; y--) {
    const dy = eyeY - 2 - y, cut = dy < 3 ? 1 : dy < 5 ? 2 : 3;
    if (y < hy0 - 5) break; // 원래 머리 위로는 안 감 (모히칸 능선 · 똥머리 높이까지만)
    // 범위 끝 = 원래 머리카락 끝 (두피형 머리는 고정 두피로 바꿔 hx1 이 짧아져서, 그걸 쓰면 중간까지만 지워 얼굴 앞에 구멍 · 뜬 칸이 남음)
    const end = Math.min(front + 6, Math.max(hx1, ...hair0.map(([hx]) => hx)) + 1);
    for (let x = front - cut + 1; x <= end; x++) { const k = col(x, y); if (k && !glove.has(k)) put(x, y, null); }
  }
  // 눈썹 · 눈 높이에서 얼굴 앞선보다 튀어나온 원래 앞머리 끝: 위를 깎으면 혼자 떠 보여서 같이 지움
  for (const [x, y] of hair) if (y >= eyeY - 2 && y <= eyeY + 1 && x > front && !isEye.has(x + ',' + y)) put(x, y, null);
}

// 회원 장비(look) → 꾸미기 설정. look.gear = 서버 lookFor (arts: 부위별 상점 그림 설정, hairArt: 헤어 그림 이름)
// 상의: 민소매 = 탱크탑, 크롭 · 레이서 = 스포츠 브라, 상의 탈의(bare) = 맨몸, 그 밖(반팔 티) = 반팔 (어깨에서 이어진 위팔만 소매)
const HAIR_OF = { spiky: ['spiky'], buzz: ['buzz'], bald: ['bald'], 'blond-buzz': ['blond'], mohawk: ['mohawk'],
  bob: ['bob'], ponytail: ['ponytail'], bun: ['bun'], bandana: ['bandana-f'], 'bandana-m': ['bandana'], long: ['long'], cornrow: ['cornrow'] }; // 두건: 남 = 짧은 머리 위, 여 = 단발 위
export function kitFromLook(look) {
  const a = look.gear?.arts || {}, F = look.gender === 'F';
  const [hair, hc] = HAIR_OF[look.gear?.hairArt || (F ? 'bob' : 'spiky')] || [F ? 'bob' : 'spiky'];
  const s = a.shirt;
  return {
    gloves: a.gloves?.body || '#ececec', trunks: a.trunks?.body || '#1b2a63', shoes: a.shoes?.body || '#2a2a2a',
    boxy: a.trunks?.boxy,
    cuff: a.gloves?.cuff, accent: a.gloves?.accent, band: a.trunks?.band, sole: a.shoes?.sole,
    shoeH: a.shoes?.height, shoeAccent: a.shoes?.accent, print: s?.bare ? undefined : s?.print, collar: s?.bare ? undefined : s?.collar,
    trim: a.trunks && (a.trunks.stripe || a.trunks.hem || a.trunks.vPanel || a.trunks.body), // 옆선 · 밑단이 없는 트렁크는 몸판 색 (히트맨 원본 회색 줄을 없앰)
    hair, hairColor: hc || (F ? '#4a2f24' : '#1f1a26'),
    top: s?.bare ? undefined : s?.body, topKind: !s || s.bare ? null : s.crop || s.cut === 'racer' ? 'bra' : s.sleeveless ? 'tank' : 'tee', // bare = 상의 탈의 → 맨몸 그대로
  };
}
