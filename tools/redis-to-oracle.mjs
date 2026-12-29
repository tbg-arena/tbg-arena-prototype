// Redis → 오라클 데이터 이전: node tools/redis-to-oracle.mjs
// .env 에 KV_REST_API_URL · KV_REST_API_TOKEN · ORACLE_* 필요. Redis 는 읽기만 하고, 백업을 data/backup/ 에 남긴다.
// 전환 전에는 여러 번 해도 된다 (최신 Redis 내용으로 다시 복사). 앱이 오라클에 한 번이라도 저장했으면 덮어쓰지 않고 멈춘다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
process.loadEnvFile('.env');
process.env.STORE = '';
const redis = require('../lib/core/store');
const { oracleStore } = redis;
if (redis.kind !== 'redis') throw new Error('.env 에 KV_REST_API_URL · KV_REST_API_TOKEN 이 없어요.');

const db = await redis.load();
if (!db.members.length) throw new Error('Redis 에 회원이 없어요. 주소가 맞는지 확인하세요.');
for (const f of db.fights) f.events = await redis.events(f);
fs.mkdirSync('data/backup', { recursive: true });
const file = `data/backup/redis-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
fs.writeFileSync(file, JSON.stringify(db));
console.log(`백업: ${file}`);

await oracleStore.load(); // 연결
const c = await require('oracledb').getPool().getConnection();
try {
  // ver 1 = 이 스크립트가 넣은 그대로. 확인과 삭제를 한 문장으로 해서 그 사이 저장된 것을 지우지 않는다
  await c.execute("DELETE FROM kv WHERE k = 'tbg:db' AND ver = 1");
  const { rows } = await c.execute("SELECT ver FROM kv WHERE k = 'tbg:db'");
  if (rows.length) throw new Error('앱이 이미 오라클에 저장한 기록이 있어요. 덮어쓰지 않고 멈춥니다.');
  await c.execute("DELETE FROM kv WHERE k LIKE 'tbg:fight:%'");
  await c.commit();
} finally { await c.close(); }
await oracleStore.load(); // 비워진 상태의 버전으로 맞춤
await oracleStore.save(db);

const copy = await oracleStore.load();
for (const f of copy.fights) f.events = await oracleStore.events(f);
assert.deepEqual(copy, JSON.parse(fs.readFileSync(file, 'utf8')));
console.log(`✓ 이전 완료, 내용 일치: 회원 ${copy.members.length}명 · 경기 ${copy.fights.length}개`);
await require('oracledb').getPool().close(0);
