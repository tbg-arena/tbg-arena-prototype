// 하루 카드: 그날 체육관에서 한 것(출석 · 배운 주차 · 운동) + 그걸로 오른 능력치
//   /api/me 의 growth = 최근 7일 (회원 홈 '오늘' 띠) · GET /api/me/log = 최근 60일 (회원 '기록' 탭)
// 오른 능력치 출처 3가지 — 출석(m.attendGain) · 주차(db.lessons 의 stats) · 운동(m.cond = 컨디셔닝, m.train = 예전 '오늘 한 운동')
// 저장된 '실제 오른 양'만 더하므로, 되돌린 주차 · 지운 운동은 자동으로 빠진다
const { route } = require('../core/router');
const { db } = require('../core/db');
const { send } = require('../core/http');
const { today } = require('../core/util');
const { addPrivateFields } = require('./model');
const { lessonsOf, weeks } = require('../lessons/model');

const DAY = 864e5;
const r1 = (v) => Math.round(v * 10) / 10;
const dayBefore = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') - n * DAY).toISOString().slice(0, 10);

// m 의 [from, to] 하루 카드들 (최신순, 한 것이 있는 날만)
function dayCards(m, from, to = today()) {
  const days = {};
  const card = (day) => (days[day] ||= { day, attended: false, lesson: null, workouts: [], gain: { attend: {}, lesson: {}, workout: {} } });
  const inRange = (day) => day >= from && day <= to;
  const add = (day, src, delta) => {
    if (!delta || !inRange(day)) return;
    const g = card(day).gain[src];
    for (const [k, v] of Object.entries(delta)) g[k] = (g[k] || 0) + v;
  };
  for (const d of m.attendLog || []) if (inRange(d)) card(d).attended = true;
  for (const l of lessonsOf(m.id)) {
    if (!inRange(l.day)) continue;
    const at = weeks().findIndex((w) => w.id === l.weekId);
    const w = weeks()[at];
    card(l.day).lesson = { week: at + 1 || l.week, title: w?.title || '', skill: w?.skill?.[0] || null };
    add(l.day, 'lesson', l.stats);
  }
  for (const c of db.conditioning) {
    if (c.memberId !== m.id || !inRange(c.day)) continue;
    card(c.day).workouts.push({ exercise: c.exercise, kg: c.kg, amount: c.amount, unit: c.unit, sets: c.sets, at: c.at });
  }
  for (const [day, d] of Object.entries(m.attendGain || {})) add(day, 'attend', d);
  for (const [day, c] of Object.entries(m.cond || {})) add(day, 'workout', c.delta);
  for (const [day, c] of Object.entries(m.train || {})) add(day, 'workout', c.delta);

  const list = Object.values(days).sort((a, b) => b.day.localeCompare(a.day));
  for (const d of list) {
    d.workouts.sort((a, b) => a.at - b.at).forEach((w) => delete w.at);
    // total = 그날 능력치별 합계 (화면은 이것만 크게, 출처별은 작게)
    d.total = {};
    for (const g of Object.values(d.gain)) for (const [k, v] of Object.entries(g)) { d.total[k] = (d.total[k] || 0) + v; g[k] = r1(v); }
    for (const k in d.total) d.total[k] = r1(d.total[k]);
  }
  return list;
}

// 합계 (이번 주 · 기간 전체)
function sumOf(cards) {
  const s = {};
  for (const d of cards) for (const [k, v] of Object.entries(d.total)) s[k] = r1((s[k] || 0) + v);
  return s;
}

function growthOf(m) {
  const to = today(), from = dayBefore(to, 6);
  const days = dayCards(m, from, to);
  return { today: to, from, days, week: sumOf(days) };
}

addPrivateFields((m) => ({ growth: growthOf(m) }));

// 회원: 최근 60일 하루 카드 (기록 탭)
route('GET', '/api/me/log', 'member', async (req, res, { me }) => {
  const to = today();
  send(res, 200, { today: to, days: dayCards(me, dayBefore(to, 59), to) });
});

module.exports = { growthOf, dayCards };
