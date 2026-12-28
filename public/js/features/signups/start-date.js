// 복싱 시작일 고르기: 년 · 월 · 일 칸 (오늘 이후 · 없는 날짜는 목록에 안 나옴). 가입 신청 · 코치 회원 수정에서 씀
import { todayKST } from '../attendance/calendar.js';

const FIRST_YEAR = 2000;
const pad = (n) => String(n).padStart(2, '0');

// box 안에 칸을 그리고, 고른 값('YYYY-MM-DD', 하나도 안 골랐으면 '')을 돌려주는 함수를 돌려준다
export function mountStartDate(box, value) {
  const [ty, tm, td] = todayKST().split('-').map(Number);
  const init = value ? value.split('-').map(Number) : ['', '', ''];
  box.className = 'ymd';
  box.innerHTML = ['년', '월', '일'].map((u) => `<select required aria-label="복싱 시작일 ${u}"></select>`).join('');
  const [y, m, d] = box.children;
  const fill = (sel, unit, nums, v) => {
    sel.innerHTML = `<option value="" disabled>${unit}</option>` + nums.map((n) => `<option value="${n}">${n}${unit}</option>`).join('');
    sel.value = v && !nums.includes(+v) ? nums.at(-1) : v; // 없는 날(31일 → 2월)이면 그달 마지막 날로
  };
  const upTo = (n) => Array.from({ length: n }, (_, i) => i + 1);
  const limit = (mv, dv) => {
    fill(m, '월', upTo(+y.value === ty ? tm : 12), mv);
    fill(d, '일', upTo(+y.value === ty && +m.value === tm ? td : new Date(+y.value || 2000, +m.value || 1, 0).getDate()), dv);
  };
  fill(y, '년', Array.from({ length: ty - FIRST_YEAR + 1 }, (_, i) => ty - i), init[0]);
  limit(init[1], init[2]);
  y.onchange = m.onchange = () => limit(m.value, d.value);
  return () => (y.value || m.value || d.value ? `${y.value}-${pad(m.value)}-${pad(d.value)}` : '');
}
