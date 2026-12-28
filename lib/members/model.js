// 회원: 찾기·새로 만들기 (다른 기능에서도 가져다 쓰는 함수)
const { db } = require('../core/db');
const { uid, now, clamp, today } = require('../core/util');

const BASE_STATS = { power: 0, speed: 0, stamina: 0, iq: 0, chin: 0 }; // 새 회원 시작 능력치: 출석·수업으로 0부터 쌓음

const GENDER = (g) => (g === 'F' ? 'F' : 'M');
const memberById = (id) => db.members.find((m) => m.id === id);
const genderOf = (id) => memberById(id)?.gender || 'M';

// 복싱 시작일(수강권 결제일): 실제로 있는 날짜이고 오늘까지만
const validStart = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today() && new Date(`${d}T00:00:00Z`).toJSON()?.slice(0, 10) === d;

function newMember({ name, phone, gender, startDate }) {
  return {
    id: uid(), name, phone, gender: GENDER(gender), startDate, createdAt: now(),
    stats: { ...BASE_STATS },
    attendDay: null, attended: false, attendCount: 0,
    strategy: { stance: '오소독스', guard: '밸런스', style: '인파이팅', focus: ['헤드', '바디'] },
    wins: 0, losses: 0, draws: 0, kos: 0, subs: 0, points: 1000, fans: 0, finishes: {}, streak: 0,
  };
}

// 능력치 직접 정하기 (코치 조정 · 회원 첫 설정): 기존 키만, 0~100(출석 성장은 99까지). 정수가 그대로면 소수점 성장분은 유지
function setStats(m, stats) {
  for (const [k, v] of Object.entries(stats || {})) {
    const n = Math.round(Number(v));
    if (!(k in m.stats) || v === '' || v == null || !Number.isFinite(n)) continue;
    if (Math.floor(m.stats[k]) !== n) m.stats[k] = clamp(n, 0, 100);
  }
}

module.exports = { GENDER, memberById, genderOf, newMember, setStats, validStart };
