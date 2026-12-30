// 서버 엔진의 모든 세부 기술이 경기 화면에서 서기(idle)가 아닌 동작으로 나오는지, 다른 기술과 겹치지 않는지 점검
//   node tools/move-check.mjs
import assert from 'node:assert';
import { createRequire } from 'node:module';
globalThis.Image = class {}; globalThis.document = {}; globalThis.window = { addEventListener() {} }; // arena.js 가 불러올 때 그림을 만들어서 흉내만 냄
const { MOVES } = createRequire(import.meta.url)('../lib/fights/engine.js');
const { hitmanFrame } = await import('../public/js/arena/arena.js');
const { MOVE_FX, DODGE_LABEL } = await import('../public/js/arena/moves.js');
const EVADE = ['defense', 'step'];
const look = (kind, hand = 0) => JSON.stringify([0.05, 0.3, 0.5, 0.7, 0.95].map((p) => hitmanFrame({ lying: 0 }, { kind, p, hand }, 0)));
const seen = new Map();
for (const [cat, list] of Object.entries(MOVES)) for (const [id] of list) {
  const fx = MOVE_FX[id];
  assert(EVADE.includes(cat) ? DODGE_LABEL[id] : fx, `${id}: moves.js 에 동작이 없음`);
  const kinds = fx ? [...fx.seq.map(([k]) => k), fx.hit] : [id];
  for (const k of kinds) assert(!look(k).match(/\["idle",\d+\]/), `${id}: '${k}' 가 서기로 나옴`);
  const key = (fx ? fx.seq.map(([k]) => look(k)) : [look(id)]).join('|'), dup = seen.get(key);
  assert(!dup, `${id}: ${dup} 와 같은 동작`);
  seen.set(key, id);
}
// 왼손 · 오른손이 다르게 보여야 하는 동작
for (const k of ['jab', 'hook', 'shorthook', 'upper', 'shortupper', 'body', 'bodyhook', 'bodyupper']) assert.notEqual(look(k, 0), look(k, 1), `${k}: 왼손 · 오른손이 같은 동작`);
// 기존 '바디 잽'(바디 스트레이트에 붙어 있던 것)은 새 동작으로, 바디 스트레이트는 그대로
const { runMigrations } = createRequire(import.meta.url)('../lib/core/migrations.js');
createRequire(import.meta.url)('../lib/lessons/migrate.js');
const old = (name) => ({ name, category: 'body', move: 'bodystraight' });
const db = { skills: [old('바디 잽'), old('바디 스트레이트')], lessons: [], curriculum: [{ title: '바디 잽', skill: ['바디 잽', 'body', 'bodystraight'] }] };
assert(await runMigrations(db));
assert.deepEqual([...db.skills.map((s) => s.move), db.curriculum[0].skill[2]], ['bodyjab', 'bodystraight', 'bodyjab']);
assert(!(await runMigrations(db)), '두 번째 실행에도 데이터가 바뀜');
console.log(`기술 ${Object.values(MOVES).flat().length}개 동작 확인`);
