// 커리큘럼 화면 API: 주차 동작 영상 링크 · 주차 기술 목록 · 회원이 받은 주차: node tools/curriculum-check.mjs (저장소는 가짜라 실제 데이터는 안 건드림)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
Object.assign(process.env, { SHEET_URL: '', SHEET_SECRET: '' });
const store = require('../lib/core/store');
const { newMember } = require('../lib/members/model');
const at = Date.now();
const A = newMember({ name: '가가', phone: '01000000001' });
A.nickname = '가가';
let saved = {
  members: [A], skills: [], callouts: [], fights: [], lessons: [], resetV: 99, sessionResetV: 99, gym: { lat: 37, lng: 127 },
  sessions: { a: { role: 'member', memberId: A.id, at }, coach: { role: 'coach', at } },
};
store.load = async () => structuredClone(saved);
store.save = async (db) => { saved = structuredClone(db); };
const { handle } = require('../server');
async function call(token, method, url, body) {
  let status, out;
  await handle({ method, url, body: body || {}, headers: { authorization: `Bearer ${token}` } }, { writeHead: (s) => { status = s; }, end: (d) => { out = d; } });
  return { status, data: JSON.parse(out) };
}

// 주차 기술 목록: 대표 기술 + 추가 기술 (1주 원투 = 원투 · 잽 · 스트레이트), 영상은 처음엔 없음
const weeks = (await call('a', 'GET', '/api/curriculum')).data;
assert.ok(weeks.length >= 1);
assert.deepEqual(weeks[0].moves.map((s) => s.name), ['원투', '잽', '스트레이트']);
assert.deepEqual(weeks[0].moves[0], { name: '원투', category: 'jab', move: 'onetwo' });
assert.equal(weeks[0].video, '');
const noSkill = weeks.find((w) => !w.skill);
if (noSkill) assert.deepEqual(noSkill.moves, []);                                              // 이해 · 스파링 주차

// 영상 링크: https 만, 비우면 지움, 안 보내면(예전 화면) 그대로
const w1 = weeks[0], put = (body) => call('coach', 'PUT', `/api/coach/curriculum/${w1.id}`, { title: w1.title, content: w1.content, points: w1.points, stats: w1.stats, skill: { name: w1.skill, category: w1.skillCat, move: w1.skillMove }, ...body });
assert.equal((await put({ video: 'http://youtu.be/abcdefghijk' })).status, 400);
assert.equal((await put({ video: 'javascript:alert(1)' })).status, 400);
assert.equal((await put({ video: '유튜브' })).status, 400);
let r = await put({ video: '  https://youtu.be/abcdefghijk  ' });
assert.equal(r.status, 200); assert.equal(r.data[0].video, 'https://youtu.be/abcdefghijk');
r = await put({}); assert.equal(r.data[0].video, 'https://youtu.be/abcdefghijk');           // video 없이 고쳐도 남음
assert.deepEqual(r.data[0].moves.map((s) => s.name), ['원투', '잽', '스트레이트']);             // 고쳐도 추가 기술은 그대로
r = await put({ video: '' }); assert.equal(r.data[0].video, '');
assert.equal((await call('a', 'PUT', `/api/coach/curriculum/${w1.id}`, { title: 'x' })).status, 403); // 회원은 못 고침

// 회원이 받은 주차: 처음 설정으로 고른 주차는 day = null
assert.deepEqual((await call('a', 'GET', '/api/me/lessons')).data, []);
assert.equal((await call('a', 'POST', '/api/me/setup', { weeks: [1, 2] })).status, 200);
const got = (await call('a', 'GET', '/api/me/lessons')).data;
assert.deepEqual(got.map((l) => l.weekId).sort(), [weeks[0].id, weeks[1].id].sort());
assert.ok(got.every((l) => l.day === null));
assert.equal((await call('coach', 'GET', '/api/me/lessons')).status, 403);

console.log('curriculum-check OK');
