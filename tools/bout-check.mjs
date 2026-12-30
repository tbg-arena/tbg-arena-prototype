// 직접 조작 경기 확인: node tools/bout-check.mjs (저장소는 가짜라 실제 데이터는 안 건드림)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createBout, replay } from '../public/js/arena/bout.mjs';
const require = createRequire(import.meta.url);

// ── 규칙: 같은 기록이면 같은 경기 · 같은 버튼만 치면 못 이김
const card = (id, v = 40, m = 50) => ({ id, stats: { power: v, speed: v, stamina: v, iq: v, chin: v }, style: '인파이팅', guard: '밸런스', focus: ['헤드', '바디'], finisher: null, finMult: 1.2,
  attacks: [['jab', 0.8, 0], ['hook', 1.15, 0.04], ['uppercut', 1.25, 0.03], ['body', 0.8, 0]].map(([cat, dmg, big]) => ({ id: id + cat, name: cat, cat, move: cat, mastery: m, dmg, big, low: cat === 'body' })), evade: { id: `${id}e`, name: '슬립', move: 'slip', mastery: m } });
const winRate = (policy, n = 120) => { let w = 0; for (let i = 0; i < n; i++) { const s = createBout({ a: card('a'), b: card('b'), seed: i * 31 + 5, human: 'b' }); while (s.phase !== 'over') s.step(policy(s)); w += s.result.winnerId === 'b'; } return w / n; };
const up = (s, k) => (s.phase === 'down' ? (s.tick % 5 ? '' : 't') : k);
const mixed = (s) => up(s, s.F.a.act?.t === 5 && s.tick % 10 < 3 ? 'd' : s.tick % 13 === 0 ? 'jbhj'[(s.tick / 13) % 4] : '');
for (const k of 'jshub') assert.ok(winRate((s) => up(s, k)) < 0.25, `${k} 만 연타해도 이김`);
assert.equal(winRate(() => ''), 0);
for (const [k, want] of [['j', ['jab']], ['s', ['straight', 'onetwo']]]) { // 왼쪽 톡은 앞손, 오른쪽 톡은 뒷손 기술만
  const b = card('b'), at = b.attacks[0], seen = new Set(); b.attacks.push({ ...at, id: 'st', move: 'straight' }, { ...at, id: 'ot', move: 'onetwo' });
  const s = createBout({ a: card('a'), b, seed: 7, human: 'b' }); while (s.phase !== 'over') { s.step(up(s, s.tick % 15 ? '' : k)); if (s.F.b.act?.skill) seen.add(s.F.b.act.skill.move); }
  assert.deepEqual([...seen].sort(), [...want].sort());
}
const fair = winRate(mixed); assert.ok(fair > 0.4 && fair < 0.85, `섞어 치는 사람의 승률 ${fair}`);
for (let seed = 1; seed < 30; seed++) {
  const setup = { a: card('a', 55), b: card('b'), seed, human: 'b' }, s = createBout(setup), inputs = [];
  while (s.phase !== 'over') { const k = mixed(s); if (k) inputs.push([s.tick + 1, k]); s.step(k); }
  const r = replay(JSON.parse(JSON.stringify(setup)), inputs);
  assert.deepEqual(r.result, s.result); assert.deepEqual(r.log, s.log);
  assert.ok(replay(setup, inputs, 200).result.winnerId); // 중간에 떠나도 끝까지 치러짐
}

// ── 서버 흐름
Object.assign(process.env, { SHEET_URL: '', SHEET_SECRET: '' });
const store = require('../lib/core/store'), { newMember } = require('../lib/members/model');
const members = ['가가', '나나', '다다'].map((name, i) => ({ ...newMember({ name, phone: `0100000000${i}` }), nickname: name, coins: 0 })), [A, B, C] = members.map((m) => m.id), at = Date.now();
let saved = { members, fights: [], lessons: [], resetV: 99, sessionResetV: 99, callouts: [], sessions: Object.fromEntries(members.map((m) => [m.id, { role: 'member', memberId: m.id, at }])),
  skills: members.flatMap((m) => [['잽', 'jab', 'jab'], ['훅', 'hook', 'hook'], ['슬립', 'defense', 'slip']].map(([name, category, move]) => ({ id: m.id + move, memberId: m.id, name, category, move, mastery: 30, desc: '', createdAt: at }))) };
store.load = async () => structuredClone(saved); store.save = async (db) => { saved = structuredClone(db); };
const { handle } = require('../server');
async function call(who, method, url, body) {
  let status, out;
  await handle({ method, url, body: body || {}, headers: { authorization: `Bearer ${who}` } }, { writeHead: (s) => { status = s; }, end: (d) => { out = d; } });
  return { status, data: JSON.parse(out) };
}
const accept = async (from, to) => { const { data } = await call(from, 'POST', '/api/callouts', { opponentId: to }); const r = await call(to, 'POST', `/api/callouts/${data.id}/respond`, { accept: true }); assert.equal(r.data.status, 'playing'); assert.equal(r.data.bout, undefined); return data.id; };

const id = await accept(A, B), url = `/api/callouts/${id}/bout`;
assert.equal(saved.fights.length, 0);
assert.equal((await call(A, 'POST', `${url}/start`)).status, 404);          // 도전한 사람은 조작 못 함
assert.equal((await call(B, 'POST', url, { inputs: [] })).status, 404);      // 시작 전엔 결과를 못 보냄
const { data: { setup } } = await call(B, 'POST', `${url}/start`);
assert.equal(setup.human, B);
for (const bad of [null, 'jj', [[1]], [[0, 'j']], [[5, 'j'], [5, 'h']], [[1.5, 'j']], [[1, 'x']], [[1, 'jjjjjjj']], [['1', 'j']]]) assert.equal((await call(B, 'POST', url, { inputs: bad })).status, 400);
assert.equal((await call(B, 'POST', url, { inputs: [], leftAt: -1 })).status, 400);
const inputs = [[20, 'j'], [40, 'h'], [60, 'd'], [80, 'j']];
const { data: done } = await call(B, 'POST', url, { inputs, result: { winnerId: B }, delta: 999 }); // 화면이 보낸 승패는 무시
assert.deepEqual(done.result, replay(setup, inputs).result);
assert.equal((await call(B, 'POST', url, { inputs })).status, 404);          // 두 번 못 보냄
const f = saved.fights[0], c = saved.callouts[0];
assert.equal(saved.fights.length, 1); assert.equal(c.status, 'done'); assert.equal(c.bout, undefined); assert.equal(f.seenB, true); assert.equal(f.seenA, false);
assert.equal(f.events.at(-1).type, 'finish'); assert.ok(f.events.every((e) => e.text && !/undefined|NaN/.test(e.text)) && f.events.length < 90);
assert.equal((await call(A, 'GET', '/api/fights')).data[0].punches, null);   // 도전한 사람은 중계를 보기 전엔 결과 · 기록이 안 보임
assert.equal((await call(A, 'GET', `/api/fights/${f.id}`)).status, 200);

// 시작한 뒤 기록 없이 다시 시작하면 자동 경기 (이길 때까지 다시 하기 막기)
const id2 = await accept(A, C); await call(C, 'POST', `/api/callouts/${id2}/bout/start`);
assert.equal((await call(C, 'POST', `/api/callouts/${id2}/bout/start`)).data.done, true); assert.equal(saved.fights.length, 2);
// 수락만 하고 15분이 지나면 자동 경기
const id3 = await accept(B, C); saved.callouts.find((x) => x.id === id3).acceptedAt -= 16 * 60e3;
assert.equal((await call(B, 'GET', '/api/callouts')).data.find((x) => x.id === id3).status, 'done'); assert.equal(saved.fights.length, 3);
console.log(`직접 조작 경기 점검 통과 (섞어 치는 사람 승률 ${Math.round(fair * 100)}%)`);
