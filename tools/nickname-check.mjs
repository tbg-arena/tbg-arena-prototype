// 닉네임 필수 · 실명 숨김 · 변경권 확인: node tools/nickname-check.mjs (저장소는 가짜라 실제 데이터는 안 건드림)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
Object.assign(process.env, { SHEET_URL: '', SHEET_SECRET: '' });
const store = require('../lib/core/store');
const { newMember } = require('../lib/members/model');
const REAL = ['김실명', '박본명'];
const members = REAL.map((name, i) => ({ ...newMember({ name, phone: `0100000000${i}` }), coins: 0 }));
const [A, B] = members.map((m) => m.id), at = Date.now();
const oldFight = { id: 'old', a: A, b: B, aName: REAL[0], bName: REAL[1], createdAt: at, seenA: true, seenB: true, delta: {}, result: { winnerId: A, method: '판정' },
  events: [{ text: '김실명이 박본명을 몰아붙인다. 박본명의 훅!' }] }; // 닉네임 도입 전 경기
let saved = {
  members, lessons: [], callouts: [], fights: [oldFight], resetV: 99, sessionResetV: 99, recordsV: 1,
  skills: members.map((m) => ({ id: `s${m.id}`, memberId: m.id, name: '잽', category: 'jab', move: 'jab', mastery: 30, desc: '', createdAt: at })),
  sessions: { ...Object.fromEntries(members.map((m) => [m.id, { role: 'member', memberId: m.id, at }])), coach: { role: 'coach', at } },
};
store.load = async () => structuredClone(saved);
store.save = async (db) => { saved = structuredClone(db); };
const { handle } = require('../server');
async function call(token, method, url, body) {
  let status, out;
  await handle({ method, url, body: body || {}, headers: { authorization: `Bearer ${token}` } }, { writeHead: (s) => { status = s; }, end: (d) => { out = d; } });
  return { status, raw: out, data: JSON.parse(out) };
}
const nick = (who, nickname, buy) => call(who, 'POST', '/api/me/nickname', { nickname, buy });

// 정하기 전에는 아무것도 못 한다
for (const url of ['/api/me', '/api/members', '/api/shop', '/api/room', `/api/room/${B}`, '/api/fights']) {
  const r = await call(A, 'GET', url); assert.equal(r.status, 403, url); assert.equal(r.data.code, 'NO_NICK');
}
for (const bad of ['', '가', '열한글자닉네임이에요요', '띄어 쓰기', '<b>x</b>', 'ㅋㅋ', null]) assert.equal((await nick(A, bad)).status, 400, String(bad));
assert.equal((await nick(A, 'Tiger')).status, 200);
assert.equal((await nick(B, 'tiger')).status, 400);                        // 대소문자만 다른 중복
assert.deepEqual((await call(A, 'GET', '/api/members')).data.map((m) => m.id), [A]);        // 랭킹 · 콜아웃 목록에는 정한 회원만
assert.equal((await call('coach', 'GET', '/api/members')).data.length, 2);
const temp = (await call(A, 'GET', `/api/members/${B}`)).data.member.name;
assert.equal((await call(A, 'POST', '/api/callouts', { opponentId: B })).status, 400);   // 닉네임이 없는 회원에게는 콜아웃 못 함
assert.match(temp, /^새 선수 \d{4}$/);                                      // 아직 안 정한 회원
assert.equal((await nick(B, '번개')).status, 200);

// 첫 설정을 또 보내면 코인이 안 나가고, 변경권은 300코인
saved.members[0].coins = 350;
assert.equal((await nick(A, '호랑이')).status, 409); assert.equal(saved.members[0].coins, 350);
assert.equal((await nick(A, '번개', true)).status, 400); assert.equal(saved.members[0].coins, 350);
assert.equal((await nick(A, '호랑이', true)).status, 200); assert.equal(saved.members[0].coins, 50);
assert.equal((await nick(A, '사자', true)).status, 400);                    // 코인 부족

// 회원에게는 어디서도 실명이 안 나가고, 코치에게는 둘 다 나간다
const { data: c } = await call(A, 'POST', '/api/callouts', { opponentId: B });
await call(B, 'POST', `/api/callouts/${c.id}/respond`, { accept: true });
// 직접 조작 경기: 시작할 때 받는 선수 정보에도 실명 · 전화번호가 없어야 함
const { data: bout } = await call(B, 'POST', `/api/callouts/${c.id}/bout/start`);
for (const m of saved.members) assert.ok(!JSON.stringify(bout).includes(m.name) && !JSON.stringify(bout).includes(m.phone));
const { data: done } = await call(B, 'POST', `/api/callouts/${c.id}/bout`, { inputs: [], leftAt: 0 });
const urls = ['/api/members', `/api/members/${B}`, `/api/room/${B}`, '/api/fights', '/api/fights/old', `/api/fights/${done.fightId}`];
for (const url of [...urls, '/api/me', '/api/callouts', '/api/shop', '/api/room', '/api/notices']) {
  const r = await call(A, 'GET', url); assert.equal(r.status, 200, url);
  for (const n of REAL) assert.ok(!r.raw.includes(n), `${url} 에 실명`);
  assert.ok(!/\{[AB]\}/.test(r.raw), `${url} 에 빈 이름 자리`);
}
for (const url of [...urls, '/api/coach/members', '/api/coach/lessons']) assert.ok((await call('coach', 'GET', url)).raw.includes('번개 (박본명)'), url);
assert.equal((await call(A, 'GET', '/api/fights/old')).data.events[0].text, '호랑이가 번개를 몰아붙인다. 번개의 훅!'); // 조사도 맞게

// 코치: 닉네임 바꾸기 · 비우기 (비우면 다시 정해야 함)
const edit = (body) => call('coach', 'PUT', `/api/coach/members/${B}`, body);
assert.equal((await edit({ nickname: '호랑이' })).status, 400);
assert.equal((await edit({ nickname: '천둥' })).status, 200); assert.equal(saved.members[1].name, REAL[1]);
await edit({ pro: true }); assert.equal(saved.members[1].nickname, '천둥');
await edit({ nickname: '' }); assert.equal((await call(B, 'GET', '/api/me')).data.code, 'NO_NICK');
assert.equal((await call(B, 'POST', '/api/logout')).status, 200);
console.log('✓ 닉네임 흐름 정상');
