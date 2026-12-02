// 컨디셔닝 → 능력치: 코치가 넣은 체력운동이 게임 능력치를 올린다 (예전 '오늘 한 운동' 버튼을 대신함)
// 그날 기록이 바뀔 때마다(넣기 · 지우기) 그날 몫을 되돌리고 그날 기록 전체로 다시 계산 → m.cond[날짜] = { delta }
// 그래서 지우면 정확히 그만큼 내려가고, 같은 날 두 번 넣어도 하루 상한을 넘지 않는다
const { db } = require('../core/db');
const { addStats, subStats } = require('../lessons/model');

const PER_ITEM = 0.5; // 종목 하나 = 능력치 합계 +0.5
const DAY_CAP = 2;    // 하루 운동으로 오르는 합계 상한 (주차 하나 ≈ +2 와 비슷하게)

// 종목 이름 → 성격 (위에서부터 먼저 맞는 것: '플랭크 잭'은 코어 = 맷집)
// 자유 입력 이름도 같은 낱말로 잡힌다. 안 잡히면 체력
const KEYWORDS = [
  ['chin', ['싯업', '크런치', '플랭크', '트위스트', '할로우', '코어', '복근']],
  ['speed', ['버피', '점프', '점핑', '스프린트', '잭', '클라이머', '줄넘기', '셔틀']],
  ['power', ['데드리프트', '쓰러스트', '프레스', '풀업', '딥스', '팔굽혀', '푸시업', '스네치', '스윙']],
];
const kindOf = (name) => KEYWORDS.find(([, words]) => words.some((w) => name.includes(w)))?.[0] || null;

// 종목 하나가 어느 능력치를 올리는지: { 능력치: 비율 } (비율 합계 1)
// e = { exercise, kg, amount, unit('rep'|'sec'|'m'|'kcal'), sets }
//   시간 · 거리 · 칼로리 = 유산소 → 체력 / 무게를 들면 파워 (+ 종목 성격 반반) / 맨몸 = 종목 성격 + 체력 반반
function statsOf(e) {
  if (e.unit !== 'rep') return { stamina: 1 };
  const kind = kindOf(e.exercise);
  if (e.kg) return kind && kind !== 'power' ? { power: 0.5, [kind]: 0.5 } : { power: 1 };
  return kind ? { [kind]: 0.5, stamina: 0.5 } : { stamina: 1 };
}

// 그날 기록들 → 오를 양 (하루 상한에 맞춰 비율대로 줄임)
function dayDelta(entries) {
  const d = {};
  for (const e of entries) for (const [k, r] of Object.entries(statsOf(e))) d[k] = (d[k] || 0) + r * PER_ITEM;
  const total = Object.values(d).reduce((a, b) => a + b, 0);
  if (total > DAY_CAP) for (const k in d) d[k] *= DAY_CAP / total;
  return d;
}

// 회원 m 의 그날(day) 운동 몫을 다시 맞춘다
function syncDay(m, day) {
  subStats(m, m.cond?.[day]?.delta);
  const delta = addStats(m, dayDelta(db.conditioning.filter((c) => c.memberId === m.id && c.day === day)));
  m.cond = { ...(m.cond || {}) };
  if (Object.keys(delta).length) m.cond[day] = { delta }; else delete m.cond[day];
}

module.exports = { syncDay, dayDelta, statsOf };
