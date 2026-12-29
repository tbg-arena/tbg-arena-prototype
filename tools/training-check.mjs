// 회원 운동 기록(복싱 + 컨디셔닝) → 능력치 → 코치 피드백/수정: node tools/training-check.mjs (저장소는 가짜라 실제 데이터는 안 건드림)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
Object.assign(process.env, { SHEET_URL: '', SHEET_SECRET: '' });
const store = require('../lib/core/store');
const { newMember } = require('../lib/members/model');
const { today } = require('../lib/core/util');
const at = Date.now(), old = today(at - 864e5), older = today(at - 20 * 864e5);
const A = newMember({ name: '가가', phone: '01000000001' }), B = newMember({ name: '나나', phone: '01000000002' });
A.nickname = '가가'; B.nickname = '나나';
B.train = { [old]: { rounds: { bag: 4 }, delta: {} }, [older]: { rounds: { bag: 4 }, delta: {} } };
let saved = {
  members: [A, B], skills: [], callouts: [], fights: [], lessons: [], resetV: 99, sessionResetV: 99, gym: { lat: 37, lng: 127 },
  sessions: { a: { role: 'member', memberId: A.id, at }, b: { role: 'member', memberId: B.id, at }, coach: { role: 'coach', at } },
};
store.load = async () => structuredClone(saved);
store.save = async (db) => { saved = structuredClone(db); };
const { handle } = require('../server');
async function call(token, method, url, body) {
  let status, out;
  await handle({ method, url, body: body || {}, headers: { authorization: `Bearer ${token}` } }, { writeHead: (s) => { status = s; }, end: (d) => { out = d; } });
  return { status, data: JSON.parse(out) };
}
const stats = () => saved.members[0].stats, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-3, `${a} ≠ ${b}`);
const zero = { power: 0, speed: 0, stamina: 0, iq: 0, chin: 0 };

const write = (body) => call('a', 'POST', '/api/me/workout', body);
const squat = { exercise: '스쿼트', kg: '10', amount: '20', unit: 'rep', sets: '3' };
assert.equal((await write({ rounds: { bag: 3 } })).status, 409);                                 // 출석 전
const att = await call('a', 'POST', '/api/me/attend', { lat: 37, lng: 127, accuracy: 5 });
assert.equal(att.data.coins, 20); assert.deepEqual(stats(), zero);                              // 출석만으로는 안 오름
const edit = (body) => call('coach', 'PUT', `/api/coach/members/${A.id}/workout`, { day: today(), ...body });
const review = () => call('coach', 'GET', '/api/coach/feedback').then((r) => r.data);
const ok = (memberId, day, text) => call('coach', 'POST', '/api/coach/feedback', { items: [{ memberId, day, text }] }).then((r) => r.data.done);

await write({ rounds: { bag: 5 }, items: [squat] });
assert.equal((await write({ rounds: { mitt: 9 }, items: [{ ...squat, sets: 0 }] })).status, 400); // 잘못된 줄이 있으면 아무것도 안 바뀜
assert.deepEqual(saved.members[0].train[today()].rounds, { bag: 5 });
await write({ rounds: { bag: 3, spar: 2, x: 9, mitt: -5, rope: 'a' }, items: [squat] });
assert.deepEqual(stats(), zero); assert.equal(saved.conditioning.length, 1);                     // 코치 확인 전에는 안 오름

// 예전에 코치가 넣은 컨디셔닝만 있는 날은 확인 목록에 안 나오고, 회원이 적은 것은 오래돼도 남는다
saved.conditioning.push({ id: 'c', memberId: B.id, day: today(at - 2 * 864e5), exercise: '버피', kg: null, amount: 10, unit: 'rep', sets: 3, memo: '', at });
assert.deepEqual((await review()).map((t) => [t.name, t.day]), [['가가 (가가)', today()], ['나나 (나나)', old], ['나나 (나나)', older]]);
assert.equal((await call('a', 'GET', '/api/coach/feedback')).status, 403);

assert.equal(await ok(A.id, today()), 1);                                                        // 확인 → 반영
near(stats().power, 0.5 + 0.125); near(stats().iq, 1 / 6); near(stats().chin, 1 / 6); near(stats().speed, 0);
assert.equal(await ok(A.id, today()), 0);                                                        // 또 확인해도 두 번 안 오름
await ok(A.id, today(), '가드 올리기'); near(stats().power, 0.625);                              // 한마디만 고침
assert.equal((await write({ rounds: { bag: 9 } })).status, 409);                                 // 확인하면 회원은 못 고침
await edit({ rounds: { mitt: 2 }, items: [squat] });                                             // 코치가 고치면 앞 몫은 빠짐
near(stats().power, 0.125); near(stats().speed, 1 / 3); near(stats().iq, 0);
await edit({ rounds: { bag: 20 }, items: [squat, squat, squat, squat] }); near(stats().power, 1); // 한 능력치는 합쳐서 하루 +1
await edit({ rounds: { bag: 999, mitt: 20 } }); near(stats().power, 1); near(stats().speed, 1); assert.equal(saved.conditioning.filter((c) => c.memberId === A.id).length, 0);
await edit({ rounds: { bag: 2 }, items: [squat] }); near(stats().power, 1 / 3 + 0.125); near(stats().speed, 0);
assert.equal((await call('coach', 'PUT', `/api/coach/members/${B.id}/workout`, { day: '2020-01-01', rounds: {} })).status, 404);
assert.equal(await ok(B.id, older), 1); near(saved.members[1].stats.power, 4 / 6);               // 밀린 날도 확인하면 반영
await ok(B.id, old); assert.equal((await review()).filter((t) => !t.feedback).length, 0);
// 코치의 '오늘 기록'(주차)이 회원의 운동 기록을 지우지 않는다
await call('coach', 'POST', `/api/coach/members/${A.id}/today`, { week: null });
const mine = () => call('a', 'GET', '/api/me').then((r) => r.data.member);
const me = await mine();
assert.deepEqual(me.workout, { rounds: { bag: 2 }, items: 1 }); assert.equal(me.workoutDone, true);
assert.deepEqual(me.feedback, { day: today(), text: '가드 올리기', gain: { power: 0.5 } }); assert.equal(me.growth.days[0].check, 'done'); assert.equal(me.growth.days[0].feedback, '가드 올리기');
await call('a', 'POST', '/api/me/feedback/seen'); assert.equal((await mine()).feedback, null);
console.log('✓ 운동 기록 · 피드백 흐름 정상');
