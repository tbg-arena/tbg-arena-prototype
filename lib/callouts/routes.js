// 콜아웃 API: 도전장 보내기·취소, 상대 수락/거절, 직접 조작 경기
//   수락하면 status 'playing' — 도전받은 회원이 직접 조작하고, 도전한 회원은 엔진이 실력대로 대신 싸운다
//   화면은 버튼을 누른 기록만 보내고 결과는 서버가 다시 돌려서 정한다 (fights/bout.js)
require('./migrate');
const crypto = require('node:crypto');
const { route } = require('../core/router');
const { db, save } = require('../core/db');
const { send, fail } = require('../core/http');
const { uid, now, today } = require('../core/util');
const { memberById } = require('../members/model');
const { skillsOf } = require('../skills/model');
const { runFight, runBout, seenBy } = require('../fights/model');
const { setupOf, validInputs } = require('../fights/bout');
const { finisherError } = require('../fighter/model');
const { nickOf } = require('../nickname/model');

// live: 경기는 치러졌지만 보는 사람이 아직 중계를 안 봄 → '경기 중'으로 표시
// 도전자의 필살기(finisher)는 내용을 빼고 준비했는지(ready)만 — 상대가 미리 볼 수 없게
function calloutView({ finisher, bout, opponentFinisher, ...c }, me) {
  const f = c.fightId && db.fights.find((x) => x.id === c.fightId);
  return { ...c, ready: !!finisher?.length, challenger: nickOf(memberById(c.challengerId)), opponent: nickOf(memberById(c.opponentId)), live: !!f && !seenBy(f, me) };
}

// 수락만 하고 끝내지 않은 경기: 15분이 지나면 자동 경기로 치른다 (상대가 끝없이 기다리지 않게). 바뀐 게 있으면 true
const PLAY_LIMIT = 15 * 60e3;
function autoFight(c) {
  const [A, B] = [memberById(c.challengerId), memberById(c.opponentId)];
  if (!A || !B) { c.status = 'cancelled'; return; }
  c.fightId = runFight(A, B, { [A.id]: c.finisher, [B.id]: c.opponentFinisher }).id;
  c.status = 'done'; delete c.bout;
}
const settleLate = () => { const late = db.callouts.filter((c) => c.status === 'playing' && now() - c.acceptedAt > PLAY_LIMIT); late.forEach(autoFight); return late.length > 0; };

// 이번 경기에 쓸 필살기 { finisher?: 기술 id 목록 | null, saveFinisher? } (안 보내면 저장된 필살기) → { error } 또는 { fin }
function pickFinisher(me, body) {
  const fin = body.finisher === undefined ? me.finisher || null : body.finisher, error = finisherError(me, fin);
  if (error) return { error };
  if (body.saveFinisher && fin) me.finisher = fin; // '내 필살기로도 저장'
  return { fin };
}

route('GET', '/api/callouts', 'member', async (req, res, { me }) => {
  if (settleLate()) save();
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
  if (between.some((c) => ['pending_opponent', 'playing'].includes(c.status))) return fail(res, 409, '이미 대기 중인 콜아웃이 있습니다.');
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

// 도전받은 회원의 답: { accept, finisher?, saveFinisher? } — 수락하면 직접 싸울 준비 (status 'playing')
route('POST', '/api/callouts/:id/respond', 'member', async (req, res, { me, params, body }) => {
  const c = db.callouts.find((x) => x.id === params.id);
  if (!c || c.opponentId !== me.id) return fail(res, 404, '콜아웃을 찾을 수 없습니다.');
  if (c.status !== 'pending_opponent') return fail(res, 409, '이미 처리된 콜아웃입니다.');
  if (!body.accept) { c.status = 'declined'; save(); return send(res, 200, calloutView(c, me)); }
  const challenger = memberById(c.challengerId);
  if (!challenger) return fail(res, 404, '선수 정보가 없습니다.');
  const { error, fin } = pickFinisher(me, body);
  if (error) return fail(res, 400, error);
  Object.assign(c, { status: 'playing', acceptedAt: now(), opponentFinisher: fin });
  save(); send(res, 200, calloutView(c, me));
});

// ── 직접 조작 경기 (도전받은 회원만)
const mineToPlay = (me, id) => db.callouts.find((x) => x.id === id && x.opponentId === me.id && x.status === 'playing');
// 시작: 두 선수의 지금 실력과 씨앗값을 고정해서 준다. 한 번만 — 다시 시작해서 이길 때까지 해 보지 못하게
route('POST', '/api/callouts/:id/bout/start', 'member', async (req, res, { me, params }) => {
  const c = mineToPlay(me, params.id);
  if (!c) return fail(res, 404, '진행 중인 경기가 없어요.');
  const challenger = memberById(c.challengerId);
  if (!challenger) return fail(res, 404, '선수 정보가 없습니다.');
  if (c.bout) { autoFight(c); save(); return send(res, 200, { done: true, fightId: c.fightId }); } // 시작한 뒤 기록 없이 사라졌던 경기
  const fin = { [challenger.id]: c.finisher === undefined ? challenger.finisher : c.finisher, [me.id]: c.opponentFinisher }; // 예전 도전장은 finisher 가 없어 저장된 필살기
  c.bout = setupOf(challenger, me, skillsOf(challenger.id), skillsOf(me.id), fin, crypto.randomInt(2 ** 31));
  save(); send(res, 200, { setup: c.bout });
});
// 끝: { inputs: [[박자, 버튼들], …], leftAt?: 화면을 떠난 박자 (그 뒤는 엔진이 이어서 싸움) }
route('POST', '/api/callouts/:id/bout', 'member', async (req, res, { me, params, body }) => {
  const c = mineToPlay(me, params.id);
  if (!c?.bout) return fail(res, 404, '진행 중인 경기가 없어요.');
  const leftAt = body.leftAt ?? null;
  if (!validInputs(body.inputs) || (leftAt !== null && !(Number.isInteger(leftAt) && leftAt >= 0))) return fail(res, 400, '경기 기록이 올바르지 않아요.');
  const setup = c.bout, fight = await runBout(memberById(c.challengerId), me, setup, body.inputs, leftAt);
  c.status = 'done'; c.fightId = fight.id; delete c.bout;
  save(); send(res, 200, { fightId: fight.id, result: fight.result, delta: fight.delta[me.id], coins: fight.coins?.[me.id] || 0, punches: fight.punches });
});
