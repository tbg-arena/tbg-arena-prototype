// 기록 탭 API: 능력치 오각형의 '이번 주(월요일부터) 오른 양' · 출석 달력에서 누른 날 하나: node tools/record-check.mjs (저장소는 가짜라 실제 데이터는 안 건드림)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
Object.assign(process.env, { SHEET_URL: '', SHEET_SECRET: '' });
const store = require('../lib/core/store');
const { newMember } = require('../lib/members/model');
const { today } = require('../lib/core/util');
const at = Date.now(), DAY = 864e5;
const t = today(at), ago = (n) => today(at - n * DAY);
const mon = ago((new Date(t + 'T00:00:00Z').getUTCDay() + 6) % 7);
const A = newMember({ name: '가가', phone: '01000000001' });
A.nickname = '가가';
// 최근 8일 매일: 출석 + 코치가 확인한 샌드백 라운드 (파워 +0.5씩)
A.attendLog = []; A.train = {}; A.feedback = {};
for (let i = 0; i <= 7; i++) { const d = ago(i); A.attendLog.push(d); A.train[d] = { rounds: { bag: 3 }, delta: { power: 0.5 } }; A.feedback[d] = { text: i === 2 ? '가드!' : '', at, seen: true }; }
A.attendLog.sort();
let saved = {
  members: [A], skills: [], callouts: [], fights: [], lessons: [], conditioning: [], resetV: 99, sessionResetV: 99, gym: { lat: 37, lng: 127 },
  sessions: { a: { role: 'member', memberId: A.id, at } },
};
store.load = async () => structuredClone(saved);
store.save = async (db) => { saved = structuredClone(db); };
const { handle } = require('../server');
async function call(token, method, url, body) {
  let status, out;
  await handle({ method, url, body: body || {}, headers: { authorization: `Bearer ${token}` } }, { writeHead: (s) => { status = s; }, end: (d) => { out = d; } });
  return { status, data: JSON.parse(out) };
}

// 이번 주 = 월요일부터 오늘까지 (최근 7일과 다름)
const g = (await call('a', 'GET', '/api/me')).data.member.growth;
const daysThisWeek = [...Array(8).keys()].filter((i) => ago(i) >= mon).length;
assert.equal(g.mon, mon);
assert.equal(g.week.power, 3.5);                                           // 최근 7일 × 0.5
assert.equal(g.thisWeek.power || 0, Math.round(daysThisWeek * 0.5 * 10) / 10);

// 그날 하나
let r = await call('a', 'GET', `/api/me/log?day=${ago(2)}`);
assert.equal(r.data.days.length, 1);
assert.equal(r.data.days[0].day, ago(2));
assert.deepEqual(r.data.days[0].training, { bag: 3 });
assert.equal(r.data.days[0].feedback, '가드!');
assert.equal(r.data.days[0].total.power, 0.5);
r = await call('a', 'GET', `/api/me/log?day=${ago(30)}`); assert.deepEqual(r.data.days, []);           // 아무것도 안 한 날
r = await call('a', 'GET', `/api/me/log?day=${today(at + 2 * DAY)}`); assert.deepEqual(r.data.days, []); // 앞날
r = await call('a', 'GET', '/api/me/log?day=yesterday'); assert.equal(r.data.days.length, 8);          // 잘못된 값은 예전처럼 최근 60일
r = await call('a', 'GET', '/api/me/log'); assert.equal(r.data.days.length, 8);

console.log('✓ 기록 탭(이번 주 능력치 · 하루 기록) 정상');
