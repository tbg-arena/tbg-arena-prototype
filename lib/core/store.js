// 저장소: STORE=oracle 이면 오라클, 아니면 Redis(Upstash REST)가 설정돼 있으면 Redis, 아니면 로컬 파일(data/db.json)
// - 오라클: ORACLE_* 가 있어도 STORE=oracle 이 없으면 안 씀 (로컬에서 실서버 데이터를 건드리지 않도록)
// - Vercel 마켓플레이스 Upstash: KV_REST_API_URL / KV_REST_API_TOKEN
// - Upstash 직접 연결:          UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
// 경기 중계(events)는 용량이 커서 Redis · 오라클에서는 경기별 키로 따로 저장한다.
const fs = require('fs');
const path = require('path');

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const PREFIX = process.env.STORE_PREFIX || process.env.REDIS_PREFIX || 'tbg';
const DATA_DIR = path.join(__dirname, '..', '..', 'data'); // 프로젝트 루트의 data/
const DB_FILE = path.join(DATA_DIR, 'db.json');

const empty = () => ({ members: [], skills: [], callouts: [], fights: [], lessons: [], signups: [], sessions: {} });

async function redis(cmd) {
  const res = await fetch(REDIS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`Redis ${cmd[0]} 실패: ${data.error || res.status}`);
  return data.result;
}

const redisStore = {
  kind: 'redis',
  async load() {
    const raw = await redis(['GET', `${PREFIX}:db`]);
    return { ...empty(), ...(raw ? JSON.parse(raw) : {}) };
  },
  async save(db) {
    // 새 경기의 중계 데이터는 경기별 키로 분리
    for (const f of db.fights) {
      if (!f.events) continue;
      await redis(['SET', `${PREFIX}:fight:${f.id}`, JSON.stringify(f.events)]);
      delete f.events;
    }
    await redis(['SET', `${PREFIX}:db`, JSON.stringify(db)]);
  },
  async events(f) {
    if (f.events) return f.events;
    const raw = await redis(['GET', `${PREFIX}:fight:${f.id}`]);
    return raw ? JSON.parse(raw) : [];
  },
  async dropFights(ids) {
    if (ids.length) await redis(['DEL', ...ids.map((id) => `${PREFIX}:fight:${id}`)]);
  },
};

// 오라클 Autonomous Database: 표 하나(kv: k 키, v JSON, ver 버전)에 Redis 와 같은 키로 저장
// - 로컬: ORACLE_WALLET_DIR (지갑 폴더) / Vercel: ORACLE_WALLET_PEM (ewallet.pem 내용) + ORACLE_CONNECT (tnsnames.ora 의 접속 주소)
let pool = null;
function oraclePool() {
  const oracledb = require('oracledb'); // 오라클을 쓸 때만 불러옴
  const dir = process.env.ORACLE_WALLET_DIR;
  pool ||= oracledb.createPool({
    user: process.env.ORACLE_USER,
    password: process.env.ORACLE_PASSWORD,
    connectString: process.env.ORACLE_CONNECT || 'tbgarena_tp',
    walletPassword: process.env.ORACLE_WALLET_PASSWORD,
    ...(process.env.ORACLE_WALLET_PEM ? { walletContent: process.env.ORACLE_WALLET_PEM } : { configDir: dir, walletLocation: dir }),
    poolMin: 0, poolMax: 1, // 요청을 하나씩 처리하므로 1개면 충분 (무료 DB는 동시 접속 30개까지)
    connectTimeout: 5,
  }).catch((e) => { pool = null; throw e; }); // 실패한 연결은 다음 요청에서 다시 시도
  return pool;
}
async function oracle(fn) {
  let conn;
  try {
    conn = await (await oraclePool()).getConnection();
    return await fn(conn, require('oracledb'));
  } catch (e) {
    if (e.code === 'CONFLICT') throw e;
    console.error(e); // 오류 문구에 접속 주소가 들어 있을 수 있어 화면에는 코드만 보낸다
    throw new Error(`오라클 오류 ${e.code || ''}`.trim());
  } finally {
    if (conn) await conn.close().catch((e) => console.error(e)); // 커밋 안 된 변경은 여기서 취소됨
  }
}
async function oracleGet(k) {
  return oracle(async (c, { STRING }) => {
    const { rows } = await c.execute('SELECT v, ver FROM kv WHERE k = :k', { k }, { fetchInfo: { V: { type: STRING } } });
    return rows[0] || [null, 0];
  });
}
const conflict = () => Object.assign(new Error('다른 요청이 먼저 저장함'), { code: 'CONFLICT' });
let loadedVer = 0;  // 이번 요청이 읽은 버전 (router.js 가 요청을 하나씩 처리하므로 섞이지 않음)
let dropped = [];   // 이번 요청에서 지울 중계. 충돌하면 안 지워지도록 save 에서 같이 지운다

const oracleStore = {
  kind: 'oracle',
  async load() {
    dropped = [];
    const [raw, ver] = await oracleGet(`${PREFIX}:db`);
    loadedVer = ver;
    return { ...empty(), ...(raw ? JSON.parse(raw) : {}) };
  },
  // 읽은 뒤 다른 요청이 저장했으면 아무것도 바꾸지 않고 CONFLICT 오류를 낸다
  async save(db) {
    await oracle(async (c, { CLOB }) => {
      const json = (x) => ({ val: JSON.stringify(x), type: CLOB });
      const k = `${PREFIX}:db`, v = json({ ...db, fights: db.fights.map(({ events, ...f }) => f) });
      if (loadedVer) {
        const r = await c.execute('UPDATE kv SET v = :v, ver = ver + 1 WHERE k = :k AND ver = :ver', { v, k, ver: loadedVer });
        if (!r.rowsAffected) throw conflict();
      } else {
        await c.execute('INSERT INTO kv (k, v) VALUES (:k, :v)', { k, v }).catch((e) => { throw e.errorNum === 1 ? conflict() : e; });
      }
      for (const id of dropped) await c.execute('DELETE FROM kv WHERE k = :k', { k: `${PREFIX}:fight:${id}` });
      for (const f of db.fights) {
        if (f.events) await c.execute('INSERT INTO kv (k, v) VALUES (:k, :v)', { k: `${PREFIX}:fight:${f.id}`, v: json(f.events) });
      }
      await c.commit();
    });
  },
  async events(f) {
    if (f.events) return f.events;
    const [raw] = await oracleGet(`${PREFIX}:fight:${f.id}`);
    return raw ? JSON.parse(raw) : [];
  },
  async dropFights(ids) { dropped.push(...ids); },
};

const fileStore = {
  kind: 'file',
  async load() {
    if (!fs.existsSync(DB_FILE)) return empty();
    try { return { ...empty(), ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; }
    catch (e) { console.error('DB 로드 실패, 새로 시작합니다:', e.message); return empty(); }
  },
  async save(db) {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  },
  async events(f) { return f.events || []; },
  async dropFights() {}, // 파일 저장소는 중계 데이터가 db.json 안에 있어 따로 지울 것 없음
};

// Vercel에서는 파일에 저장할 수 없으므로 연결된 저장소가 없으면 원인을 알려준다
const missingStore = {
  kind: 'none',
  async load() { throw new Error('Vercel에 저장소가 연결되지 않았어요. (STORE=oracle 과 ORACLE_* 환경변수 없음) 설정 후 Redeploy 해주세요.'); },
  async save() { throw new Error('저장소 없음'); },
  async events() { return []; },
  async dropFights() {},
};

module.exports = process.env.STORE === 'oracle' ? oracleStore : REDIS_URL && REDIS_TOKEN ? redisStore : process.env.VERCEL ? missingStore : fileStore;
module.exports.oracleStore = oracleStore; // tools/redis-to-oracle.mjs 용
