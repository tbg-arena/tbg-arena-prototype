// 인증 API: 회원 로그인(전화번호) · 코치 로그인(PIN) · 로그아웃
const { route } = require('../core/router');
const { db, save } = require('../core/db');
const { send, fail } = require('../core/http');
const { uid, now, digits } = require('../core/util');
const { signupByPhone } = require('../signups/model');
const { canEnter, CLOSED } = require('./allow');

const COACH_PIN = process.env.COACH_PIN || '1234';

route('POST', '/api/login', null, async (req, res, { body }) => {
  const phone = digits(body.phone);
  if (phone.length < 10) return fail(res, 400, '전화번호를 정확히 입력해주세요.');
  const m = db.members.find((x) => x.phone === phone);
  if (!canEnter(m)) return fail(res, 403, CLOSED); // 모르는 번호 · 승인 대기도 가입 화면으로 안 넘어감
  // code 를 보고 화면이 가입 신청 · 승인 대기 화면으로 넘어간다 (auth/login.js)
  if (!m && signupByPhone(phone)) return send(res, 403, { error: '코치 승인 대기 중입니다.', code: 'PENDING' });
  if (!m) return send(res, 404, { error: '등록되지 않은 번호입니다.', code: 'NO_MEMBER' });
  const token = uid() + uid();
  db.sessions[token] = { role: 'member', memberId: m.id, at: now() };
  save(); send(res, 200, { token, role: 'member' });
});

route('POST', '/api/coach/login', null, async (req, res, { body }) => {
  if (String(body.pin || '') !== COACH_PIN) return fail(res, 401, 'PIN이 올바르지 않습니다.');
  const token = uid() + uid();
  db.sessions[token] = { role: 'coach', at: now() };
  save(); send(res, 200, { token, role: 'coach' });
});

route('POST', '/api/logout', 'any', async (req, res, { token }) => {
  delete db.sessions[token]; save(); send(res, 200, { ok: true });
});

module.exports = { COACH_PIN };
