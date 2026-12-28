// 콜아웃 → 상대 수락/거절 확인: node tools/callout-check.mjs (저장소는 가짜라 실제 데이터는 안 건드림)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
Object.assign(process.env, { SHEET_URL: '', SHEET_SECRET: '' });
const store = require('../lib/core/store');
const { newMember } = require('../lib/members/model');
const members = ['가가', '나나', '다다'].map((name, i) => ({ ...newMember({ name, phone: `0100000000${i}` }), coins: 0 }));
const [A, B, C] = members.map((m) => m.id), at = Date.now();
let saved = {
  members, fights: [], lessons: [], resetV: 99, sessionResetV: 99,
  skills: members.map((m) => ({ id: `s${m.id}`, memberId: m.id, name: '잽', category: 'jab', move: 'jab', mastery: 30, desc: '', createdAt: at })),
  callouts: [{ id: 'old', challengerId: C, opponentId: A, message: '', status: 'pending_coach', createdAt: at - 3 * 864e5, fightId: null }],
  sessions: Object.fromEntries(members.map((m) => [m.id, { role: 'member', memberId: m.id, at }])),
};
store.load = async () => structuredClone(saved);
store.save = async (db) => { saved = structuredClone(db); };
const { handle } = require('../server');
async function call(token, method, url, body) { // 토큰 = 회원 id
  let status, out;
  await handle({ method, url, body: body || {}, headers: { authorization: `Bearer ${token}` } }, { writeHead: (s) => { status = s; }, end: (d) => { out = d; } });
  return { status, data: JSON.parse(out) };
}
const callout = (from, to) => call(from, 'POST', '/api/callouts', { opponentId: to });
const respond = (who, id, accept) => call(who, 'POST', `/api/callouts/${id}/respond`, { accept });

const { data: c } = await callout(A, B);
assert.equal(c.status, 'pending_opponent');
assert.equal((await callout(B, A)).status, 409);                 // 대기 중이면 반대 방향도 안 됨
assert.equal((await respond(A, c.id, true)).status, 404);        // 보낸 사람이 스스로 수락 못 함
assert.equal((await respond(C, c.id, true)).status, 404);        // 남도 못 함
assert.equal(saved.fights.length, 0);
assert.equal((await call(B, 'GET', '/api/me')).data.pendingForMe, 1);
const done = await respond(B, c.id, true);
assert.equal(done.data.status, 'done'); assert.equal(saved.fights.length, 1);
assert.equal((await respond(B, c.id, true)).status, 409);        // 두 번 수락해도 경기는 한 번
assert.equal((await callout(B, A)).status, 409);                 // 같은 날 다시 못 함

const { data: d } = await callout(B, C);
assert.equal((await respond(C, d.id, false)).data.status, 'declined');
assert.equal((await callout(B, C)).status, 409);                 // 거절당한 날 다시 못 함
assert.equal(saved.fights.length, 1);

// 예전 '코치 승인 대기' 콜아웃: 상대가 수락할 수 있고, 취소한 것은 하루 제한에 안 들어간다
assert.equal((await call(C, 'POST', '/api/callouts/old/cancel')).data.status, 'cancelled');
const { data: e } = await callout(C, A);
await call(C, 'POST', `/api/callouts/${e.id}/cancel`);
assert.equal((await callout(C, A)).status, 201);
// 어제 보낸 것은 오늘 제한에 안 걸린다
saved.callouts.find((x) => x.id === c.id).createdAt -= 864e5;
assert.equal((await callout(A, B)).status, 201);
console.log('✓ 콜아웃 흐름 정상');
