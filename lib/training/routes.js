// 오늘 운동 API: 회원이 복싱 라운드 + 컨디셔닝을 직접 적기 (오늘 출석한 사람만 · 당일만) · 코치 피드백(확인 · 한마디 · 수정)
// 하루 기록 = m.train[날짜].rounds + db.conditioning 의 그날 줄. 코치가 본 날은 m.feedback[날짜] = { text, at, seen? }
// 능력치는 코치가 확인할 때 오른다 (확인 뒤 회원은 더 못 고침)
const { route } = require('../core/router');
const { addMeta } = require('../core/meta');
const { db, save } = require('../core/db');
const { send, fail } = require('../core/http');
const { uid, now, today } = require('../core/util');
const { addPrivateFields } = require('../fighter/model');
const { memberById } = require('../members/model');
const { coachName } = require('../nickname/model');
const { readItems } = require('../conditioning/model');
const { clearDay, syncDay } = require('../conditioning/growth');
const { TRAININGS, CAP_ROUNDS, MAX_ROUNDS, cleanRounds, train } = require('./model');

addMeta({ trainings: TRAININGS, trainRule: { capRounds: CAP_ROUNDS, maxRounds: MAX_ROUNDS } });

const roundsOf = (m, day) => m.train?.[day]?.rounds || {};
const linesOf = (m, day) => db.conditioning.filter((c) => c.memberId === m.id && c.day === day).sort((a, b) => a.at - b.at);
const itemView = ({ exercise, kg, amount, unit, sets }) => ({ exercise, kg, amount, unit, sets });

// 그날 기록을 통째로 바꾼다 (능력치는 아직 안 오름, 이미 반영된 날이면 그 몫을 뺌) → 입력이 잘못됐으면 이유, 됐으면 null
function saveDay(m, day, body) {
  const r = readItems(body.items);
  if (r.error) return r.error;
  clearDay(m, day);
  train(m, {}, day).rounds = cleanRounds(body.rounds);
  const at = now();
  db.conditioning = db.conditioning.filter((c) => c.memberId !== m.id || c.day !== day)
    .concat(r.items.map((it, i) => ({ id: uid(), memberId: m.id, day, ...it, at: at + i, self: true })));
  return null;
}
// 코치가 확인한 날의 운동을 능력치에 반영. 복싱을 먼저 (컨디셔닝이 하루 상한의 남은 몫을 쓴다)
function applyDay(m, day) {
  clearDay(m, day);
  train(m, roundsOf(m, day), day);
  syncDay(m, day);
}
const gainOf = (m, day) => [m.train?.[day]?.delta, m.cond?.[day]?.delta];

addPrivateFields((m) => {
  const day = today(), items = linesOf(m, day).length, rounds = roundsOf(m, day);
  const news = Object.entries(m.feedback || {}).filter(([, f]) => !f.seen).sort();
  const gain = {};
  for (const [d] of news) for (const part of gainOf(m, d)) for (const [k, v] of Object.entries(part || {})) gain[k] = (gain[k] || 0) + v;
  for (const k in gain) gain[k] = Math.round(gain[k] * 10) / 10;
  return {
    workout: items || Object.keys(rounds).length ? { rounds, items } : null, // 오늘 적은 운동
    workoutDone: !!m.feedback?.[day],                                       // 코치가 봤으면 못 고침
    // 아직 안 읽은 코치 확인: 가장 최근 날 · 한마디 (없으면 '') + 안 읽은 확인으로 오른 능력치 합
    feedback: news.length ? { day: news.at(-1)[0], text: news.at(-1)[1].text, gain } : null,
  };
});

route('GET', '/api/me/workout', 'member', async (req, res, { me }) => {
  const day = today();
  const last = db.conditioning.filter((c) => c.memberId === me.id && c.day < day).map((c) => c.day).sort().at(-1);
  send(res, 200, {
    attended: !!me.attended, done: !!me.feedback?.[day], rounds: roundsOf(me, day), items: linesOf(me, day).map(itemView),
    last: last ? { day: last, items: linesOf(me, last).map(itemView) } : null,
  });
});

// { rounds: { bag: 3 }, items: [{ exercise, kg?, amount?, unit, sets }] }
route('POST', '/api/me/workout', 'member', async (req, res, { me, body }) => {
  if (!me.attended) return fail(res, 409, '오늘 출석한 뒤에 기록할 수 있어요.');
  if (me.feedback?.[today()]) return fail(res, 409, '코치가 확인한 기록이에요. 바꾸려면 코치에게 말해 주세요.');
  const error = saveDay(me, today(), body);
  if (error) return fail(res, 400, error);
  save(); send(res, 200, { ok: true });
});

route('POST', '/api/me/feedback/seen', 'member', async (req, res, { me }) => {
  for (const f of Object.values(me.feedback || {})) f.seen = true;
  save(); send(res, 200, { ok: true });
});

// ── 코치
// 회원이 적은 하루 기록이 있는 날인지 (예전에 코치가 넣은 컨디셔닝만 있는 날은 제외)
const canReview = (m, day) => !!m && (Object.keys(roundsOf(m, day)).length > 0 || linesOf(m, day).some((c) => c.self) || !!m.feedback?.[day]);

// 아직 안 본 기록 (며칠이 밀려도 모두) + 오늘 본 기록
route('GET', '/api/coach/feedback', 'coach', async (req, res) => {
  const list = [];
  const selfDays = new Map(); // 회원 → 컨디셔닝을 적은 날들
  for (const c of db.conditioning) if (c.self) selfDays.set(c.memberId, (selfDays.get(c.memberId) || new Set()).add(c.day));
  for (const m of db.members) for (const day of new Set([...Object.keys(m.train || {}), ...(selfDays.get(m.id) || [])])) {
    const f = m.feedback?.[day];
    if ((f && today(f.at) !== today()) || !canReview(m, day)) continue;
    list.push({ memberId: m.id, name: coachName(m), day, rounds: roundsOf(m, day), items: linesOf(m, day).map(itemView), feedback: f ? { text: f.text } : null });
  }
  send(res, 200, list.sort((a, b) => !!a.feedback - !!b.feedback || b.day.localeCompare(a.day)));
});

// { items: [{ memberId, day, text? }] } → 확인(능력치 반영) + 한마디 (이미 본 날은 text 를 보냈을 때만 고침)
route('POST', '/api/coach/feedback', 'coach', async (req, res, { body }) => {
  let done = 0;
  for (const it of Array.isArray(body.items) ? body.items.slice(0, 1000) : []) {
    const m = memberById(it?.memberId), day = String(it?.day);
    if (!canReview(m, day) || (m.feedback?.[day] && it.text === undefined)) continue;
    if (!m.feedback?.[day]) applyDay(m, day);
    m.feedback = { ...(m.feedback || {}), [day]: { text: String(it.text ?? '').trim().slice(0, 100), at: now() } };
    done++;
  }
  if (done) save();
  send(res, 200, { done });
});

// { day, rounds, items } → 틀린 기록 고치기 (고치면 확인한 것으로)
route('PUT', '/api/coach/members/:id/workout', 'coach', async (req, res, { params, body }) => {
  const m = memberById(params.id), day = String(body.day);
  if (!canReview(m, day)) return fail(res, 404, '운동 기록을 찾을 수 없습니다.');
  const error = saveDay(m, day, body);
  if (error) return fail(res, 400, error);
  applyDay(m, day);
  m.feedback = { ...(m.feedback || {}), [day]: { text: '', ...m.feedback?.[day], at: now() } };
  save(); send(res, 200, { ok: true });
});
