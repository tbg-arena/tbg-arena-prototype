// 하루 기록: 기록 탭 '날짜별' 목록의 카드 + 출석 달력(기록 탭 · 출석 화면)에서 출석한 날을 누르면 뜨는 창
//   출석 · 배운 주차 · 복싱 라운드 · 체력운동 · 코치 피드백 · 그날 오른 능력치 (서버 GET /api/me/log?day=, fighter/growth.js dayCards)
import { esc, toast, openModal, closeModal } from '../../core/ui.js';
import { api } from '../../core/api.js';
import { setText, dayLabel } from './components.js';
import { roundsText } from '../training/editor.js';
import { gainChips } from '../fighter/components.js';

// 하루 카드 안의 줄들 (날짜 머리 없이)
export function dayRows(d) {
  const gain = gainChips(d.total);
  const rows = [
    d.lesson ? `<div class="cd-row"><div class="grow"><div class="cd-name">${d.lesson.week}주 · ${esc(d.lesson.title)}</div>${d.lesson.skill ? `<div class="muted small">기술 · ${esc(d.lesson.skill)}</div>` : ''}</div><span class="badge line">수업</span></div>` : '',
    d.training ? `<div class="cd-row"><div class="grow small">${roundsText(d.training)}</div><span class="badge line">복싱</span></div>` : '',
    ...d.workouts.map((e) => `<div class="cd-row"><div class="grow"><div class="cd-name">${esc(e.exercise)}</div></div><div class="cd-set px">${setText(e)}</div></div>`),
    d.feedback ? `<div class="cd-row"><div class="grow"><div class="muted small">코치 피드백</div><div class="small">${esc(d.feedback)}</div></div></div>` : '',
    gain ? `<div class="cd-row"><div class="grow"><div class="muted small">그날 오른 능력치</div><div class="ts-gains" style="margin:4px 0 0">${gain}</div></div></div>` : '',
  ].filter(Boolean);
  return rows.join('') || '<div class="cd-row"><div class="grow muted small">출석만 했어요</div></div>';
}

const stateText = (d) => `${d.attended ? '출석 ✓' : '출석 없음'}${d.check === 'wait' ? ' · 코치 확인 대기' : d.check === 'done' ? ' · 코치 확인 ✓' : ''}`;

// 날짜별 목록의 하루 카드 (기록 탭 '날짜별')
export const dayCard = (d) => `<div class="cd-day">
    <div class="cd-day-head"><b class="px">${dayLabel(d.day)}</b><span class="muted small">${stateText(d)}</span></div>
    ${dayRows(d)}
  </div>`;

export async function openDaySheet(day) {
  let d;
  try { d = (await api('GET', `/api/me/log?day=${day}`)).days[0]; } catch (e) { return toast(e.message, true); }
  d ||= { day, attended: true, lesson: null, training: null, workouts: [], feedback: '', check: null, total: {} }; // 출석만 있고 기록이 없는 날
  openModal(`<h3 class="day-h"><b class="px">${dayLabel(day)}</b><span class="muted small">${stateText(d)}</span></h3>
    <div class="cd-day day-sheet">${dayRows(d)}</div>
    <div class="row sheet-act"><button type="button" class="btn grow" id="x">닫기</button></div>`, (el) => {
    el.querySelector('#x').onclick = closeModal;
  });
}
