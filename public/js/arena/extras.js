// 배경에서 움직이는 사람들 (홈 체육관 · 로그인 창 안): 경기와 같은 옆모습 시트를 각자 옷 · 머리로 입혀 작은 장면에 그린다
import { HIT, HROW, HW, HH } from './arena.js';
import { customize, kitFromLook } from './hitman.js';
import { lookOf } from './sprite.js';
import { dim, pen } from './pixel-kit.js';

const sheets = new Map(); // 옷을 입힌 시트: 만드는 데 시간이 걸려서 dress 한 번에 한 사람만, 같은 모습은 한 번만
const keyOf = (p) => JSON.stringify([p.gender, p.look]);
export const dressed = (p) => !p || sheets.has(keyOf(p));
export function dress(cast, light = 1) {
  const p = HIT.ready && cast.find((x) => !dressed(x));
  if (!p) return;
  if (sheets.size > 7) sheets.delete(sheets.keys().next().value);
  sheets.set(keyOf(p), dim(customize(HIT.img, kitFromLook(lookOf({ id: 'extra', ...p }))), light));
}
// x · y = 발 자리, pose = [줄, 칸], left = 왼쪽을 봄
export function extra(g, p, x, y, [row, cell], left, scale = 1) {
  const img = p && sheets.get(keyOf(p));
  if (!img) return;
  pen(g)(x - 14 * scale, y - 2, 28 * scale, 3, 'rgba(20,10,8,.4)');
  g.save(); g.translate(x, y); g.scale(left ? -scale : scale, scale); g.drawImage(img, cell * HW, HROW[row][0] * HH, HW, HH, -HIT.ax, -HIT.ay, HW, HH); g.restore();
}

// 동작 = [줄, 칸, 시간(ms), 맞는 순간이면 1]
export const rest = (ms) => [0, 1, 2, 3, 4, 5].map((i) => ['idle', i, ms / 6]);
export const HITS = {
  jab: [['jab1', 0, 60], ['jab1', 2, 120, 1], ['jab1', 0, 80]], two: [['crossR', 1, 80], ['crossR', 3, 140, 1], ['crossR', 4, 110]],
  hook: [['hookR', 1, 120], ['hookR', 2, 50], ['hookR', 3, 120, 1], ['hookR', 4, 110]], upper: [['upper', 1, 120], ['upper', 2, 120, 1], ['upper', 4, 120]],
};
export const frameAt = (script, t) => { let u = t; return script.find((x) => (u -= x[2]) < 0); };
export const lengthOf = (script) => script.reduce((n, x) => n + x[2], 0);

// 둘이 주고받는 스파링: 한 사람이 한 번 ~ 세 번 이어 치고, 상대는 맞거나 막거나 피한다. 부를 때마다 지금 모습을 돌려줌
//   { by, pose: [왼쪽, 오른쪽], move: [앞으로 나온 거리 둘], hit: 맞은 쪽 | -1, n: 몇 번째 주고받기 }
const COMBOS = [['jab'], ['jab', 'jab'], ['jab', 'two'], ['jab', 'two', 'hook'], ['two', 'hook'], ['hook'], ['jab', 'upper'], ['two', 'upper']];
const REACT = { hit: ['hitHead', [0, 1, 2]], block: ['block', [0, 1, 1]], duck: ['duck', [0, 1, 2]], sway: ['sway', [0, 1, 2]] };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export function sparring() {
  let ex = null, n = 0, by = 0;
  return (now) => {
    if (!ex || now >= ex.end) {
      by = Math.random() < 0.6 ? 1 - by : by; n++;
      const script = pick(COMBOS).flatMap((k) => HITS[k]), gap = 260 + Math.random() * 520;
      ex = { from: now, script, hits: script.map((x) => x[3] && pick(['hit', 'hit', 'block', 'duck', 'sway'])), gap, end: now + gap + lengthOf(script) };
    }
    const idle = (k) => ['idle', Math.floor(now / 110 + k * 3) % 6], step = Math.round(Math.sin(now / 700) * 3), out = { by, n, pose: [idle(0), idle(1)], move: [step, -step], hit: -1 };
    let u = now - ex.from - ex.gap;
    if (u < 0) return out;
    out.move[by] += 7;
    let t = 0, last = null; // 지금 칸 · 가장 최근에 닿은 펀치
    for (const [i, x] of ex.script.entries()) { if (x[3] && u >= t) last = [ex.hits[i], u - t]; if (u < t + x[2]) { out.pose[by] = x; break; } t += x[2]; }
    if (last && last[1] < 230) {
      const [row, cells] = REACT[last[0]], foe = 1 - by;
      out.pose[foe] = [row, cells[Math.min(2, Math.floor(last[1] / 77))]];
      if (last[0] === 'hit') { out.move[foe] -= 5; if (last[1] < 90) out.hit = foe; }
    }
    return out;
  };
}
