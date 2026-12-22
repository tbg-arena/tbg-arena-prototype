// 마이룸 자리 계산 점검: node tools/room-check.mjs (문제 있으면 오류로 끝남)
import assert from 'node:assert/strict';
import { FURNITURE_STYLES, G, RW, RH, actSpot, arrange, defaultSpot, fitSpot, footOf, isFree, nearestSpot, renderFurniture, spotBox } from '../public/js/features/room/art.js';

const all = ['bag', 'cabinet', ...FURNITURE_STYLES];
for (const style of all) for (const dir of ['bag', 'cabinet'].includes(style) ? [0] : [0, 1, 2, 3]) {
  // 어디로 끌어도 바닥 안, 다시 맞춰도 같은 자리, 서버가 받는 정수
  for (const x of [-99, 0, 60, 120, 200, 400]) for (const floor of [-99, 100, 130, 170, 400]) {
    const p = fitSpot(style, { x, floor, dir }), b = spotBox(style, p), f = style === 'cabinet' ? null : footOf(style, p);
    assert.deepEqual(fitSpot(style, p), p, `${style} ${dir}: 두 번 맞추면 자리가 달라짐`);
    assert.ok([p.x, p.floor, p.dir].every(Number.isInteger) && b.x >= 0 && b.x + b.w <= RW && p.floor <= RH);
    if (f) assert.ok(f.y >= G.W && p.floor <= G.F && f.u >= G.B - 1 && f.u + f.w - (f.y - G.W) * 1.5 <= G.R, `${style} ${dir}: 바닥 밖`);
  }
  if (FURNITURE_STYLES.includes(style)) for (const poke of [0, 1, 2]) {
    const r = renderFurniture({ style, body: '#6b4a3c', accent: '#9d3746', wood: '#5d4438', cover: '#7f3a44' }, poke, dir);
    assert.equal(r.w, spotBox(style, { x: 0, floor: 0, dir }).w);
    assert.ok(r.data.some((v) => v), '빈 그림');
  }
  // 네 방향 모두 캐릭터가 쓰는 자리가 있음
  if (FURNITURE_STYLES.includes(style)) {
    const at = actSpot(style, { x: 60, floor: 160, dir });
    assert.ok(at && Number.isInteger(at.x) && Number.isInteger(at.y), `${style} ${dir}: 동작 자리 없음`);
  }
}
// 기본 방 · 한곳에 몰린 저장 자리 모두 겹치지 않게 놓임
for (const pos of [null, { x: 90, floor: 150, dir: 1 }]) {
  const list = FURNITURE_STYLES.map((style) => ({ style, pos })), at = arrange({ list });
  const placed = [{ style: 'bag', pos: at.bag }, ...list.map((f, i) => ({ style: f.style, pos: at.list[i] }))];
  placed.forEach((a, i) => assert.ok(isFree(a.style, a.pos, placed.filter((_, j) => j !== i)), `${a.style} 겹침`));
  if (!pos) list.forEach((f, i) => assert.deepEqual(at.list[i], fitSpot(f.style, defaultSpot(f.style)), `${f.style} 기본 자리가 막힘`));
}
assert.ok(nearestSpot('bed', { x: 100, floor: 150, dir: 1 }, [{ style: 'bag', pos: defaultSpot('bag') }]));
console.log('마이룸 자리 점검 통과');
