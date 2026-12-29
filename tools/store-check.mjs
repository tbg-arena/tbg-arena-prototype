// 저장 충돌 · 실패 처리: node tools/store-check.mjs (가짜 저장소라 실제 데이터는 안 건드림)
// 실제 오라클까지: node tools/store-check.mjs --oracle (.env 의 ORACLE_* 사용, 시험용 키만 쓰고 끝나면 지움)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const live = process.argv.includes('--oracle');
if (live) process.loadEnvFile('.env');
Object.assign(process.env, { SHEET_URL: '', SHEET_SECRET: '', STORE: live ? 'oracle' : '', STORE_PREFIX: `check-${Date.now()}` });
const store = require('../lib/core/store');

if (live) {
  const text = '가드 올리기 🥊'.repeat(20000); // 32KB 를 넘는 한글
  try {
    let t = Date.now();
    const db = await store.load();
    console.log(`첫 접속 ${Date.now() - t}ms`);
    db.memo = text; db.fights = [{ id: 'f1', events: [{ text }] }];
    await store.save(db);
    t = Date.now();
    const again = await store.load();
    console.log(`다시 읽기 ${Date.now() - t}ms`);
    assert.equal(again.memo, text); assert.equal(again.fights[0].events, undefined);
    assert.deepEqual(await store.events(again.fights[0]), [{ text }]);
    // 같은 버전으로 두 번 저장하면 두 번째는 충돌이고, 중계도 지워지지 않는다
    const { oracleStore } = store;
    await oracleStore.save({ ...again, memo: '먼저' });
    await oracleStore.dropFights(['f1']);
    await assert.rejects(oracleStore.save({ ...again, memo: '나중' }), { code: 'CONFLICT' });
    const last = await store.load();
    assert.equal(last.memo, '먼저'); assert.equal((await store.events({ id: 'f1' })).length, 1);
    await store.dropFights(['f1']); await store.save({ ...last, fights: [] });
    assert.deepEqual(await store.events({ id: 'f1' }), []);
    console.log('✓ 오라클 저장 · 충돌 · 중계 삭제 정상');
  } finally {
    const c = await require('oracledb').getPool().getConnection().catch(() => null);
    if (c) {
      await c.execute('DELETE FROM kv WHERE k LIKE :p', { p: `${process.env.STORE_PREFIX}:%` }, { autoCommit: true });
      console.log('남은 줄', (await c.execute('SELECT COUNT(*) FROM kv')).rows[0][0]);
      await c.close(); await require('oracledb').getPool().close(0);
    }
  }
} else {
  let saved = { members: [], skills: [], callouts: [], fights: [], lessons: [], signups: [], sessions: {}, resetV: 99, sessionResetV: 99 };
  let fails = [], loads = 0;
  store.load = async () => { loads++; return structuredClone(saved); };
  store.save = async (db) => { const e = fails.shift(); if (e) throw e; saved = structuredClone(db); };
  const conflict = () => Object.assign(new Error('충돌'), { code: 'CONFLICT' });
  const srv = require('node:http').createServer(require('../server')).listen(0);
  await new Promise((r) => srv.once('listening', r));
  const login = () => fetch(`http://localhost:${srv.address().port}/api/coach/login`, { method: 'POST', body: JSON.stringify({ pin: process.env.COACH_PIN || '1234' }) });
  await login(); loads = 0; const before = Object.keys(saved.sessions).length;
  assert.equal(before, 1);
  fails = [conflict(), conflict()];
  assert.equal((await login()).status, 200); assert.equal(loads, 3);           // 새로 읽어 다시 처리 (요청 본문도 그대로)
  assert.equal(Object.keys(saved.sessions).length, before + 1);                 // 결과는 한 번만 남음
  fails = [1, 2, 3, 4].map(conflict); assert.equal((await login()).status, 409); // 계속 겹치면 실패로 알림
  fails = [new Error('끊김')]; assert.equal((await login()).status, 500);        // 저장 실패가 성공(200)으로 가지 않음
  srv.close(); srv.closeAllConnections();
  console.log('✓ 저장 충돌 · 실패 처리 정상');
}
