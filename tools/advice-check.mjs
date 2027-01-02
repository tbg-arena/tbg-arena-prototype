// 기록 탭 '지금 나에게 필요한 것' 추천 규칙: node tools/advice-check.mjs (저장소는 가짜라 실제 데이터는 안 건드림)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
Object.assign(process.env, { SHEET_URL: '', SHEET_SECRET: '' });
const store = require('../lib/core/store');
const { newMember } = require('../lib/members/model');
const { today } = require('../lib/core/util');
const at = Date.now(), ago = (n) => today(at - n * 864e5);
const mk = (name, phone) => { const m = newMember({ name, phone }); m.nickname = name; return m; };
const skill = (m, name, category, move, mastery) => ({ id: `${m.id}-${name}`, memberId: m.id, name, category, move, mastery, desc: '', createdAt: at });

// A: 처음 온 회원 · B: 열흘째 안 옴 · C: 꾸준히 나오는데 샌드백만, 무게 · 유산소 없음, 스텝 숙련 낮음, 필살기 없음 · D: 파워가 가장 낮고 무게 운동 없음
const A = mk('가가', '01000000001'), B = mk('나나', '01000000002'), C = mk('다다', '01000000003'), D = mk('라라', '01000000004');
B.attendLog = [ago(10), ago(12)];
C.attendLog = [ago(1), ago(3), ago(5), ago(8)];
C.train = Object.fromEntries(C.attendLog.map((d) => [d, { rounds: { bag: 4 }, delta: {} }]));
C.stats = { power: 30, speed: 28, stamina: 26, iq: 27, chin: 25 };
D.attendLog = [ago(1), ago(2), ago(4)];
D.train = Object.fromEntries(D.attendLog.map((d) => [d, { rounds: { bag: 2, mitt: 2, shadow: 2, spar: 2, rope: 2 }, delta: {} }]));
D.stats = { power: 8, speed: 30, stamina: 30, iq: 30, chin: 30 };
const skills = [
  skill(C, '잽', 'jab', 'jab', 40), skill(C, '스트레이트', 'jab', 'straight', 40), skill(C, '원투', 'jab', 'onetwo', 40),
  skill(C, '워킹 스텝', 'step', 'walk', 10), skill(C, 'L 스텝', 'step', 'lstep', 10),
];
const cond = [{ id: 'c1', memberId: D.id, day: ago(1), exercise: '플랭크', kg: null, amount: 60, unit: 'sec', sets: 3, memo: '', at }];
let saved = {
  members: [A, B, C, D], skills, conditioning: cond, callouts: [], fights: [], lessons: [], resetV: 99, sessionResetV: 99, gym: { lat: 37, lng: 127 },
  sessions: Object.fromEntries([A, B, C, D].map((m, i) => ['t' + i, { role: 'member', memberId: m.id, at }])),
};
store.load = async () => structuredClone(saved);
store.save = async (db) => { saved = structuredClone(db); };
const { handle } = require('../server');
async function advice(token) {
  let status, out;
  await handle({ method: 'GET', url: '/api/me/advice', body: {}, headers: { authorization: `Bearer ${token}` } }, { writeHead: (s) => { status = s; }, end: (d) => { out = d; } });
  assert.equal(status, 200);
  return JSON.parse(out);
}
const titles = (list) => list.map((t) => t.title);

const a = await advice('t0');
assert.equal(a[0].tag, '출석'); assert.match(a[0].title, /첫 출석/);
const b = await advice('t1');
assert.equal(b[0].tag, '출석'); assert.match(b[0].why, /10일 전/);

const c = await advice('t2');
assert.ok(c.length <= 3, '추천은 3개까지');
console.log('C:', titles(c).join(' / '));
// 파워가 가장 높아서 근력보다 스텝(숙련 10 vs 40) · 유산소(체력이 아래에서 두 번째) · 콤비가 먼저
assert.deepEqual(titles(c), ['스텝 연습 더 하기', '유산소 늘리기', '콤비네이션 연습하기']);
assert.ok(c.some((t) => t.tag === '콤비' && t.go === '#/combos'), '열린 콤비가 있는데 필살기가 없으면 콤비 추천');
assert.ok(!c.some((t) => t.tag === '출석'), '꾸준히 나오면 출석 추천 없음');

// 스텝 숙련이 확실히 낮은 회원: 분류 추천 (콤비 · 근력보다 점수가 낮을 수 있어서 규칙만 따로 본다)
const { adviceOf } = require('../lib/fighter/advice');
const { db, replaceDb } = require('../lib/core/db');
replaceDb(structuredClone(saved));
const C2 = db.members.find((m) => m.id === C.id);
C2.finisher = ['x']; db.conditioning.push({ id: 'c2', memberId: C.id, day: ago(1), exercise: '데드리프트', kg: 40, amount: 10, unit: 'rep', sets: 3, memo: '', at },
  { id: 'c3', memberId: C.id, day: ago(1), exercise: '로잉', kg: null, amount: 600, unit: 'sec', sets: 1, memo: '', at });
const c2 = adviceOf(C2);
console.log('C2:', titles(c2).join(' / '));
const step = c2.find((t) => t.title === '스텝 연습 더 하기');
assert.ok(step, '스텝 숙련이 가장 낮으면 스텝 연습 추천'); assert.equal(step.go, '#/curriculum/skills'); assert.match(step.why, /평균 10/);
assert.ok(!titles(c2).includes('근력 운동 더 하기') && !titles(c2).includes('유산소 늘리기'), '무게 · 유산소를 했으면 그 추천은 없음');

// 파워가 가장 낮은데 무게 운동이 없음: 근력 추천에 합쳐지고 '파워 키우기'는 따로 안 나옴
const d = await advice('t3');
console.log('D:', titles(d).join(' / '));
const str = d.find((t) => t.title === '근력 운동 더 하기');
assert.ok(str && /파워가 가장 낮아요/.test(str.why));
assert.ok(!titles(d).includes('파워 키우기'));
assert.equal(d[0].title, '근력 운동 더 하기');

console.log('✓ 지금 나에게 필요한 것 추천 정상');
