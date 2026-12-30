// API 라우터: 각 기능의 routes.js 가 route() 로 API를 등록하고, handle() 이 요청을 처리한다.
// 요청 하나 = 저장소에서 불러오기 → 예전 데이터 정리 → API 실행 → 바뀌었으면 저장 → 응답
const store = require('./store');
const { db, replaceDb, isDirty, setDirty } = require('./db');
const { send, fail, readBody } = require('./http');
const { runMigrations } = require('./migrations');
const { memberById } = require('../members/model');
const { refresh } = require('../attendance/model');
const { canEnter, CLOSED } = require('../auth/allow');

const routes = [];

// 세션 만료: 로그인 후 코치 12시간 · 회원 30일 (고정, 써도 연장 안 됨)
const SESSION_TTL = { coach: 12 * 3600e3, member: 30 * 24 * 3600e3 };
const expired = (s, t) => !(t - s.at < (SESSION_TTL[s.role] ?? 0)); // at 없거나 모르는 역할도 만료
function pruneSessions(t) {
  let n = 0;
  for (const [k, s] of Object.entries(db.sessions || {})) if (expired(s, t)) { delete db.sessions[k]; n++; }
  return n > 0;
}
// auth: null = 로그인 없이 / 'member' = 회원만 / 'coach' = 코치만 / 'any' = 로그인한 누구나
// handler(req, res, { params, body, me, session, token }) — me: 로그인한 회원 (코치면 null)
const NO_NICK_OK = new Set(['/api/me/nickname', '/api/logout']); // 닉네임을 정하기 전에 쓸 수 있는 API
const route = (method, pattern, auth, handler) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, auth, handler });
};

// 요청은 한 번에 하나씩 처리 (불러오기 → 처리 → 저장이 섞이지 않도록)
let queue = Promise.resolve();
function handle(req, res) {
  const run = queue.then(() => handleApi(req, res));
  queue = run.catch(() => {});
  return run;
}

const RETRIES = 3;
// 저장이 겹쳤을 때 다시 처리하기 전에 쉬는 시간(ms). i: 몇 번째 재시도인지 (0부터)
// TODO(human): 지금은 바로 다시 한다. 필요하면 재시도할수록 길게, 요청마다 조금 다르게
const retryWait = (i) => 0;
async function handleApi(req, res) {
  for (let i = 0; ; i++) {
    const out = await attempt(req, i < RETRIES);
    if (!out) { await new Promise((r) => setTimeout(r, retryWait(i))); continue; } // 다른 요청이 먼저 저장함 → 새 데이터로 처음부터 다시
    res.writeHead(...out.head);
    return res.end(...out.body);
  }
}

// 한 번 처리하고 응답을 돌려준다. 응답은 저장이 끝난 뒤에 보낸다 (서버리스는 응답 후 바로 멈출 수 있음)
// 저장이 충돌했고 다시 해볼 수 있으면(canRetry) null
async function attempt(req, canRetry) {
  const out = { head: [200], body: [] };
  const res = { writeHead: (...a) => { out.head = a; return res; }, end: (...a) => { out.body = a; return res; } };
  let data;
  try { data = await store.load(); }
  catch (e) { console.error(e); fail(res, 503, `저장소 연결 실패: ${e.message}`); return out; }
  replaceDb(data);
  const migrated = await runMigrations(db);
  setDirty(pruneSessions(Date.now()) || migrated); // 정리된 게 있으면 이번 요청에서 저장
  try { await dispatch(req, res, new URL(req.url, 'http://x')); }
  catch (e) { console.error(e); if (!out.body.length) fail(res, 500, '서버 오류'); }
  if (isDirty()) {
    try { await store.save(db); }
    catch (e) {
      if (e.code === 'CONFLICT' && canRetry) return null;
      console.error(e);
      if (e.code === 'CONFLICT') fail(res, 409, '지금 이용이 많아요. 잠시 후 다시 시도해 주세요.');
      else fail(res, 500, `저장 실패: ${e.message}`);
    }
  }
  return out;
}

async function dispatch(req, res, url) {
  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = url.pathname.match(r.re);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    const session = db.sessions[token];
    let me = null;
    if (r.auth) {
      if (!session) return fail(res, 401, '로그인이 필요합니다.'); // 만료된 세션은 위 pruneSessions 가 이미 지움
      if (r.auth !== 'any' && session.role !== r.auth) return fail(res, 403, '권한이 없습니다.');
      if (session.role === 'member') {
        me = memberById(session.memberId);
        if (!me) { delete db.sessions[token]; return fail(res, 401, '회원 정보가 없습니다.'); }
        if (!canEnter(me)) return fail(res, 401, CLOSED); // 이미 로그인해 둔 사람도 (화면이 로그인으로 돌아감)
        if (!me.nickname && !NO_NICK_OK.has(url.pathname)) return send(res, 403, { error: '닉네임을 먼저 정해 주세요.', code: 'NO_NICK' });
        refresh(me);
      }
    }
    const body = ['POST', 'PUT'].includes(req.method) ? (req.body = await readBody(req)) : {}; // 다시 처리할 때 또 읽을 수 있게 남겨 둠
    return await r.handler(req, res, { params, body, me, session, token });
  }
  fail(res, 404, 'not found');
}

module.exports = { route, handle };
