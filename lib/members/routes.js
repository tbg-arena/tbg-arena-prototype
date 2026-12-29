// 회원 관리 API (코치): 회원 목록·수정·삭제 (등록은 가입 신청 승인으로 — signups/routes.js)
require('./migrate');
const store = require('../core/store');
const { route } = require('../core/router');
const { db, save } = require('../core/db');
const { send, fail } = require('../core/http');
const { digits } = require('../core/util');
const { GENDER, memberById, setStats, validStart } = require('./model');
const { skillsOf } = require('../skills/model');
const { publicMember, privateMember } = require('../fighter/model');
const { rebuildRecords } = require('../fights/model');
const { coachName, readNick } = require('../nickname/model');

route('GET', '/api/coach/members', 'coach', async (req, res) => {
  send(res, 200, db.members.map((m) => ({ ...privateMember(m), name: coachName(m), realName: m.name, nickname: m.nickname || '', phone: m.phone, startDate: m.startDate || '', skills: skillsOf(m.id) })));
});

route('PUT', '/api/coach/members/:id', 'coach', async (req, res, { params, body }) => {
  const m = memberById(params.id);
  if (!m) return fail(res, 404, '회원을 찾을 수 없습니다.');
  if (body.startDate && !validStart(body.startDate)) return fail(res, 400, '복싱 시작일을 확인해주세요. 오늘 이후 날짜는 넣을 수 없어요.');
  if (body.nickname) { // 부적절한 닉네임을 코치가 바꿀 때 (무료)
    const { nickname, error } = readNick(body.nickname, m);
    if (error) return fail(res, 400, error);
    m.nickname = nickname;
  } else if (body.nickname === '') delete m.nickname; // 비우면 회원이 다음 접속 때 다시 정한다
  if (body.name) m.name = String(body.name).trim().slice(0, 20);
  if (body.gender) m.gender = GENDER(body.gender);
  if (body.phone) {
    const p = digits(body.phone);
    if (p.length < 10 || p.length > 11) return fail(res, 400, '전화번호를 정확히 입력해주세요.');
    if (db.members.some((x) => x.phone === p && x.id !== m.id)) return fail(res, 409, '이미 등록된 전화번호입니다.');
    m.phone = p;
  }
  if (body.startDate) m.startDate = body.startDate;
  setStats(m, body.stats);
  // 회원이 첫 로그인 때 직접 정한 능력치: 코치가 조정하거나 '확인'을 누르면 표시를 뗀다
  if (body.stats || body.statsChecked) delete m.selfStats;
  // 생체 출전 등급 (이름 옆 메달): 켜면 true, 끄면 필드를 지움. 신 등급(m.god)은 왕관이 우선이라 의미 없음
  if (typeof body.pro === 'boolean') { if (body.pro) m.pro = true; else delete m.pro; }
  save(); send(res, 200, publicMember(m));
});

route('DELETE', '/api/coach/members/:id', 'coach', async (req, res, { params }) => {
  const m = memberById(params.id);
  if (!m) return fail(res, 404, '회원을 찾을 수 없습니다.');
  db.members = db.members.filter((x) => x.id !== m.id);
  db.skills = db.skills.filter((s) => s.memberId !== m.id);
  db.lessons = db.lessons.filter((l) => l.memberId !== m.id);
  // 이 회원이 나온 경기 기록(중계 포함)과 관련 콜아웃도 함께 삭제
  const gone = db.fights.filter((f) => f.a === m.id || f.b === m.id).map((f) => f.id);
  db.fights = db.fights.filter((f) => f.a !== m.id && f.b !== m.id);
  db.callouts = db.callouts.filter((c) => c.challengerId !== m.id && c.opponentId !== m.id);
  if (gone.length) rebuildRecords(db); // 상대 선수 승패·포인트에서도 빠지도록
  await store.dropFights(gone);
  for (const [t, s] of Object.entries(db.sessions)) if (s.memberId === m.id) delete db.sessions[t];
  save(); send(res, 200, { ok: true });
});
