// 회원 '기록' 탭: 체육관에서 한 것이 쌓이는 곳
//   이번 주 훈련(출석 · 커리큘럼 · 배운 기술) · 능력치(이번 주 오른 양 + 오각형 + 바로 아래 추천)
//   · 컨디셔닝 요약 · 최고 기록 · 기록 [날짜별 | 달력] (달력에서 출석한 날을 누르면 그날 한 것: day-sheet.js)
// 수업은 코치가, 운동(복싱 · 컨디셔닝)은 회원이 홈에서 적는다 (training/page.js). 여기선 보기만.
// 탭 id 는 예전 그대로 'conditioning' (홈 '오늘' 띠가 #/conditioning 으로 들어옴)
import { bandView, mountBand } from '../fighter/bands.js';
import { state } from '../../core/state.js';
import { esc, pixIcon } from '../../core/ui.js';
import { api } from '../../core/api.js';
import { memberTab, renderMember } from '../../core/tabs.js';
import { historyList, kgText, amountText } from './components.js';
import { dayCard, openDaySheet } from './day-sheet.js';
import { trainingCard } from '../fights/training.js';
import { gainChips } from '../fighter/components.js';
import { statRadar } from '../fighter/radar.js';
import { attendCalendar, bindAttendCalendar, todayKST, ym } from '../attendance/calendar.js';

let filter = null;      // 최고 기록 칩을 누르면 그 종목 기록만
let logView = 'list';   // 기록: 'list' 날짜별 · 'cal' 달력
let calMonth = null;    // 달력에서 보고 있는 달 (4초마다 다시 그려도 그 달 그대로, null = 이번 달)

memberTab({
  id: 'conditioning', order: 25, label: '기록', // 콜아웃(20)과 랭킹(30) 사이 = 탭 가운데
  icon: pixIcon(['............', '..########..', '......#.....', '......#.....', '...#..####..', '...#..#.....', '...#..#.....', '...#..#.....', '.##########.', '............']),
  load: async () => {
    // 커리큘럼(주차 이름)은 잘 안 바뀌어서 한 번만 받아 둔다
    const [cd, log, att, advice, weeks] = await Promise.all([
      api('GET', '/api/conditioning'),
      api('GET', '/api/me/log'),
      api('GET', '/api/me/attendance').catch(() => ({ days: [] })),
      api('GET', '/api/me/advice').catch(() => []),
      state.meta.weeks?.length ? state.meta.weeks : api('GET', '/api/curriculum').catch(() => []),
    ]);
    state.meta.weeks = weeks;
    return { cd, log, days: att.days || [], today: att.today || todayKST(), advice, weeks };
  },
  view: (d) => recordView(d),
  bind: ({ me, days, today }) => {
    mountBand('record', [me.member]);
    document.querySelectorAll('[data-cdpr]').forEach((b) => (b.onclick = () => {
      filter = filter === b.dataset.cdpr ? null : b.dataset.cdpr;
      renderMember('conditioning');
    }));
    document.querySelectorAll('[data-logv]').forEach((b) => (b.onclick = () => { logView = b.dataset.logv; renderMember('conditioning'); }));
    const cal = document.querySelector('.rec-cal');
    if (cal) bindAttendCalendar(cal, days, today, { onPick: openDaySheet, onMove: (m) => { calMonth = m; } });
  },
});

// 이번 주 유산소 합계: 2,000m · 12:30 · 40kcal (있는 것만)
const cardio = (w) => [w.meters ? amountText(w.meters, 'm') : null, w.seconds ? amountText(w.seconds, 'sec') : null, w.kcal ? amountText(w.kcal, 'kcal') : null].filter(Boolean).join(' · ');

function recordView({ me, cd, log, days, today, advice, weeks }) {
  if (filter && !cd.entries.some((e) => e.exercise === filter)) filter = null;
  const w = cd.week, week = gainChips(me.member.growth?.thisWeek);
  return `
    ${bandView()}
    ${trainingCard(me, days, weeks)}
    <div class="section-title">능력치</div>
    <div class="card rec-radar">
      <div class="rec-week"><span class="rec-k">이번 주 오른 능력치</span>
        ${week ? `<div class="ts-gains">${week}</div>` : '<div class="muted small">아직 없어요</div>'}</div>
      ${statRadar(me.member.stats)}
      ${adviceView(advice)}
    </div>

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
      : `<div class="section-title">기록</div>
        <div class="seg two rec-seg" role="tablist">${[['list', '날짜별'], ['cal', '달력']].map(([k, t]) => `<button role="tab" data-logv="${k}" class="${logView === k ? 'on' : ''}" aria-selected="${logView === k}">${t}</button>`).join('')}</div>
        ${logView === 'list' ? listView(log) : calView(days, today)}`}`;
}

// 오각형 바로 아래 추천 몇 개 (서버 fighter/advice.js: 태그 · 할 것 · 이유, 바로 가는 화면이 있으면 버튼). 없으면 안 그림
function adviceView(list) {
  if (!list.length) return '';
  return `<div class="rec-tips">${list.map((t) => `
    <div class="rec-tip">
      <span class="badge line">${esc(t.tag)}</span>
      <div class="grow"><b>${esc(t.title)}</b><div class="muted small">${esc(t.why)}</div></div>
      ${t.go ? `<button class="btn sm" data-go="${esc(t.go)}" aria-label="${esc(t.title)} 보러 가기">보기</button>` : ''}
    </div>`).join('')}</div>`;
}

const listView = (log) => (log.days.length ? log.days.map(dayCard).join('')
  : '<div class="card empty">아직 기록이 없어요.<br/>체육관에서 출석하고 수업을 들으면 하루씩 쌓여요.</div>');

function calView(days, today) {
  const month = calMonth && calMonth <= ym(today) ? calMonth : ym(today);
  return `<div class="card rec-cal">${attendCalendar(days, today, month, true)}</div>`;
}
