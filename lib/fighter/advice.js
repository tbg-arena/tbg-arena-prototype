// 지금 나에게 필요한 것 (기록 탭): 회원 기록을 보고 더 하면 좋은 것을 몇 개 골라 준다
//   출석 · 약한 능력치 · 근력(무게) · 유산소 · 안 한 복싱 라운드 · 숙련이 낮은 기술 분류 · 숙련이 낮은 기술 · 콤비네이션
// 점수가 높은 순으로 MAX_TIPS 개. '약한 능력치'와 같은 능력치를 노리는 더 구체적인 추천(근력 · 유산소 · 라운드)이 있으면 그것만 남긴다
// 능력치가 오르는 규칙은 training/model.js(라운드) · conditioning/growth.js(체력운동)와 같게 말한다
const { db } = require('../core/db');
const { today } = require('../core/util');
const { CATEGORIES } = require('../fights/engine');
const { skillsOf } = require('../skills/model');
const { combosOf } = require('../combos/model');
const { TRAININGS } = require('../training/model');

const MAX_TIPS = 3;
const RECENT = 14;          // '최근 2주'
const STAT_MAX = 99;
const LABEL = { power: '파워', speed: '스피드', stamina: '체력', iq: 'IQ', chin: '맷집' };
// 체력운동으로 오르는 것 (conditioning/growth.js statsOf · KEYWORDS 와 같게). IQ 는 체력운동으로 안 오름
const COND = { power: '무게 든 운동 · 푸시업', speed: '버피 · 점프', stamina: '유산소(시간 · 거리)', chin: '코어(플랭크 · 싯업)' };
// 기술 분류별 연습 (짧게)
const PRACTICE = {
  jab: '섀도 · 미트에서 잽 · 스트레이트',
  hook: '미트에서 훅 위주로',
  uppercut: '샌드백 붙어서 어퍼컷',
  body: '샌드백 아래쪽 바디샷',
  defense: '스파링 · 섀도에서 막고 피하기',
  step: '섀도할 때 스텝 섞기',
};
const DAY = 864e5;
const dayBefore = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') - n * DAY).toISOString().slice(0, 10);
const ga = (w) => (/[가-힣]$/.test(w) && (w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '이' : '가');
const eul = (w) => (/[가-힣]$/.test(w) && (w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '을' : '를');
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
// 그 능력치를 올리는 것: 복싱 라운드 종류 + 체력운동
const howTo = (k) => [...TRAININGS.filter((t) => t.stats[k]).map((t) => t.label), COND[k]].filter(Boolean).join(' · ');

function adviceOf(m) {
  const t = today(), from = dayBefore(t, RECENT - 1);
  const recent = (d) => d >= from && d <= t;
  const attended = (m.attendLog || []).filter(recent).length;
  const lastAttend = (m.attendLog || []).slice().sort().at(-1) || null;
  const stats = Object.fromEntries(Object.keys(LABEL).map((k) => [k, Math.floor(m.stats?.[k] || 0)]));
  const open = Object.keys(stats).filter((k) => stats[k] < STAT_MAX);
  const mean = avg(open.map((k) => stats[k]));
  const rank = open.slice().sort((a, b) => stats[a] - stats[b]); // 낮은 능력치부터
  const lowish = (k) => rank.indexOf(k) >= 0 && rank.indexOf(k) < 2; // 아래에서 두 번째까지
  const cond = db.conditioning.filter((c) => c.memberId === m.id && recent(c.day));
  const rounds = Object.entries(m.train || {}).filter(([d]) => recent(d)).map(([, r]) => r.rounds || {});
  const tips = [];
  const add = (tip) => tips.push(tip);

  // 출석: 최근 1주 안 나왔으면 가장 먼저
  const away = lastAttend ? Math.round((Date.parse(t) - Date.parse(lastAttend)) / DAY) : null;
  if (away === null) add({ key: 'attend', tag: '출석', score: 90, title: '첫 출석하기', why: '아직 출석 기록이 없어요.' });
  else if (away >= 7) add({ key: 'attend', tag: '출석', score: 90, title: '이번 주에 한 번 나오기', why: `마지막 출석이 ${away}일 전이에요.` });

  // 약한 능력치: 평균보다 확실히 낮을 때
  const low = rank[0];
  if (low && mean - stats[low] >= 3) add({ key: 'stat', stat: low, tag: '능력치', score: 50 + Math.min(20, (mean - stats[low]) * 2), title: `${LABEL[low]} 키우기`, why: `${LABEL[low]} ${stats[low]}, 가장 낮아요. ${howTo(low)}` });

  // 근력: 최근 2주 무게 든 운동이 없으면
  if (!cond.some((c) => c.kg)) add({ key: 'strength', stat: 'power', tag: '근력', score: 55 + (lowish('power') ? 15 : 0), title: '근력 운동 더 하기', why: '최근 2주 무게 든 운동이 없어요. 스쿼트 · 데드리프트 (파워)' });

  // 유산소: 최근 2주 시간 · 거리 운동도 줄넘기 라운드도 없으면
  const cardio = cond.some((c) => c.unit !== 'rep') || rounds.some((r) => r.rope); // 시간 · 거리 · 칼로리 운동 = 유산소
  if (!cardio) add({ key: 'cardio', stat: 'stamina', tag: '체력', score: 45 + (lowish('stamina') ? 15 : 0), title: '유산소 늘리기', why: '최근 2주 유산소가 없어요. 줄넘기 · 달리기 (체력)' });

  // 복싱 라운드: 나오고는 있는데 최근 2주 한 번도 안 한 종류 (가장 약한 능력치를 올리는 것 하나)
  if (attended >= 2) {
    const done = new Set(rounds.flatMap((r) => Object.keys(r).filter((id) => r[id] > 0)));
    const miss = TRAININGS.filter((tr) => !done.has(tr.id))
      .map((tr) => ({ tr, need: Math.max(...Object.keys(tr.stats).map((k) => (lowish(k) ? 2 : 0) + (mean - stats[k]) / 10)) }))
      .sort((a, b) => b.need - a.need)[0];
    if (miss) {
      const main = Object.keys(miss.tr.stats).sort((a, b) => stats[a] - stats[b])[0];
      add({ key: 'round', stat: main, tag: '복싱', score: 40 + Math.max(0, miss.need * 5), title: `${miss.tr.label} 라운드 넣기`, why: `최근 2주 ${miss.tr.label}${eul(miss.tr.label)} 안 했어요 (${Object.keys(miss.tr.stats).map((k) => LABEL[k]).join(' · ')})` });
    }
  }

  // 기술: 배운 분류 중 평균 숙련이 가장 낮은 분류 (다른 분류보다 확실히 낮을 때)
  const skills = skillsOf(m.id);
  const byCat = Object.keys(CATEGORIES).map((c) => ({ c, list: skills.filter((s) => s.category === c) })).filter((x) => x.list.length);
  if (byCat.length >= 2) {
    const scored = byCat.map((x) => ({ ...x, m: avg(x.list.map((s) => s.mastery)) })).sort((a, b) => a.m - b.m);
    const [w, rest] = [scored[0], avg(scored.slice(1).map((x) => x.m))];
    if (rest - w.m >= 5) {
      const label = CATEGORIES[w.c].label;
      add({ key: 'category', tag: label, score: 45 + Math.min(20, rest - w.m), title: `${label} 연습 더 하기`, go: '#/curriculum/skills',
        why: `${label} 숙련 평균 ${Math.round(w.m)}, 가장 낮아요 (${w.list.slice(0, 3).map((s) => s.name).join(' · ')}). ${PRACTICE[w.c]}` });
    }
  }

  // 기술 하나: 필살기에 들어가는 기술 중 숙련이 가장 낮은 것 (없으면 배운 펀치 중)
  const fin = new Set(m.finisher || []);
  const punches = skills.filter((s) => CATEGORIES[s.category]?.group === 'attack');
  const pool = punches.some((s) => fin.has(s.id)) ? punches.filter((s) => fin.has(s.id)) : punches;
  const weak = pool.slice().sort((a, b) => a.mastery - b.mastery)[0];
  if (weak && pool.length >= 2 && avg(pool.map((s) => s.mastery)) - weak.mastery >= 5) {
    add({ key: 'skill', tag: '기술', score: 42 + (fin.has(weak.id) ? 10 : 0), title: `${weak.name} 더 연습하기`, go: '#/curriculum/skills',
      why: `${fin.has(weak.id) ? '필살기 기술' : '배운 펀치'} 중 숙련이 가장 낮아요 (${weak.mastery}). ${PRACTICE[weak.category]}` });
  }

  // 콤비네이션: 열린 콤비가 있는데 필살기가 없으면
  const opened = combosOf(m.id, m.finisher).filter((c) => c.open);
  if (opened.length && !m.finisher?.length) add({ key: 'combo', tag: '콤비', score: 58, title: '콤비네이션 연습하기', go: '#/combos',
    why: `열린 콤비 ${opened.length}개, 필살기는 아직 없어요.` });

  // '약한 능력치' 추천과 같은 능력치를 노리는 더 구체적인 추천(근력 · 유산소 · 라운드)이 있으면, 그쪽을 올리고 약한 능력치 추천은 뺀다
  const statTip = tips.find((x) => x.key === 'stat');
  const same = statTip ? tips.filter((x) => x !== statTip && x.stat === statTip.stat) : [];
  if (same.length) {
    const k = statTip.stat;
    same.forEach((x) => { x.score += 10; x.why += ` · ${LABEL[k]}${ga(LABEL[k])} 가장 낮아요`; });
    tips.splice(tips.indexOf(statTip), 1);
  }
  const picked = tips.sort((a, b) => b.score - a.score).slice(0, MAX_TIPS);
  return picked.map(({ tag, title, why, go }) => ({ tag, title, why, go: go || null }));
}

module.exports = { adviceOf, MAX_TIPS };
