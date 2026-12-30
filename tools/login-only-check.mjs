// 로그인 제한 확인: node tools/login-only-check.mjs (저장소는 가짜라 실제 데이터는 안 건드림)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
Object.assign(process.env, { SHEET_URL: '', SHEET_SECRET: '', COACH_PIN: '9999', LOGIN_ONLY: ' 가가, 나나 ' });
const store = require('../lib/core/store'), { newMember } = require('../lib/members/model');
const members = ['가가', '나나', '다다'].map((name, i) => ({ ...newMember({ name, phone: `0100000000${i}` }), nickname: `선수${i}` }));
let saved = { members, fights: [], lessons: [], skills: [], callouts: [], resetV: 99, sessionResetV: 99, sessions: { old: { role: 'member', memberId: members[2].id, at: Date.now() } } };
store.load = async () => structuredClone(saved); store.save = async (db) => { saved = structuredClone(db); };
const { handle } = require('../server');
async function call(method, url, body, token = '') {
  let status, out;
  await handle({ method, url, body: body || {}, headers: { authorization: `Bearer ${token}` } }, { writeHead: (s) => { status = s; }, end: (d) => { out = d; } });
  return { status, data: JSON.parse(out) };
}
for (const i of [0, 1]) { const { status, data } = await call('POST', '/api/login', { phone: `0100000000${i}` }); assert.equal(status, 200); assert.equal((await call('GET', '/api/me', null, data.token)).status, 200); }
const no = await call('POST', '/api/login', { phone: '01000000002' });
assert.deepEqual([no.status, no.data], [403, { error: 'COMING SOON' }]); // code 가 없어서 가입 · 대기 화면으로 넘어가지 않음
assert.deepEqual((await call('POST', '/api/login', { phone: '01099999999' })).data, { error: 'COMING SOON' }); // 등록 안 된 번호
assert.deepEqual((await call('POST', '/api/signup', { name: '라라', phone: '01099999999', startDate: '2026-12-01' })).data, { error: 'COMING SOON' }); assert.equal(saved.signups?.length || 0, 0);
assert.equal((await call('GET', '/api/me', null, 'old')).status, 401); // 이미 로그인해 둔 사람도 막힘
assert.ok(saved.sessions.old); // 제한을 풀면 다시 쓸 수 있게 세션은 남김
assert.equal((await call('POST', '/api/coach/login', { pin: '9999' })).status, 200);
console.log('✓ 로그인 제한 정상');
