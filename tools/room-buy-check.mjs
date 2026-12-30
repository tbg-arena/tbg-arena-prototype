// 마이룸 꾸미기 사기 확인: node tools/room-buy-check.mjs (저장소는 가짜라 실제 데이터는 안 건드림)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
Object.assign(process.env, { SHEET_URL: '', SHEET_SECRET: '' });
const store = require('../lib/core/store');
const { newMember } = require('../lib/members/model');
const m = { ...newMember({ name: '가가', phone: '01000000000' }), nickname: '가가', coins: 1000 };
let saved = { members: [m], fights: [], lessons: [], resetV: 99, sessionResetV: 99, skills: [], callouts: [], sessions: { t: { role: 'member', memberId: m.id, at: Date.now() } } };
store.load = async () => structuredClone(saved);
store.save = async (db) => { saved = structuredClone(db); };
const { handle } = require('../server');
async function buy(body) {
  let status, out;
  await handle({ method: 'POST', url: '/api/room/buy', body, headers: { authorization: 'Bearer t' } }, { writeHead: (s) => { status = s; }, end: (d) => { out = d; } });
  return { status, data: JSON.parse(out) };
}
const me = () => saved.members[0], pos = { x: 52, floor: 180, dir: 1 };

// 잘못된 자리면 코인도 물건도 그대로
for (const bad of [{ x: -1, floor: 180, dir: 0 }, { x: 52, floor: 999, dir: 0 }, { x: 52, floor: 180, dir: 9 }, 'x', {}]) assert.equal((await buy({ itemId: 'furniture-bed', pos: bad })).status, 400);
assert.equal((await buy({ itemId: 'theme-night', pos })).status, 400); // 배경은 자리가 없음
assert.equal(me().coins, 1000); assert.ok(!me().roomOwned?.length);
// 놓아 본 자리 그대로 삼 (다른 값은 저장하지 않음)
const { status, data } = await buy({ itemId: 'furniture-bed', pos: { ...pos, extra: 1 } });
assert.equal(status, 200); assert.equal(me().coins, 860); assert.deepEqual(me().room.spots['furniture-bed'], pos);
assert.deepEqual(data.decor.furniture.find((f) => f.id === 'furniture-bed').pos, pos);
assert.equal((await buy({ itemId: 'furniture-bed', pos })).status, 409); assert.equal(me().coins, 860); // 두 번 눌러도 한 번만
assert.equal((await buy({ itemId: 'theme-night' })).status, 200);
// 네온 4개째는 사기만 하고 걸지 않음 → 자리도 저장 안 함
for (const id of ['neon-heart', 'neon-ko', 'neon-bolt']) assert.equal((await buy({ itemId: id, pos: { x: 68, floor: 88, dir: 0 } })).status, 200);
const fourth = await buy({ itemId: 'neon-fight', pos: { x: 68, floor: 60, dir: 0 } });
assert.equal(fourth.data.full, true); assert.equal(me().room.spots['neon-fight'], undefined);
console.log('마이룸 사기 점검 통과');
