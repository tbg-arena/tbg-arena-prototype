// 복싱 라운드: 출석한 날 회원이 직접 적은 운동별 라운드 수 → 능력치 (체력운동은 conditioning/)
// 기록 = m.train[날짜] = { rounds: { bag: 3, ... }, delta: { 능력치: 실제 오른 양 } }
//   코치가 확인하기 전에는 delta 가 비어 있다 (routes.js applyDay 가 반영)
//   delta 를 남겨 두므로 고쳐 저장하면 앞 몫을 빼고 다시 계산한다. rounds 없이 kinds 만 있는 것은 예전 '오늘 한 운동' 기록
const { today } = require('../core/util');
const { addStats, subStats } = require('../lessons/model');

// 1라운드를 어느 능력치에 나누는지 (비율 합계 1)
const TRAININGS = [
  ['bag', '샌드백', { power: 1 }],
  ['mitt', '미트', { speed: 1 }],
  ['shadow', '섀도복싱', { speed: 0.5, iq: 0.5 }],
  ['spar', '스파링', { iq: 0.5, chin: 0.5 }],
  ['rope', '줄넘기', { stamina: 0.5, speed: 0.5 }],
].map(([id, label, stats]) => ({ id, label, stats }));
// 속도 기준: 한 운동만 몰아서 해도 운동한 날 약 65일에 50, 약 212일에 99
const CAP_ROUNDS = 12;                  // 능력치에 반영되는 하루 라운드 (넘으면 비율대로 줄임)
const DAY_CAP = 2;                      // 복싱으로 하루에 오르는 합계 상한
const ROUND_GAIN = DAY_CAP / CAP_ROUNDS;
const STAT_DAY_CAP = 1;                 // 능력치 하나가 하루에 오르는 상한 (복싱 + 컨디셔닝)
const MAX_ROUNDS = 20;  // 운동 하나에 적을 수 있는 라운드

// 능력치가 높을수록 덜 오르는 비율 (0 → 1배, 99 → 약 0.17배)
const damp = (stat) => Math.max(0, 1 - stat / 119);

const cleanRounds = (rounds) => Object.fromEntries(TRAININGS
  .map(({ id }) => [id, Math.min(MAX_ROUNDS, Math.floor(Number(rounds?.[id])) || 0)]).filter(([, n]) => n > 0));

// 그날 라운드를 능력치에 반영 (다시 부르면 앞 기록을 되돌리고 새로 적용). 능력치가 높을수록 덜 오른다
function train(m, rounds, day = today()) {
  subStats(m, m.train?.[day]?.delta);
  const picked = cleanRounds(rounds), gain = {};
  const total = Object.values(picked).reduce((a, b) => a + b, 0);
  const each = total ? Math.min(ROUND_GAIN, DAY_CAP / total) : 0;
  for (const t of TRAININGS) for (const [k, r] of Object.entries(t.stats)) {
    if (picked[t.id]) gain[k] = (gain[k] || 0) + picked[t.id] * each * r;
  }
  for (const k in gain) gain[k] = Math.min(STAT_DAY_CAP, gain[k]) * damp(m.stats[k]);
  const rec = { rounds: picked, delta: addStats(m, gain) };
  m.train = { ...(m.train || {}), [day]: rec };
  return rec;
}

module.exports = { TRAININGS, CAP_ROUNDS, MAX_ROUNDS, STAT_DAY_CAP, damp, cleanRounds, train };
