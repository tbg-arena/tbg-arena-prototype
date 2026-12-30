// 회원 '기록' 탭: 체육관에서 한 것이 쌓이는 곳 — 이번 주 훈련(출석 · 커리큘럼 · 배운 기술) · 이번 주 오른 능력치
// · 컨디셔닝 요약 · 최고 기록 · 날짜별 하루 카드(출석 · 배운 주차 · 운동 · 오른 능력치)
// 수업은 코치가, 운동(복싱 · 컨디셔닝)은 회원이 홈에서 적는다 (training/page.js). 여기선 보기만.
// 탭 id 는 예전 그대로 'conditioning' (홈 '오늘' 띠가 #/conditioning 으로 들어옴)
import { bandView, mountBand } from '../fighter/bands.js';
import { state } from '../../core/state.js';
import { esc, pixIcon } from '../../core/ui.js';
import { api } from '../../core/api.js';
import { memberTab, renderMember } from '../../core/tabs.js';
import { historyList, kgText, amountText, setText, dayLabel } from './components.js';
import { trainingCard } from '../fights/training.js';
import { roundsText } from '../training/editor.js';
import { gainChips } from '../fighter/components.js';

let filter = null; // 최고 기록 칩을 누르면 그 종목 기록만

memberTab({
  id: 'conditioning', order: 25, label: '기록', // 콜아웃(20)과 랭킹(30) 사이 = 탭 가운데
  icon: pixIcon(['............', '..########..', '......#.....', '......#.....', '...#..####..', '...#..#.....', '...#..#.....', '...#..#.....', '.##########.', '............']),
  load: async () => {
    // 커리큘럼(주차 이름)은 잘 안 바뀌어서 한 번만 받아 둔다
    const [cd, log, att, weeks] = await Promise.all([
      api('GET', '/api/conditioning'),
      api('GET', '/api/me/log'),
      api('GET', '/api/me/attendance').catch(() => ({ days: [] })),
      state.meta.weeks?.length ? state.meta.weeks : api('GET', '/api/curriculum').catch(() => []),
    ]);
    state.meta.weeks = weeks;
    return { cd, log, days: att.days || [], weeks };
  },
  view: (d) => recordView(d),
  bind: ({ me }) => {
    mountBand('record', [me.member]);
    document.querySelectorAll('[data-cdpr]').forEach((b) => (b.onclick = () => {
      filter = filter === b.dataset.cdpr ? null : b.dataset.cdpr;
      renderMember('conditioning');
    }));
  },
});

// 이번 주 유산소 합계: 2,000m · 12:30 · 40kcal (있는 것만)
const cardio = (w) => [w.meters ? amountText(w.meters, 'm') : null, w.seconds ? amountText(w.seconds, 'sec') : null, w.kcal ? amountText(w.kcal, 'kcal') : null].filter(Boolean).join(' · ');

function recordView({ me, cd, log, days, weeks }) {
  if (filter && !cd.entries.some((e) => e.exercise === filter)) filter = null;
  const w = cd.week, week = gainChips(me.member.growth?.week);
  return `
    ${bandView()}
    ${trainingCard(me, days, weeks)}
    <div class="section-title">이번 주 오른 능력치</div>
    <div class="card rec-gain">${week ? `<div class="ts-gains" style="margin:0">${week}</div>` : '<span class="muted small">수업을 듣거나 기록한 운동을 코치가 확인하면 여기 쌓여요</span>'}</div>

    <div class="section-title">컨디셔닝</div>
    <div class="card cd-sum">
      <div class="stats3">
        <div class="stat"><b>${w.days}</b><span>이번 주 운동한 날</span></div>
        <div class="stat"><b>${w.sets}</b><span>총 세트</span></div>
        <div class="stat"><b>${w.volume.toLocaleString()}</b><span>들어 올린 kg</span></div>
      </div>
      <div class="muted small cd-foot">${cardio(w) ? `유산소 ${cardio(w)} · ` : ''}지금까지 ${cd.total.days}일 · ${cd.total.count}종목</div>
    </div>
    ${cd.prs.length ? `
    <div class="cd-prs" style="margin-top:10px">${cd.prs.map((p) => `
      <button class="cd-pr ${filter === p.exercise ? 'on' : ''}" data-cdpr="${esc(p.exercise)}" aria-pressed="${filter === p.exercise}">
        <span class="small">${esc(p.exercise)}</span><b class="px">${p.by === 'kg' ? kgText(p.value) : amountText(p.value, p.by)}</b>
      </button>`).join('')}</div>` : ''}

    ${filter
      ? `<div class="section-title">${esc(filter)} 기록 <button class="link" data-cdpr="${esc(filter)}" style="padding:4px">전체 보기</button></div>
        ${historyList(cd.entries, { filter })}`
      : `<div class="section-title">날짜별 기록 <span class="muted">최근 60일</span></div>
        ${log.days.length ? log.days.map(dayCard).join('') : '<div class="card empty">아직 기록이 없어요.<br/>체육관에서 출석하고 수업을 들으면 하루씩 쌓여요.</div>'}`}`;
}

// 하루 카드: 출석 · 배운 주차 · 운동 줄 · 그날 오른 능력치
function dayCard(d) {
  const gain = gainChips(d.total);
  return `<div class="cd-day">
    <div class="cd-day-head"><b class="px">${dayLabel(d.day)}</b><span class="muted small">${d.attended ? '출석 ✓' : '출석 없음'}${d.check === 'wait' ? ' · 코치 확인 대기' : d.check === 'done' ? ' · 코치 확인 ✓' : ''}</span></div>
    ${d.lesson ? `<div class="cd-row"><div class="grow"><div class="cd-name">${d.lesson.week}주 · ${esc(d.lesson.title)}</div>${d.lesson.skill ? `<div class="muted small">기술 · ${esc(d.lesson.skill)}</div>` : ''}</div><span class="badge line">수업</span></div>` : ''}
    ${d.training ? `<div class="cd-row"><div class="grow small">${roundsText(d.training)}</div><span class="badge line">복싱</span></div>` : ''}
    ${d.workouts.map((e) => `<div class="cd-row"><div class="grow"><div class="cd-name">${esc(e.exercise)}</div></div><div class="cd-set px">${setText(e)}</div></div>`).join('')}
    ${d.feedback ? `<div class="cd-row"><div class="grow"><div class="muted small">코치 피드백</div><div class="small">${esc(d.feedback)}</div></div></div>` : ''}
    ${gain ? `<div class="cd-row"><div class="ts-gains" style="margin:0">${gain}</div></div>` : ''}
  </div>`;
}
