// 가입 신청 → 승인 → 로그인 확인: node tools/signup-check.mjs (저장소 · 구글 시트는 가짜라 실제 데이터는 안 건드림)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
Object.assign(process.env, { COACH_PIN: '9999', SHEET_URL: 'http://sheet.test', SHEET_SECRET: 's' });
const store = require('../lib/core/store');
let saved = { members: [], skills: [], callouts: [], fights: [], lessons: [], sessions: {} };
store.load = async () => structuredClone(saved);
store.save = async (db) => { saved = structuredClone(db); };
let sheetOk = true; const rows = [];
globalThis.fetch = async (url, o) => {
  assert.equal(url, 'http://sheet.test');
  if (sheetOk) rows.push(...JSON.parse(o.body).members);
  return { json: async () => ({ ok: sheetOk }) };
};
const { handle } = require('../server');
async function call(method, url, body, token) {
  let status, out;
  const res = { writeHead: (s) => { status = s; }, end: (d) => { out = d; } };
  await handle({ method, url, body: body || {}, headers: token ? { authorization: `Bearer ${token}` } : {} }, res);
  return { status, ...JSON.parse(out) };
}
const phone = '010-1111-2222', form = { name: '홍길동', phone, gender: 'F', startDate: '2026-01-05' };

assert.equal((await call('POST', '/api/login', { phone })).code, 'NO_MEMBER');
for (const bad of [{ name: '=A1' }, { phone: '010' }, { startDate: '2999-01-01' }, { startDate: '2026-02-31' }, { startDate: '' }]) {
  assert.equal((await call('POST', '/api/signup', { ...form, ...bad })).status, 400, JSON.stringify(bad));
}
assert.equal((await call('POST', '/api/signup', form)).status, 201);
assert.equal((await call('POST', '/api/signup', form)).status, 409);
const wait = await call('POST', '/api/login', { phone });
assert.equal(wait.code, 'PENDING'); assert.equal(wait.token, undefined);
assert.equal(saved.members.length, 0);

assert.equal((await call('GET', '/api/coach/signups')).status, 401);
const { token } = await call('POST', '/api/coach/login', { pin: '9999' });
const id = (await call('GET', '/api/coach/signups', null, token)).list[0].id;
assert.equal((await call('POST', `/api/coach/signups/${id}`, { approve: true })).status, 401);
sheetOk = false; // 시트가 안 돼도 승인은 된다
assert.equal((await call('POST', `/api/coach/signups/${id}`, { approve: true }, token)).sheet, false);
assert.equal((await call('POST', `/api/coach/signups/${id}`, { approve: true }, token)).status, 404);
assert.equal((await call('POST', '/api/login', { phone })).role, 'member');
assert.equal(saved.members[0].startDate, '2026-01-05'); assert.equal(saved.members[0].gender, 'F');
sheetOk = true;
assert.equal((await call('POST', '/api/coach/sheet', null, token)).sent, 1);
assert.equal(rows[0].phone, '01011112222');
assert.equal((await call('GET', '/api/coach/signups', null, token)).unsent, 0);

// 거절: 회원이 안 되고 다시 신청할 수 있다
const other = { ...form, phone: '010-3333-4444' };
await call('POST', '/api/signup', other);
const { list } = await call('GET', '/api/coach/signups', null, token);
assert.equal(list[0].same.length, 1); // 같은 이름 회원 경고
await call('POST', `/api/coach/signups/${list[0].id}`, { approve: false }, token);
assert.equal((await call('POST', '/api/login', { phone: other.phone })).code, 'NO_MEMBER');
assert.equal(saved.members.length, 1);
console.log('✓ 가입 신청 흐름 정상');
