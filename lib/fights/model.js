// 경기: 치르기 · 전적 반영 · 관전 여부 (다른 기능에서도 가져다 쓰는 함수)
const { db } = require('../core/db');
const { uid, now } = require('../core/util');
const { simulateFight, combatPower, josa } = require('./engine');
const { playBout } = require('./bout');
const { skillsOf } = require('../skills/model');
const { refresh } = require('../attendance/model');
const { memberById } = require('../members/model');
const { nameFor } = require('../nickname/model');

const FINISH_TITLE_AT = 5; // 같은 기술로 5번 피니시 → 칭호

// 회원이 아직 중계를 안 본 경기 = 그 회원에게는 결과를 숨길 경기
const unseenOf = (me) => db.fights.filter((f) => (f.a === me.id && !f.seenA) || (f.b === me.id && !f.seenB));
// 보는 사람이 그 경기 중계를 봤는지 (me 없음 = 코치)
const seenBy = (f, me) => (me ? (f.a === me.id ? f.seenA : f.b === me.id ? f.seenB : true) : f.seenCoach);

// 경기가 끝난 뒤 다른 기능이 할 일을 등록하는 연결 지점 (예: shop → 코인 지급). fn(f, A, B)
// 경기 결과에 따라 주는 것은 f 에 기록해 두고 중계 보기 전엔 숨긴다 (fighter/model.js viewFor 참고)
const fightHooks = [];
const onFightResult = (fn) => { fightHooks.push(fn); };

// fin: 이번 경기에 쓸 필살기 { 회원 id: 기술 id 목록 | null(없이) }. 없으면 저장된 필살기 (callouts 가 도전 · 수락 때 고른 것을 넘긴다)
function runFight(A, B, fin = {}) {
  const finOf = (m) => (fin[m.id] === undefined ? m.finisher : fin[m.id]);
  refresh(A); refresh(B);
  const sa = skillsOf(A.id), sb = skillsOf(B.id);
  const pa = combatPower(A, sa), pb = combatPower(B, sb);
  const sim = simulateFight( // 자동 경기. 이름은 자리만 잡아 저장하고 볼 때 채운다 (eventsFor)
    { id: A.id, name: '{A}', stats: A.stats, strategy: A.strategy, skills: sa, finisher: finOf(A) },
    { id: B.id, name: '{B}', stats: B.stats, strategy: B.strategy, skills: sb, finisher: finOf(B) },
  );
  return settleFight(A, B, sim, pa, pb);
}

// 직접 조작한 경기: 도전받은 B 가 버튼을 누른 기록으로 서버가 다시 돌려 결과를 정한다 (bout.js). setup = 시작할 때 고정해 둔 두 선수
async function runBout(A, B, setup, inputs, leftAt) {
  const sim = await playBout(setup, inputs, leftAt);
  refresh(A); refresh(B);
  return settleFight(A, B, sim, setup.powerA, setup.powerB, { played: B.id, punches: sim.punches, seenB: true }); // 직접 싸운 쪽은 이미 본 경기
}

function settleFight(A, B, sim, pa, pb, more = {}) {
  const f = {
    id: uid(), a: A.id, b: B.id, powerA: pa, powerB: pb,
    createdAt: now(), events: sim.events, result: sim.result, maxHp: sim.maxHp, roundSec: sim.roundSec, seenA: false, seenB: false, seenCoach: false, ...more,
  };

  // 결과 반영
  const { winnerId, method, skill } = sim.result;
  const exp = 1 / (1 + Math.pow(10, ((B.points - A.points) / 400))); // Elo 기대 승률
  const K = 40;
  const scoreA = winnerId === A.id ? 1 : winnerId === B.id ? 0 : 0.5;
  const dA = Math.round(K * (scoreA - exp) + (winnerId === A.id && method !== '판정' ? 8 : 0));
  const dB = Math.round(K * ((1 - scoreA) - (1 - exp)) + (winnerId === B.id && method !== '판정' ? 8 : 0));
  f.delta = { [A.id]: dA, [B.id]: dB };
  applyRecord(A, f); applyRecord(B, f);
  // 경기에서 성공한 기술은 숙련 +1 (최대 3개). 오른 기술은 경기에 기록해 두고, 중계 보기 전엔 숨긴다
  f.gains = {};
  for (const [mid, list] of Object.entries(sim.landed)) {
    for (const sid of list.slice(0, 3)) {
      const s = db.skills.find((x) => x.id === sid);
      if (s && s.memberId === mid && s.mastery < 100) { s.mastery++; f.gains[sid] = (f.gains[sid] || 0) + 1; }
    }
  }
  for (const fn of fightHooks) fn(f, A, B);
  db.fights.push(f);
  return f;
}

// 경기 결과를 선수 전적에 반영 (승패·KO·포인트·팬·연승·피니시 칭호)
function applyRecord(m, f) {
  const { winnerId, method, skill } = f.result || {};
  m.points = Math.max(0, m.points + (f.delta?.[m.id] || 0));
  if (!winnerId) { m.draws++; m.streak = 0; m.fans += 5; }
  else if (winnerId === m.id) {
    m.wins++; m.streak = Math.max(1, m.streak + 1);
    m.fans += method === '판정' ? 10 : 25;
    if (method === 'KO' || method === 'TKO') m.kos++;
    if (method === '서브미션') m.subs++;
    if (skill && method !== '판정') { m.finishes = m.finishes || {}; m.finishes[skill] = (m.finishes[skill] || 0) + 1; }
  } else { m.losses++; m.streak = Math.min(-1, m.streak - 1); m.fans += 3; }
}

// 남아 있는 경기 기록으로 전적을 처음부터 다시 계산 (경기가 지워졌을 때)
// data: { members, fights } — 이번 요청의 db 또는 계산용 복사본
function rebuildRecords(data) {
  const byId = new Map(data.members.map((m) => [m.id, m]));
  for (const m of data.members) Object.assign(m, { wins: 0, losses: 0, draws: 0, kos: 0, subs: 0, points: 1000, fans: 0, finishes: {}, streak: 0 });
  for (const f of data.fights.slice().sort((a, b) => a.createdAt - b.createdAt)) {
    for (const id of [f.a, f.b]) if (byId.has(id)) applyRecord(byId.get(id), f);
  }
}

// me = 보는 회원 (없으면 코치 → 실명도 함께)
function fightSummary(f, me) {
  return {
    id: f.id, a: f.a, b: f.b, aName: nameFor(memberById(f.a), me), bName: nameFor(memberById(f.b), me), powerA: f.powerA, powerB: f.powerB,
    result: f.result, createdAt: f.createdAt, delta: f.delta, ...(f.played ? { played: f.played, punches: f.punches } : {}),
  };
}

// 중계 문장의 이름을 지금 이름으로 (받침에 맞게 조사도). 예전 경기(f.aName 있음)는 실명이 문장에 그대로 저장돼 있다
function eventsFor(f, events, me) {
  const { aName, bName } = fightSummary(f, me);
  const to = f.aName ? [[f.aName, aName], [f.bName, bName]] : [['{A}', aName], ['{B}', bName]];
  const names = to.map(([n]) => n).sort((x, y) => y.length - x.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${names.join('|')})(?:([이가을를은는])(?=[\\s,.!?…]|$))?`, 'g');
  const PAIR = { 이: '이가', 가: '이가', 을: '을를', 를: '을를', 은: '은는', 는: '은는' };
  const swap = (_, n, j) => { const name = to.find(([x]) => x === n)[1]; return j ? josa(name, PAIR[j]) : name; };
  return events.map((e) => ({ ...e, text: e.text.replace(re, swap) }));
}

module.exports = { eventsFor, FINISH_TITLE_AT, unseenOf, seenBy, onFightResult, runFight, runBout, applyRecord, rebuildRecords, fightSummary };
