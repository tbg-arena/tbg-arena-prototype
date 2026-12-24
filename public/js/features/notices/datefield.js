// 날짜 칸 두 개(시작 ~ 끝): 숫자로 바로 쓰거나(20261231 → 2026.12.31) 달력 버튼으로 고른다 — 공지 게시 기간
//   rangeFields(start, end) → HTML (값은 'YYYY-MM-DD' 또는 '')
//   bindRangeFields(root) → { get(): { start, end, error } } (서버에 보낼 'YYYY-MM-DD' · 잘못 쓴 칸이 있으면 error)
// 달력은 칸 아래에 펼쳐지고(월요일 시작), 고른 기간을 칠해 보여 준다. 빠른 선택: 기간 없음 · 1주 · 2주 · 한 달
import { svg } from '../../core/ui.js';

const CAL = svg('<rect x="4" y="5" width="16" height="15"/><path d="M4 10h16M8 3v4M16 3v4"/>');
export const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const dot = (iso) => (iso ? iso.replace(/-/g, '.') : '');
// 실제 있는 날짜인지 (2026-02-30 · 13월 같은 건 아님)
const valid = (iso) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false; const t = Date.parse(iso + 'T00:00:00Z'); return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === iso; };
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };

// 쓴 글자 → 'YYYY-MM-DD' (빈칸이면 '', 못 읽으면 null). 8자리 = 연월일, 4자리 = 올해 월일
function parse(text) {
  const d = text.replace(/\D/g, '');
  if (!d) return '';
  const iso = d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : d.length === 4 ? `${todayKST().slice(0, 4)}-${d.slice(0, 2)}-${d.slice(2)}` : '';
  return valid(iso) ? iso : null;
}
// 쓰는 동안 점 찍기: 2026 → 2026. → 2026.12 → 2026.12.31
const format = (text) => { const d = text.replace(/\D/g, '').slice(0, 8); return d.length > 6 ? `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}` : d.length > 4 ? `${d.slice(0, 4)}.${d.slice(4)}` : d; };

const field = (key, label, value) => `
  <div class="df" data-df="${key}">
    <input type="text" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="${label === '시작' ? '바로' : '계속'}" value="${dot(value)}" aria-label="게시 ${label}일 (예: 2026.12.31)" />
    <button type="button" class="df-cal" data-dfcal="${key}" aria-label="게시 ${label}일 달력에서 고르기">${CAL}</button>
  </div>`;

export const rangeFields = (start = '', end = '') => `
  <div class="df-range">
    <div class="df-row">${field('start', '시작', start)}<span class="df-tilde">~</span>${field('end', '끝', end)}</div>
    <div class="df-quick">${[['none', '기간 없음'], ['7', '1주'], ['14', '2주'], ['30', '한 달']].map(([k, l]) => `<button type="button" class="chip" data-dfq="${k}">${l}</button>`).join('')}</div>
    <div class="df-msg" role="alert"></div>
    <div class="df-pop hidden"></div>
  </div>`;

export function bindRangeFields(root) {
  const box = root.querySelector('.df-range');
  const input = (k) => box.querySelector(`[data-df="${k}"] input`);
  const msg = box.querySelector('.df-msg'), pop = box.querySelector('.df-pop');
  let open = null, month = null; // 달력을 연 칸 · 보고 있는 달
  const val = (k) => parse(input(k).value);
  const set = (k, iso) => { input(k).value = dot(iso); input(k).classList.remove('bad'); check(); };
  function check() {
    const s = val('start'), e = val('end');
    for (const k of ['start', 'end']) input(k).classList.toggle('bad', val(k) === null);
    msg.textContent = s === null || e === null ? '날짜를 2026.12.31 처럼 적어 주세요.' : s && e && e < s ? '끝 날짜가 시작 날짜보다 빨라요.' : '';
    if (open) drawCal();
  }
  function drawCal() {
    const s = val('start') || '', e = val('end') || '', today = todayKST(), sel = open === 'start' ? s : e;
    const [y, m] = month.split('-').map(Number);
    const blank = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells = Array.from({ length: blank }, () => '<i class="blank"></i>');
    for (let d = 1; d <= last; d++) {
      const iso = `${month}-${String(d).padStart(2, '0')}`;
      const cls = [iso === sel && 'sel', s && e && iso > s && iso < e && 'mid', (iso === s || iso === e) && 'edge', iso === today && 'today'].filter(Boolean).join(' ');
      cells.push(`<button type="button" class="${cls}" data-day="${iso}" aria-label="${iso}">${d}</button>`);
    }
    pop.innerHTML = `<div class="df-head"><button type="button" class="btn sm ghost" data-mv="-1" aria-label="이전 달">◀</button>
        <b class="px">${month.replace('-', '.')}</b><span class="muted small">${open === 'start' ? '시작일' : '끝 날'} 고르기</span>
        <button type="button" class="btn sm ghost" data-mv="1" aria-label="다음 달">▶</button></div>
      <div class="cal-week">${['월', '화', '수', '목', '금', '토', '일'].map((w) => `<b>${w}</b>`).join('')}</div>
      <div class="df-days">${cells.join('')}</div>
      <div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-today>오늘</button><button type="button" class="btn sm" data-clear>비우기</button><span class="grow"></span><button type="button" class="btn sm" data-close>닫기</button></div>`;
    pop.querySelectorAll('[data-mv]').forEach((b) => (b.onclick = () => { month = shiftMonth(month, Number(b.dataset.mv)); drawCal(); }));
    pop.querySelectorAll('[data-day]').forEach((b) => (b.onclick = () => pick(b.dataset.day)));
    pop.querySelector('[data-today]').onclick = () => pick(todayKST());
    pop.querySelector('[data-clear]').onclick = () => { set(open, ''); close(); };
    pop.querySelector('[data-close]').onclick = close;
  }
  // 고른 날짜를 연 칸에 — 시작을 끝보다 뒤로 고르면 끝을 비우고, 시작을 고른 뒤엔 바로 끝 날을 고르게
  function pick(iso) {
    if (open === 'start') {
      const e = val('end');
      set('start', iso);
      if (e && e < iso) set('end', '');
      openCal('end', iso);
    } else { set('end', iso); close(); }
  }
  function openCal(k, around) {
    open = k; month = (around || val(k) || (k === 'end' && val('start')) || todayKST()).slice(0, 7);
    pop.classList.remove('hidden');
    box.querySelectorAll('[data-dfcal]').forEach((b) => b.classList.toggle('on', b.dataset.dfcal === k));
    drawCal();
  }
  function close() { open = null; pop.classList.add('hidden'); pop.innerHTML = ''; box.querySelectorAll('[data-dfcal]').forEach((b) => b.classList.remove('on')); }
  for (const k of ['start', 'end']) {
    const el = input(k);
    el.oninput = () => { const pos = el.value.length; el.value = format(el.value); if (pos === el.value.length) el.setSelectionRange(pos, pos); if (open === k && val(k)) month = val(k).slice(0, 7); check(); };
    el.onblur = () => { const v = val(k); if (v) el.value = dot(v); check(); };
  }
  box.querySelectorAll('[data-dfcal]').forEach((b) => (b.onclick = () => (open === b.dataset.dfcal ? close() : openCal(b.dataset.dfcal))));
  box.querySelectorAll('[data-dfq]').forEach((b) => (b.onclick = () => {
    close();
    if (b.dataset.dfq === 'none') { set('start', ''); set('end', ''); return; }
    const s = val('start') || todayKST();
    set('start', s === todayKST() && !val('start') ? '' : s); // 시작을 안 적었으면 '바로'로 두고 끝만
    set('end', addDays(s, Number(b.dataset.dfq) - 1));
  }));
  check();
  return {
    get() {
      const start = val('start'), end = val('end');
      if (start === null || end === null) return { error: '게시 기간 날짜를 2026.12.31 처럼 적어 주세요.' };
      if (start && end && end < start) return { error: '게시 기간의 끝 날짜가 시작 날짜보다 빨라요.' };
      return { start, end };
    },
  };
}
