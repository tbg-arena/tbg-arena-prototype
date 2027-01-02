// 선수 API: 내 정보 · 내 전략 · 필살기 콤보 · 랭킹(회원 목록) · 선수 분석
require('./migrate');
require('./growth'); // /api/me 에 최근 7일 성장 (growth)
const { route } = require('../core/router');
const { addMeta } = require('../core/meta');
const { db, save } = require('../core/db');
const { send, fail } = require('../core/http');
const { memberById } = require('../members/model');
const { unseenOf } = require('../fights/model');
const { STRATEGY, finisherError, viewFor, skillsView, publicMember, privateMember } = require('./model');
const { recommendStrategy } = require('./recommend');
const { adviceOf } = require('./advice');
const { FIN_LEN } = require('../fights/engine');
const { nickOf, nameFor } = require('../nickname/model');
const { memberLook } = require('./model');
const { today } = require('../core/util');

addMeta({ strategy: STRATEGY, finLen: FIN_LEN });

// 홈 체육관에서 훈련하는 사람들의 모습 (이름은 안 보냄): 코치 = 신 등급 회원, 나머지 둘은 오늘 출석한 회원부터, 날마다 다르게
function gymCast(me) {
  const day = today(), lookFor = (m) => m && { gender: m.gender || 'M', look: memberLook(m) };
  const luck = (m) => [...(day + m.id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7), here = (m) => m.attended && m.attendDay === day;
  const mates = db.members.filter((m) => m.nickname && !m.god && m.id !== me.id).sort((a, b) => here(b) - here(a) || luck(a) - luck(b));
  return { coach: lookFor(db.members.find((m) => m.god && m.id !== me.id)) || null, mates: mates.slice(0, 2).map(lookFor) };
}

// 회원: 지금 나에게 필요한 것 (기록 탭 추천, advice.js)
route('GET', '/api/me/advice', 'member', async (req, res, { me }) => send(res, 200, adviceOf(me)));

route('GET', '/api/me', 'member', async (req, res, { me }) => {
  // 아직 안 본 경기 = 콜아웃 수락으로 치러진 경기 (상대 이름과 함께)
  const unseen = unseenOf(me).map((f) => {
    const oid = f.a === me.id ? f.b : f.a;
    return { id: f.id, name: nickOf(memberById(oid)) };
  });
  const view = viewFor(me);
  const skills = skillsView(me.id, view);
  send(res, 200, {
    member: privateMember(me, view),
    skills,
    recommend: recommendStrategy(me, skills), // 기본 전략 추천 (배운 게 없으면 null)
    pendingForMe: db.callouts.filter((c) => c.opponentId === me.id && ['pending_opponent', 'playing'].includes(c.status)).length, // 답할 도전 + 싸울 경기
    unseenFights: unseen,
gym: gymCast(me),
  });
});

route('PUT', '/api/me/strategy', 'member', async (req, res, { me, body }) => {
  const s = { ...me.strategy };
  for (const k of ['stance', 'guard', 'style']) if (STRATEGY[k].includes(body[k])) s[k] = body[k];
  if (Array.isArray(body.focus)) {
    const r = body.focus.filter((x) => STRATEGY.focus.includes(x));
    if (r.length) s.focus = r;
  }
  me.strategy = s; save();
  send(res, 200, privateMember(me, viewFor(me)));
});

// 필살기 콤보 (회원당 1개): 내 기술 id FIN_LEN 범위 (펀치 없이 디펜스·스텝만도 됨). null 이면 해제
route('PUT', '/api/me/finisher', 'member', async (req, res, { me, body }) => {
  const c = body.finisher;
  const bad = finisherError(me, c);
  if (bad) return fail(res, 400, bad);
  me.finisher = c ? c.map(String) : null;
  delete me.combos; // 일반 콤보는 없어짐 (예전 데이터 정리)
  save(); send(res, 200, privateMember(me, viewFor(me)));
});

route('GET', '/api/members', 'any', async (req, res, { me }) => {
  const view = viewFor(me);
  const played = (m) => m.wins + m.losses + m.draws > 0; // 0경기 회원(기본 1000점)이 경기 뛴 회원 위로 오지 않게
  const list = me ? db.members.filter((m) => m.nickname) : db.members; // 회원의 랭킹 · 콜아웃 목록에는 닉네임을 정한 회원만
  send(res, 200, list.map((m) => ({ ...publicMember(m, view), name: nameFor(m, me) })).sort((a, b) => played(b) - played(a) || b.points - a.points || b.power - a.power));
});

route('GET', '/api/members/:id', 'any', async (req, res, { me, params }) => {
  const m = memberById(params.id);
  if (!m) return fail(res, 404, '회원을 찾을 수 없습니다.');
  const view = viewFor(me);
  send(res, 200, { member: { ...publicMember(m, view), name: nameFor(m, me), strategy: m.strategy }, skills: skillsView(m.id, view).map(({ name, category, mastery }) => ({ name, category, mastery })) });
});
