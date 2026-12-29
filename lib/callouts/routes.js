// 콜아웃 API: 도전장 보내기·취소, 상대 수락/거절(수락하면 바로 경기)
require('./migrate');
const { route } = require('../core/router');
const { db, save } = require('../core/db');
const { send, fail } = require('../core/http');
const { uid, now, today } = require('../core/util');
const { memberById } = require('../members/model');
const { skillsOf } = require('../skills/model');
const { runFight, seenBy } = require('../fights/model');
const { finisherError } = require('../fighter/model');
const { nickOf } = require('../nickname/model');

// live: 경기는 치러졌지만 보는 사람이 아직 중계를 안 봄 → '경기 중'으로 표시
// 도전자의 필살기(finisher)는 내용을 빼고 준비했는지(ready)만 — 상대가 미리 볼 수 없게
function calloutView({ finisher, ...c }, me) {
  const f = c.fightId && db.fights.find((x) => x.id === c.fightId);
  return { ...c, ready: !!finisher?.length, challenger: nickOf(memberById(c.challengerId)), opponent: nickOf(memberById(c.opponentId)), live: !!f && !seenBy(f, me) };
}

// 이번 경기에 쓸 필살기 { finisher?: 기술 id 목록 | null, saveFinisher? } (안 보내면 저장된 필살기) → { error } 또는 { fin }
function pickFinisher(me, body) {
  const fin = body.finisher === undefined ? me.finisher || null : body.finisher, error = finisherError(me, fin);
  if (error) return { error };
  if (body.saveFinisher && fin) me.finisher = fin; // '내 필살기로도 저장'
  return { fin };
}

route('GET', '/api/callouts', 'member', async (req, res, { me }) => {
  const list = db.callouts.filter((c) => c.challengerId === me.id || c.opponentId === me.id);
  send(res, 200, list.sort((a, b) => b.createdAt - a.createdAt).slice(0, 50).map((c) => calloutView(c, me)));
});

route('POST', '/api/callouts', 'member', async (req, res, { me, body }) => {
  const opp = memberById(body.opponentId);
  if (!opp || opp.id === me.id) return fail(res, 400, '상대를 선택해주세요.');
  if (!opp.nickname) return fail(res, 400, '아직 닉네임을 정하지 않은 회원이에요.');
  if (!skillsOf(me.id).length) return fail(res, 400, '배운 기술이 없습니다. 코치에게 기술 등록을 받으세요.');
  if (!skillsOf(opp.id).length) return fail(res, 400, '상대에게 등록된 기술이 없습니다.');
  const between = db.callouts.filter((c) => (c.challengerId === me.id && c.opponentId === opp.id) || (c.challengerId === opp.id && c.opponentId === me.id));
  if (between.some((c) => c.status === 'pending_opponent')) return fail(res, 409, '이미 대기 중인 콜아웃이 있습니다.');
  // 같은 두 사람은 하루 한 번 (취소는 안 셈): 져도 코인 · 숙련도가 오르므로 둘이 반복해 쌓지 못하게
  if (between.some((c) => c.status !== 'cancelled' && today(c.createdAt) === today())) return fail(res, 409, '같은 상대와는 하루에 한 번만 도전할 수 있어요.');
  const { error, fin } = pickFinisher(me, body);
  if (error) return fail(res, 400, error);
  const c = {
    id: uid(), challengerId: me.id, opponentId: opp.id,
    message: String(body.message || '').trim().slice(0, 80),
    status: 'pending_opponent', createdAt: now(), fightId: null, finisher: fin,
  };
  db.callouts.push(c); save();
  send(res, 201, calloutView(c));
});

route('POST', '/api/callouts/:id/cancel', 'member', async (req, res, { me, params }) => {
  const c = db.callouts.find((x) => x.id === params.id);
  if (!c || c.challengerId !== me.id) return fail(res, 404, '콜아웃을 찾을 수 없습니다.');
  if (c.status !== 'pending_opponent') return fail(res, 409, '취소할 수 없는 상태입니다.');
  c.status = 'cancelled'; save(); send(res, 200, calloutView(c));
});

// 도전받은 회원의 답: { accept, finisher?, saveFinisher? } — 수락하면 바로 경기
route('POST', '/api/callouts/:id/respond', 'member', async (req, res, { me, params, body }) => {
  const c = db.callouts.find((x) => x.id === params.id);
  if (!c || c.opponentId !== me.id) return fail(res, 404, '콜아웃을 찾을 수 없습니다.');
  if (c.status !== 'pending_opponent') return fail(res, 409, '이미 처리된 콜아웃입니다.');
  if (!body.accept) { c.status = 'declined'; save(); return send(res, 200, calloutView(c, me)); }
  const challenger = memberById(c.challengerId);
  if (!challenger) return fail(res, 404, '선수 정보가 없습니다.');
  const { error, fin } = pickFinisher(me, body);
  if (error) return fail(res, 400, error);
  const fight = runFight(challenger, me, { [challenger.id]: c.finisher, [me.id]: fin }); // 예전 도전장은 finisher 가 없어 저장된 필살기
  c.status = 'done'; c.fightId = fight.id;
  save(); send(res, 200, calloutView(c, me));
});
