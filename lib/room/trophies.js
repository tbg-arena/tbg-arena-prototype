// 마이룸 진열장에 놓이는 트로피 = 실제 대회 기록만 (게임 전적 · 출석으로는 받지 않는다)
//   코치가 회원 관리에서 등록한다 (m.trophies = [{ id, name, date, division, place, at }], 등록 API 는 routes.js)
//   그림은 받침 있는 컵 — 순위가 색: 우승 금 · 준우승 은 · 3위 동 · 출전 철 (public/js/features/room/art.js renderTrophy)

// 대회 결과: 1 우승 · 2 준우승 · 3 3위 · 0 출전
const PLACE = { 1: '우승', 2: '준우승', 3: '3위', 0: '출전' };
const PLACE_TIER = { 1: 'gold', 2: 'silver', 3: 'bronze', 0: 'entry' };
const placeOf = (v) => (v !== '' && v !== null && Object.hasOwn(PLACE, v) ? Number(v) : null);

// 회원의 트로피 (최근 대회 먼저)
const trophiesOf = (m) => (m.trophies || []).slice().sort((a, b) => b.date.localeCompare(a.date)).map((t) => ({
  id: t.id, kind: 'cup', tier: PLACE_TIER[t.place], real: true,
  name: t.name, place: t.place, placeLabel: PLACE[t.place], date: t.date, division: t.division || '',
}));

module.exports = { PLACE, placeOf, trophiesOf };
