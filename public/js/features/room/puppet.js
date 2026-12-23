// 마이룸 가구 자세: 히트맨 그림에서 몸을 부위별로 떼어 관절에 맞춰 붙인다 (소파에 기대앉기 · 로잉 · 덤벨 컬)
//   재료 = 시트의 막기 칸(무릎 꺾인 다리) + bodyBase(팔 없이 선 몸 한 장). 둘 다 회원 장비 색을 입힌 뒤의 그림을 받는다
//   모든 칸이 같은 몸 한 장을 쓰므로 칸이 바뀌어도 몸 · 옷이 떨리지 않는다. 팔은 어깨 · 팔꿈치 · 손을 잇는 관절
//   합친 그림을 파일로 저장하지 않는 이유: 시트가 재배포 금지라 공개 레포에 올릴 수 없음
// 순수 함수: 그림 { w, h, data } 를 받아 같은 모양으로 돌려준다 (DOM 없음)
import { DX, DY } from './art.js';
const CW = 102, CH = 67;
const SKIN = '#ffce93', SKIN_MID = '#dd855c', SKIN_FAR = '#b74f49', STEEL = [141, 145, 140];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// 부위 [x, y, 폭, 높이] + 관절(px, py) — 칸 안 좌표
const LEG_CELL = [1, 5], THIGH = { r: [46, 41, 14, 6], px: 47, py: 44, len: 13 }, SHIN = { r: [56, 45, 8, 10], px: 60, py: 45, len: 10 }, SHOE = { r: [55, 55, 11, 7], px: 60, py: 55 };
export const HEAD = { r: [36, 8, 26, 19], px: 50, py: 27 };
const TORSO = { r: [36, 27, 16, 12], px: 48, py: 39 }, SHOULDER = [-1, -9]; // 엉덩이 기준 어깨

const blank = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
const put = (o, x, y, c) => { if (x < 0 || y < 0 || x >= o.w || y >= o.h) return; const i = (y * o.w + x) * 4; [o.data[i], o.data[i + 1], o.data[i + 2]] = c; o.data[i + 3] = 255; };
// 팔 없이 선 몸 (장비 색을 입히기 전): 머리 · 윗몸 = 덤벨 그림 첫 칸, 다리 = 시트 걷기 줄에서 두 발을 디딘 칸
//   팔이 지나던 자리 · 덤벨 · 얼룩은 피부로 메워서, 장비를 입히면 윗몸 전체가 옷이 된다
export function bodyBase(sheet, curl) {
  const out = blank(CW, CH), at = (img, cx, cy, x, y) => { const i = ((cy * CH + y) * img.w + cx * CW + x) * 4; return img.data[i + 3] ? [img.data[i], img.data[i + 1], img.data[i + 2]] : null; };
  const copy = (img, cx, cy, [x0, y0, w, h], dx, skip) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const c = at(img, cx, cy, x, y); if (c && !skip?.has(c.join())) put(out, x + dx, y, c); } };
  copy(sheet, 2, 4, [36, 39, 18, 4], 0); copy(sheet, 2, 4, [36, 43, 24, 20], 0);
  copy(curl, 0, 0, [45, 15, 14, 13], 1, new Set(['#2c2f33', '#4b5054', '#7b8185'].map((h) => rgb(h).join())));
  for (let y = 28; y <= 38; y++) for (let x = 44; x <= (y < 31 ? 51 : 50); x++) put(out, x, y, rgb(x === 44 && y > 32 ? SKIN_FAR : x === 44 || (x === 45 && y > 32) ? SKIN_MID : SKIN));
  return out;
}
// 뻗은 펀치 칸은 원본이 잔상이라 팔이 고무처럼 길고 글러브가 뭉개져 있다 → 어깨(xs) 앞을 지우고 실제 길이의 팔 + 둥근 글러브를 붙임. 시트 그림을 바로 고침
export const ARM = { xs: 64, tip: 85 }; // tip = 글러브 끝
export function straightArm({ w, data }, cx, cy, { glove, accent, cuff }) {
  const cell = blank(CW, 45), ys = [];
  for (let y = 0; y < 45; y++) for (let x = 0; x < CW; x++) {
    const i = ((cy * CH + y) * w + cx * CW + x) * 4;
    if (!data[i + 3]) continue;
    if (x === ARM.xs) ys.push(y);
    if (x >= ARM.xs) data[i + 3] = 0;
  }
  if (!ys.length) return;
  const y0 = Math.round((ys[0] + ys.at(-1)) / 2), y1 = y0 + 2, dark = (c) => c.map((n) => Math.round(n * 0.72));
  limb(cell, [ARM.xs, y0], [ARM.xs + 10, y1], 4, rgb(SKIN_FAR));
  for (let y = -3; y <= 3; y++) for (let x = 0; x < 2; x++) put(cell, ARM.xs + 11 + x, y1 + y, cuff);
  for (let y = -4; y <= 4; y++) for (let x = 0; x < 9; x++) { // 글러브: 모서리를 깎은 덩어리, 아래는 그늘(투톤이면 두 번째 색)
    if (Math.abs(y) === 4 && (x < 1 || x > 5) || Math.abs(y) === 3 && x > 7) continue;
    put(cell, ARM.xs + 12 + x, y1 + y, y > 1 ? accent || dark(glove) : glove);
  }
  for (let y = 0; y < 45; y++) for (let x = ARM.xs - 1; x < CW; x++) {
    const q = (y * CW + x) * 4, i = ((cy * CH + y) * w + cx * CW + x) * 4;
    if (cell.data[q + 3]) for (let k = 0; k < 4; k++) data[i + k] = cell.data[q + k];
  }
}

// 부위 하나를 관절이 at 에 오게 붙임. angle 라디안(시계 방향), sx · sy 늘림, far = 먼 쪽 팔다리(어둡게), shear = 한 줄 위로 갈수록 밀리는 양
function part(out, src, [cx, cy], { r, px, py }, at, { angle = 0, sx = 1, sy = 1, far = false, shear = 0 } = {}) {
  const cos = Math.cos(angle), sin = Math.sin(angle), R = 60; // R = 선 키보다 넉넉히
  for (let y = Math.floor(at[1]) - R; y <= at[1] + R; y++) for (let x = Math.floor(at[0]) - R; x <= at[0] + R; x++) {
    const dx = x + 0.5 - at[0], dy = y + 0.5 - at[1], v = (-dx * sin + dy * cos) / sy, u = (dx * cos + dy * sin) / sx - (shear ? Math.round(Math.floor(v) * shear) : 0);
    const X = Math.floor(px + u), Y = Math.floor(py + v);
    if (X < r[0] || Y < r[1] || X >= r[0] + r[2] || Y >= r[1] + r[3]) continue;
    const i = ((cy * CH + Y) * src.w + cx * CW + X) * 4;
    if (!src.data[i + 3]) continue;
    const c = [src.data[i], src.data[i + 1], src.data[i + 2]];
    put(out, x, y, far ? c.map((n) => Math.round(n * 0.62)) : c);
  }
}
// 두 마디 관절: a 에서 b 까지, 마디 길이 l1 · l2, 꺾이는 쪽 side → 가운데 관절
function joint(a, b, l1, l2, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(l1 + l2 - 0.01, Math.max(0.01, Math.hypot(dx, dy))), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  const ux = dx / Math.hypot(dx, dy), uy = dy / Math.hypot(dx, dy);
  return [a[0] + ux * k + uy * h * side, a[1] + uy * k - ux * h * side];
}
function limb(out, a, b, w, top, low) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2);
  for (let i = 0; i <= n; i++) { const x = Math.round(a[0] + (b[0] - a[0]) * i / n), y = Math.round(a[1] + (b[1] - a[1]) * i / n); for (let j = 0; j < w; j++) for (let q = 0; q < w; q++) put(out, x + q - 1, y + j - 1, j === w - 1 && low ? low : top); }
}

// 가까운 팔: 어깨 → 팔꿈치 → 손. sleeve = 반팔 소매 색 (없으면 맨팔)
function arm(out, sh, elbow, hand, sleeve) {
  limb(out, sh, elbow, 3, rgb(SKIN), rgb(SKIN_MID)); limb(out, elbow, hand, 3, rgb(SKIN), rgb(SKIN_MID));
  if (sleeve) limb(out, sh, [sh[0] + (elbow[0] - sh[0]) * 0.45, sh[1] + (elbow[1] - sh[1]) * 0.45], 3, sleeve, sleeve.map((n) => Math.round(n * 0.75)));
}

// 소파: 등을 뒤로 기대고 손은 허벅지, 다리는 좌석 앞으로 내림. 엉덩이 밑이 (ox, oy). breath 1 = 가슴이 한 점 내려감
export const SIT = { w: 60, h: 62, ox: 22, oy: 44 };
export function sitPose(sheet, body, sleeve, breath = 0) {
  const out = blank(SIT.w, SIT.h), hip = [SIT.ox, SIT.oy - 3], y = hip[1] - 1 + breath, lean = 0.32;
  for (const far of [true, false]) {
    const o = far ? [2, -1] : [0, 0], at = (p) => [hip[0] + p.px - THIGH.px + o[0], hip[1] + p.py - THIGH.py + o[1]];
    for (const p of [THIGH, SHIN, SHOE]) part(out, sheet, LEG_CELL, p, at(p), { far });
  }
  part(out, body, [0, 0], TORSO, [hip[0] + 1, y], { shear: lean });
  part(out, body, [0, 0], HEAD, [hip[0] + 3 - Math.round(12 * lean), y - 12]); // 고개는 세움
  const sh = [hip[0] - 3, y - 9]; arm(out, sh, [sh[0] + 2, sh[1] + 8], [hip[0] + 8, hip[1] - 3], sleeve); // 손은 허벅지에
  return out;
}

// 소파 정면: 얼굴 · 정강이 · 신발 = 정면 히트맨 그림(프로필 · 상점용, 장비를 입힌 뒤)을 방 크기로 줄인 것, 윗몸은 그 그림의 가운데 줄 색
//   허벅지는 방의 깊이 각도(왼쪽 아래 3:2)로 나오고 무릎에서 좌석 앞으로 내려옴. 엉덩이 밑이 (ox, oy)
export const SIT_FRONT = { w: 60, h: 64, ox: 34, oy: 38 };
// 정면 그림에서의 자리 (남 · 여 그림 키가 다름): head 머리 [위, 아래], eye 눈 줄, eyes 눈 칸(가운데 기준), chin 턱끝, body 윗몸 [어깨, 허리], leg 왼쪽 정강이 · boot 왼쪽 신발 [x, y, 폭, 높이]
const FRONT = {
  M: { cx: 28, head: [0, 44], eye: 39, eyes: [-3, -2, 1, 2], chin: 52, body: [54, 93], leg: [7, 124, 16, 22], boot: [0, 146, 26, 22] },
  F: { cx: 27, head: [0, 40], eye: 36, eyes: [-2, -1, 1, 2], chin: 48, body: [50, 87], leg: [7, 118, 16, 24], boot: [0, 142, 25, 21] },
};
export function sitFrontPose(front, female, kit, breath = 0) {
  const out = blank(SIT_FRONT.w, SIT_FRONT.h), m = FRONT[female ? 'F' : 'M'], K = 0.34, HK = 0.28, { ox, oy } = SIT_FRONT, top = oy - 13 + breath, dark = (c) => c.map((n) => Math.round(n * 0.72));
  const tone = ([r, g, b]) => (r > 150 && g > 60 && r - b > 70 && (g < r * 0.6 || b >= 90 && g < r * 0.85) ? rgb(r + g > 370 ? SKIN : SKIN_MID) : [r, g, b]); // 피부를 방 캐릭터와 같은 색으로 (금발은 파랑이 적어서 빠짐)
  const src = (x, y) => { const i = (y * front.w + x) * 4; return x >= 0 && y >= 0 && x < front.w && y < front.h && front.data[i + 3] > 127 ? tone([front.data[i], front.data[i + 1], front.data[i + 2]]) : null; };
  // HK = 머리만 더 줄임 (몸과 같은 비율이면 어깨가 좁게 앉은 자세라 머리가 커 보임)
  // 줄이기: 칸 하나 = 그 자리에서 가장 많은 색 (평균 내면 흐려짐). 반 넘게 비었으면 빈칸
  const pick = (x0, y0, k = K) => {
    const seen = new Map(); let empty = 0, n = 0;
    for (let y = Math.round(y0); y < y0 + 1 / k; y++) for (let x = Math.round(x0); x < x0 + 1 / k; x++) { n++; const c = src(x, y); if (!c) { empty++; continue; } const key = c.map((v) => v >> 4).join(), e = seen.get(key) || [0, c]; e[0]++; seen.set(key, e); }
    return empty * 2 > n ? null : [...seen.values()].sort((a, b) => b[0] - a[0])[0][1];
  };
  const shrink = ([x, y, w, h], dx, dy, k = K) => { for (let j = 0; j < Math.round(h * k); j++) for (let i = 0; i < w * k; i++) { const c = pick(x + i / k, y + j / k, k); if (c) put(out, dx + i, dy + j, c); } };
  const skin = rgb(SKIN), mid = rgb(SKIN_MID), trunks = rgb(kit.trunks);
  // 다리: 화면 오른쪽(먼 쪽 아님, 나란히) 먼저. 허벅지 = 엉덩이에서 왼쪽 아래로, 앞 1/3 은 맨살
  for (const hx of [1, -6]) {
    for (let t = 0; t <= 12; t++) for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) {
      const c = t < 9 ? trunks : skin;
      put(out, ox + hx + i - Math.round(t * 0.75), oy - 5 + j + Math.round(t * 0.5), j > 2 || i === 5 ? (t < 9 ? dark(c) : mid) : c);
    }
    shrink(m.leg, ox + hx - 9, oy + 5); shrink(m.boot, ox + hx - 12, oy + 12);
  }
  // 윗몸: 가운데 한 줄의 색(상의 · 배 · 허리 밴드)을 폭만큼, 오른쪽은 그늘
  const rows = 13, half = female ? 4 : 5;
  for (let j = 0; j < rows; j++) {
    const raw = src(m.cx, Math.round(m.body[0] + (m.body[1] - m.body[0]) * j / (rows - 1))) || skin, bare = [SKIN, SKIN_MID].some((h) => rgb(h).join() === raw.join());
    const c = kit.top && !bare && j < rows - 2 ? rgb(kit.top) : raw, w = j < 3 ? half + (j ? 1 : 0) : half;
    for (let i = -w; i < w; i++) put(out, ox + i, top + j - 1, i >= w - 2 ? dark(c) : c);
  }
  if (kit.top && kit.print) for (let i = -2; i < 2; i++) for (let j = 0; j < 2; j++) put(out, ox + i, top + 3 + j, rgb(kit.print)); // 가슴 프린트
  // 목 · 턱 · 머리
  for (let i = -2; i < 2; i++) for (let j = 0; j < 2; j++) put(out, ox + i, top - 3 + j, mid);
  const headTop = top - 2 - Math.round(m.chin * HK);
  shrink([0, m.head[0], front.w, m.head[1] - m.head[0]], ox - Math.round(m.cx * HK), headTop, HK);
  for (let y = Math.round(m.head[1] * HK); y < Math.round(m.chin * HK); y++) { const w = y < Math.round(m.chin * HK) - 1 ? 3 : 2; for (let i = -w; i < w; i++) put(out, ox + i, headTop + y, i === w - 1 ? mid : skin); }
  if (kit.hair === 'long') { // 어깨 아래로 내려온 긴 머리: 머리카락 색만 골라 이어 그림
    const hair = src(m.cx, m.head[1] - 20);
    for (let j = Math.round(m.head[1] * HK); j < 26; j++) for (let i = 0; i < front.w * HK; i++) { const c = pick(i / HK, j / HK, HK); if (hair && c && c.every((v, n) => Math.abs(v - hair[n]) < 24)) put(out, ox - Math.round(m.cx * HK) + i, headTop + j, c); }
  }
  // 눈: 줄이면 한쪽이 사라지기도 해서 다시 찍되, 원본 눈매 그대로 — 가로로 긴 일자 눈 (점으로 찍으면 동그란 눈이 되어 표정이 달라짐)
  const eyeY = headTop + Math.round(m.eye * HK);
  for (let i = -3; i < 3; i++) put(out, ox + i, eyeY, m.eyes.includes(i) ? rgb('#181526') : skin);
  // 팔: 어깨에서 내려 손을 허벅지 위에
  const sleeve = kit.top && kit.topKind === 'tee' ? rgb(kit.top) : null, sy = top + 1;
  arm(out, [ox + half, sy], [ox + half + 1, sy + 6], [ox + 1, oy - 3], sleeve && dark(sleeve));
  arm(out, [ox - half - 1, sy], [ox - half - 3, sy + 6], [ox - 8, oy - 2], sleeve);
  return out;
}

// 로잉: 가구 상자 좌표(왼쪽 끝 x · 바닥 z)를 그대로 씀 → (x + ox, oy - z)
//   한 칸 = [좌석이 앞으로 온 양, 윗몸 기울기(도, + 앞), 당긴 정도 0~1]. 잡기 → 다리로 밀기 → 몸 젖히며 당기기 → 팔 풀고 앞으로
//   tilt = 세로로 놓은 로잉머신: 몸이 향하는 깊이 (-1 안쪽 · 1 앞쪽). 몸은 깊이 각도로 기울이고 머리는 눌리지 않게 그대로 붙임
export const ROW = { w: 74, h: 90, ox: 14, oy: 64 };
export const ROW_STROKE = [[13, 26, 0], [10, 24, 0], [5, 12, 0], [1, -6, 0.35], [0, -20, 1], [0, -22, 1], [0, -8, 0.5], [2, 12, 0], [5, 20, 0], [9, 24, 0], [12, 26, 0]];
export function rowPose(sheet, body, sleeve, [slide, deg, pull], tilt = 0) {
  let out = blank(ROW.w, ROW.h), P = (x, z) => [x + ROW.ox, ROW.oy - z], a = deg * Math.PI / 180;
  const hip = P(11 + slide, 13), ankle = P(34, 10), turned = ([x, y]) => [hip[0] + x * Math.cos(a) - y * Math.sin(a), hip[1] + x * Math.sin(a) + y * Math.cos(a)];
  const neck = turned([2, -12]), sh = turned(SHOULDER);
  const far = P(38, 14), near = [sh[0] + 9, hip[1] - 5]; // 손잡이: 앞으로 뻗었을 때 · 배까지 당겼을 때
  let hand = [far[0] + (near[0] - far[0]) * pull, far[1] + (near[1] - far[1]) * pull];
  const reach = Math.hypot(hand[0] - sh[0], hand[1] - sh[1]); if (reach > 16) hand = [sh[0] + (hand[0] - sh[0]) * 16 / reach, sh[1] + (hand[1] - sh[1]) * 16 / reach];
  const elbow = joint(sh, hand, 8, 8, -1), knee = joint(hip, ankle, THIGH.len, SHIN.len + 2, 1);
  const leg = (isFar) => {
    const o = isFar ? [1, -1] : [0, 0], mv = (p) => [p[0] + o[0], p[1] + o[1]];
    part(out, sheet, LEG_CELL, SHIN, mv(knee), { angle: Math.atan2(ankle[1] - knee[1], ankle[0] - knee[0]) - Math.PI / 2, sy: Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1]) / SHIN.len, far: isFar });
    part(out, sheet, LEG_CELL, SHOE, mv(ankle), { angle: -0.95, far: isFar }); // 발판에 댄 발
    part(out, sheet, LEG_CELL, THIGH, mv(hip), { angle: Math.atan2(knee[1] - hip[1], knee[0] - hip[0]), far: isFar });
  };
  const n = Math.ceil(P(42, 0)[0] - hand[0]); // 플라이휠에서 나온 줄
  for (let i = 0; i <= n; i++) put(out, Math.round(hand[0] + i), Math.round(hand[1] + (P(0, 12)[1] - hand[1]) * i / n), STEEL);
  limb(out, [sh[0] + 1, sh[1]], [hand[0] + 1, hand[1] - 1], 2, rgb(SKIN_FAR));
  leg(true); leg(false);
  part(out, body, [0, 0], TORSO, hip, { angle: a });
  if (!tilt) part(out, body, [0, 0], HEAD, neck, { angle: a * 0.25 });
  arm(out, sh, elbow, hand, sleeve);
  for (let y = -2; y <= 2; y++) put(out, Math.round(hand[0]) + 2, Math.round(hand[1]) + y, STEEL); // 손잡이
  if (tilt) {
    const lift = (x) => (x - ROW.ox) * tilt * DY, side = out; out = blank(ROW.w, ROW.h);
    for (let x = 0; x < ROW.w; x++) for (let y = 0; y < ROW.h; y++) {
      const X = Math.round((x - ROW.ox) / DX) + ROW.ox, i = (Math.round(y - lift(X)) * ROW.w + X) * 4;
      if (X >= 0 && X < ROW.w && side.data[i + 3]) put(out, x, y, [side.data[i], side.data[i + 1], side.data[i + 2]]);
    }
    part(out, body, [0, 0], HEAD, [ROW.ox + (neck[0] - ROW.ox) * DX, neck[1] + lift(neck[0])], { angle: a * 0.25 });
  }
  return out;
}

// 덤벨 컬: 몸은 그대로, 팔꿈치를 옆구리에 붙이고 아래팔만 올렸다 내림. 발 가운데 바닥이 (ox, oy). 한 칸 = 아래팔 각도(도, 0 = 아래로 내림)
export const CURL = { w: 60, h: 67, ox: 24, oy: 62 };
export const CURL_REP = [8, 8, 24, 50, 80, 108, 130, 142, 142, 128, 104, 76, 48, 24];
export function curlPose(sheet, body, sleeve, deg) {
  const out = blank(CURL.w, CURL.h), dx = CURL.ox - 50, a = deg * Math.PI / 180, sh = [48 + dx, 30], elbow = [sh[0] + 1, sh[1] + 8], fore = [Math.sin(a) * 8, Math.cos(a) * 8];
  const bell = (x, y) => { for (let j = -3; j <= 2; j++) for (let i = -3; i <= 2; i++) if (Math.abs(i + 0.5) + Math.abs(j + 0.5) < 5) put(out, Math.round(x) + i, Math.round(y) + j, rgb(j < -1 ? '#7b8185' : i < 0 && j < 1 ? '#4b5054' : '#2c2f33')); };
  const side = (ox, oy, near) => {
    const e = [elbow[0] + ox, elbow[1] + oy], h = [e[0] + fore[0], e[1] + fore[1]], grip = [e[0] + fore[0] * 1.3, e[1] + fore[1] * 1.3];
    if (near) arm(out, sh, e, h, sleeve); else limb(out, e, h, 3, rgb(SKIN_FAR));
    bell(grip[0] + 1, grip[1]);
    if (near) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(out, Math.round(grip[0]) + x, Math.round(grip[1]) + y - 1, rgb(SKIN_MID)); // 쥔 손가락
  };
  side(2, -1, false);
  part(out, body, [0, 0], { r: [30, 8, 34, 56], px: 50, py: 61 }, [CURL.ox, CURL.oy]);
  side(0, 0, true);
  return out;
}
