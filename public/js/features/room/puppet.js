// 마이룸 가구 자세: 히트맨 그림에서 몸을 부위별로 떼어 관절에 맞춰 붙인다 (소파에 기대앉기 · 로잉)
//   재료 = 시트의 막기 칸(무릎 꺾인 다리) + 덤벨 동작 첫 칸(맨손 윗몸). 둘 다 회원 장비 색을 입힌 뒤의 그림을 받는다
//   합친 그림을 파일로 저장하지 않는 이유: 시트가 재배포 금지라 공개 레포에 올릴 수 없음
// 순수 함수: 그림 { w, h, data } 를 받아 같은 모양으로 돌려준다 (DOM 없음)
const CW = 102, CH = 67;
const SKIN = '#ffce93', SKIN_MID = '#dd855c', SKIN_FAR = '#b74f49', STEEL = [141, 145, 140];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const SKINS = new Set([SKIN, SKIN_MID].map((h) => rgb(h).join()));

// 부위 [x, y, 폭, 높이] + 관절(px, py) — 칸 안 좌표
const LEG_CELL = [1, 5], THIGH = { r: [46, 41, 14, 6], px: 47, py: 44, len: 13 }, SHIN = { r: [56, 45, 8, 10], px: 60, py: 45, len: 10 }, SHOE = { r: [55, 55, 11, 7], px: 60, py: 55 };
const TORSO = { r: [36, 27, 17, 12], px: 47, py: 39 }, HEAD = { r: [36, 8, 26, 19], px: 49, py: 27 }, SHOULDER = [-1, -10]; // 엉덩이 기준 어깨

const blank = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
const put = (o, x, y, c) => { if (x < 0 || y < 0 || x >= o.w || y >= o.h) return; const i = (y * o.w + x) * 4; [o.data[i], o.data[i + 1], o.data[i + 2]] = c; o.data[i + 3] = 255; };
// 부위 하나를 관절이 at 에 오게 붙임. angle 라디안(시계 방향), sx · sy 늘림, far = 먼 쪽 팔다리(어둡게), shear = 한 줄 위로 갈수록 밀리는 양, only = 쓸 색
function part(out, src, [cx, cy], { r, px, py }, at, { angle = 0, sx = 1, sy = 1, far = false, shear = 0, only = null } = {}) {
  const cos = Math.cos(angle), sin = Math.sin(angle), R = 34;
  for (let y = Math.floor(at[1]) - R; y <= at[1] + R; y++) for (let x = Math.floor(at[0]) - R; x <= at[0] + R; x++) {
    const dx = x + 0.5 - at[0], dy = y + 0.5 - at[1], v = (-dx * sin + dy * cos) / sy, u = (dx * cos + dy * sin) / sx - (shear ? Math.round(Math.floor(v) * shear) : 0);
    const X = Math.floor(px + u), Y = Math.floor(py + v);
    if (X < r[0] || Y < r[1] || X >= r[0] + r[2] || Y >= r[1] + r[3]) continue;
    const i = ((cy * CH + Y) * src.w + cx * CW + X) * 4;
    if (!src.data[i + 3]) continue;
    const c = [src.data[i], src.data[i + 1], src.data[i + 2]];
    if (only && !only.has(c.join())) continue;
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

// 소파: 등을 뒤로 기대고 손은 허벅지, 다리는 좌석 앞으로 내림. 엉덩이 밑이 (ox, oy). breath 1 = 가슴이 한 점 내려감
export const SIT = { w: 60, h: 62, ox: 22, oy: 44 };
export function sitPose(sheet, curl, breath = 0) {
  const out = blank(SIT.w, SIT.h), hip = [SIT.ox, SIT.oy - 3], y = hip[1] - 1 + breath, lean = 0.32;
  for (const far of [true, false]) {
    const o = far ? [2, -1] : [0, 0], at = (p) => [hip[0] + p.px - THIGH.px + o[0], hip[1] + p.py - THIGH.py + o[1]];
    for (const p of [THIGH, SHIN, SHOE]) part(out, sheet, LEG_CELL, p, at(p), { far });
  }
  part(out, curl, [0, 0], TORSO, [hip[0] + 1, y], { shear: lean });
  part(out, curl, [0, 0], HEAD, [hip[0] + 3 - Math.round(12 * lean), y - 12]); // 고개는 세움
  part(out, curl, [0, 0], { r: [47, 38, 8, 7], px: 47, py: 38 }, [hip[0] + 1, y - 1], { only: SKINS }); // 허벅지에 얹은 손
  return out;
}

// 로잉: 가구 상자 좌표(왼쪽 끝 x · 바닥 z)를 그대로 씀 → (x + ox, oy - z)
//   한 칸 = [좌석이 앞으로 온 양, 윗몸 기울기(도, + 앞), 당긴 정도 0~1]. 잡기 → 다리로 밀기 → 몸 젖히며 당기기 → 팔 풀고 앞으로
export const ROW = { w: 74, h: 62, ox: 14, oy: 52 };
export const ROW_STROKE = [[13, 26, 0], [10, 24, 0], [5, 12, 0], [1, -6, 0.35], [0, -20, 1], [0, -22, 1], [0, -8, 0.5], [2, 12, 0], [5, 20, 0], [9, 24, 0], [12, 26, 0]];
export function rowPose(sheet, curl, [slide, deg, pull]) {
  const out = blank(ROW.w, ROW.h), P = (x, z) => [x + ROW.ox, ROW.oy - z], a = deg * Math.PI / 180;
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
  part(out, curl, [0, 0], TORSO, hip, { angle: a });
  part(out, curl, [0, 0], HEAD, neck, { angle: a * 0.25 });
  limb(out, sh, elbow, 3, rgb(SKIN), rgb(SKIN_MID)); limb(out, elbow, hand, 3, rgb(SKIN), rgb(SKIN_MID));
  for (let y = -2; y <= 2; y++) put(out, Math.round(hand[0]) + 2, Math.round(hand[1]) + y, STEEL); // 손잡이
  return out;
}
