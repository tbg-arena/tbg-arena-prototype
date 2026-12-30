// 가입 신청 API: 신규 회원 신청(로그인 없이) · 코치 승인/거절 · 구글 시트로 보내기
const { route } = require('../core/router');
const { db, save } = require('../core/db');
const { send, fail } = require('../core/http');
const { uid, now, digits } = require('../core/util');
const { GENDER, newMember, validStart } = require('../members/model');
const { publicMember } = require('../fighter/model');
const { signups, signupByPhone, lookAlikes } = require('./model');
const { limited, CLOSED } = require('../auth/allow');
const { sheetOn, unsent, sendToSheet } = require('./sheet');

const MAX_WAITING = 100; // 로그인 없이 부르는 API라 장난 신청이 끝없이 쌓이지 않게

route('POST', '/api/signup', null, async (req, res, { body }) => {
  if (limited) return fail(res, 403, CLOSED);
  const name = String(body.name || '').trim();
  const phone = digits(body.phone);
  if (!/^[\p{L} ]{2,20}$/u.test(name)) return fail(res, 400, '본명을 정확히 입력해주세요.');
  if (phone.length < 10 || phone.length > 11) return fail(res, 400, '전화번호를 정확히 입력해주세요.');
  if (!validStart(body.startDate)) return fail(res, 400, '수강권 결제일을 확인해주세요. 오늘 이후 날짜는 넣을 수 없어요.');
  if (db.members.some((m) => m.phone === phone)) return fail(res, 409, '이미 등록된 전화번호입니다. 처음 화면에서 바로 입장하세요.');
  if (signupByPhone(phone)) return fail(res, 409, '이미 신청한 번호입니다. 코치 승인을 기다려주세요.');
  if (signups().length >= MAX_WAITING) return fail(res, 429, '대기 중인 신청이 너무 많아요. 코치에게 말씀해주세요.');
  signups().push({ id: uid(), name, phone, gender: GENDER(body.gender), startDate: body.startDate, createdAt: now() });
  save(); send(res, 201, { ok: true });
});

// ── 코치
// unsent: 시트에 아직 안 올라간 회원 수 (시트 설정이 없으면 0)
route('GET', '/api/coach/signups', 'coach', async (req, res) => {
  send(res, 200, {
    list: signups().map((s) => ({ ...s, same: lookAlikes(s).map((m) => ({ name: m.name, phone: m.phone })) })),
    unsent: sheetOn() ? unsent().length : 0,
  });
});

// { approve } → 승인: { member, sheet: true | false | null(시트 설정 없음) }
route('POST', '/api/coach/signups/:id', 'coach', async (req, res, { params, body }) => {
  const s = signups().find((x) => x.id === params.id);
  if (!s) return fail(res, 404, '이미 처리된 신청입니다.');
  if (body.approve && db.members.some((m) => m.phone === s.phone)) return fail(res, 409, '이미 등록된 전화번호입니다. 이 신청은 거절해주세요.');
  db.signups = signups().filter((x) => x !== s);
  save();
  if (!body.approve) return send(res, 200, { ok: true });
  const m = newMember(s);
  db.members.push(m);
  const sheet = sheetOn() ? await sendToSheet([m]) : null;
  send(res, 200, { member: publicMember(m), sheet });
});

// 시트에 없는 회원 모두 보내기 (전송 실패 재시도 · 기존 회원 옮기기)
route('POST', '/api/coach/sheet', 'coach', async (req, res) => {
  if (!sheetOn()) return fail(res, 400, '구글 시트가 연결되지 않았어요.');
  const list = unsent();
  if (list.length && !await sendToSheet(list)) return fail(res, 502, '구글 시트로 보내지 못했어요. 잠시 후 다시 눌러주세요.');
  send(res, 200, { sent: list.length });
});
