// 오늘 운동 입력칸: 복싱(라운드) + 컨디셔닝(종목 × 양 × 세트). 회원 기록 화면(page.js) · 코치 수정 창(coach.js)이 같이 쓴다
import { state } from '../../core/state.js';
import { esc, toast } from '../../core/ui.js';
import { STAT_LABEL, statIcon } from '../fighter/components.js';
import { PRESETS, parsePreset } from '../conditioning/presets.js';
import { dayLabel } from '../conditioning/components.js';

const UNITS = [['rep', '회'], ['sec', '초'], ['m', 'm']];
const HINT = { rep: '횟수', sec: '시간 1:30', m: '거리' };
const MAX_LINES = 20;
const T = () => state.meta.trainings;

// '샌드백 3R · 미트 2R'
export const roundsText = (rounds) => T().filter((t) => rounds[t.id]).map((t) => `${t.label} ${rounds[t.id]}R`).join(' · ');
export const roundSum = (rounds) => Object.values(rounds).reduce((a, b) => a + b, 0);

// 라운드 수를 바를 정(正) 자로: 한 획 = 1라운드
const STROKES = ['M4 5H32', 'M18 5V31', 'M18 17H29', 'M9 15V31', 'M2 31H34'];
const tally = (v) => Array.from({ length: Math.ceil(v / 5) }, (_, k) => `<svg viewBox="0 0 36 36" class="${v - k * 5 > 4 ? 'full' : ''}">${STROKES.slice(0, v - k * 5).map((d) => `<path d="${d}"/>`).join('')}</svg>`).join('');

const blank = () => ({ exercise: '', kg: '', amount: '', unit: 'rep', sets: '3' });
const secText = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
// 저장된 기록 → 입력칸 글자
const toLine = (e) => ({
  exercise: e.exercise, kg: e.kg == null ? '' : String(e.kg), unit: e.unit, sets: String(e.sets),
  amount: e.amount == null ? '' : e.unit === 'sec' ? secText(e.amount) : String(e.amount),
});

// box 안에 입력칸을 그린다. last = { day, items } 지난번 컨디셔닝 (있으면 '그대로' 버튼)
// 반환: 지금 값 { rounds, items } 을 돌려주는 함수
export function mountEditor(box, { rounds = {}, items = [], last = null }) {
  const n = { ...rounds }, { maxRounds, capRounds } = state.meta.trainRule;
  let lines = items.map(toLine);
  const did = new Set((last?.items || []).map((e) => e.exercise)); // 지난번에 한 종목을 앞에
  const order = PRESETS.map((p, i) => i).sort((a, b) => did.has(PRESETS[b][0]) - did.has(PRESETS[a][0]));
  box.innerHTML = `<div class="section-title">복싱 <span class="muted" id="tnSum"></span></div>
    ${T().map((t) => `<div class="tn-row" data-t="${t.id}">
      <div class="grow"><b>${t.label}</b><div class="tn-stats">${Object.keys(t.stats).map((k) => `<span>${statIcon(k)}${STAT_LABEL[k][1]}</span>`).join('')}</div></div>
      <span class="tally" aria-hidden="true"></span>
      <button type="button" class="btn sm" data-d="-1" aria-label="${t.label} 한 라운드 빼기">−</button>
      <output class="px" aria-label="${t.label} 라운드"></output>
      <button type="button" class="btn sm" data-d="1" aria-label="${t.label} 한 라운드 더하기">+</button></div>`).join('')}
    <div class="section-title">컨디셔닝 <span class="muted" id="cdSum"></span></div>
    <div id="cdBox"></div>
    <details class="cd-presets" ${lines.length ? '' : 'open'}>
      <summary><b>종목 고르기</b><span class="muted small">눌러서 넣고 빼기</span></summary>
      <div class="cd-pre-grid few">${order.map((i) => `<button type="button" data-cdpre="${i}"><b>${esc(PRESETS[i][0])}</b><span>${esc(PRESETS[i][1])}</span></button>`).join('')}</div>
      <button type="button" class="btn sm ghost block" id="cd-all">${PRESETS.length}개 모두 보기</button>
    </details>
    <div class="row" style="margin-top:8px;gap:8px"><button type="button" class="btn sm grow" id="cd-add">＋ 직접 추가</button>
      ${last ? `<button type="button" class="btn sm grow" id="cd-last">${dayLabel(last.day)} 그대로</button>` : ''}</div>`;
  const $ = (q) => box.querySelector(q);
  const touched = () => box.dispatchEvent(new Event('input', { bubbles: true })); // 버튼으로 바꾼 것도 '입력 중'으로 (openModal · page.js)

  const drawRounds = () => {
    box.querySelectorAll('.tn-row').forEach((r) => {
      const v = n[r.dataset.t] || 0;
      r.querySelector('output').textContent = v; r.querySelector('.tally').innerHTML = tally(v); r.classList.toggle('on', v > 0);
      r.querySelector('[data-d="-1"]').disabled = !v; r.querySelector('[data-d="1"]').disabled = v >= maxRounds;
    });
    const sum = roundSum(n);
    $('#tnSum').textContent = sum > capRounds ? `${sum}라운드 · 능력치는 ${capRounds}라운드까지` : `${sum}라운드`;
  };
  box.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => {
    const id = b.closest('.tn-row').dataset.t;
    n[id] = (n[id] || 0) + +b.dataset.d; drawRounds(); touched();
  }));

  const drawLines = () => {
    $('#cdBox').innerHTML = `<div class="cd-lines">${lines.map((r, i) => `
      <div class="cd-line" data-i="${i}">
        <div class="cd-l1">
          <input data-f="exercise" maxlength="30" value="${esc(r.exercise)}" placeholder="종목" aria-label="종목" />
          <label class="cd-kg"><input data-f="kg" value="${esc(r.kg)}" inputmode="decimal" placeholder="무게" aria-label="무게 kg (선택)" /><span>kg</span></label>
        </div>
        <div class="cd-l2">
          <input data-f="amount" value="${esc(r.amount)}" inputmode="${r.unit === 'sec' ? 'text' : 'numeric'}" placeholder="${HINT[r.unit]}" aria-label="${HINT[r.unit]}" />
          <div class="cd-units">${UNITS.map(([k, lb]) => `<button type="button" data-u="${k}" class="${r.unit === k ? 'on' : ''}" aria-pressed="${r.unit === k}">${lb}</button>`).join('')}</div>
          <span class="cd-x">×</span>
          <input data-f="sets" value="${esc(r.sets)}" inputmode="numeric" aria-label="세트" />
          <span class="cd-sets">세트</span>
          <button type="button" class="btn sm ghost" data-rm aria-label="이 줄 지우기">✕</button>
        </div>
      </div>`).join('')}</div>`;
    box.querySelectorAll('.cd-line').forEach((el) => {
      const i = +el.dataset.i;
      el.querySelectorAll('input').forEach((inp) => (inp.oninput = () => { lines[i][inp.dataset.f] = inp.value; }));
      el.querySelectorAll('[data-u]').forEach((b) => (b.onclick = () => { lines[i].unit = b.dataset.u; drawLines(); touched(); }));
      el.querySelector('[data-rm]').onclick = () => { lines.splice(i, 1); drawLines(); touched(); };
    });
    const names = new Set(lines.map((r) => r.exercise.trim()));
    box.querySelectorAll('[data-cdpre]').forEach((b) => {
      const on = names.has(PRESETS[+b.dataset.cdpre][0]);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    $('#cdSum').textContent = lines.length ? `${lines.length}종목` : '안 했으면 비워 두세요';
  };
  const add = (row) => {
    if (lines.length >= MAX_LINES) return toast(`한 번에 ${MAX_LINES}종목까지 넣을 수 있어요.`, true);
    lines.push(row); drawLines(); touched();
  };
  box.querySelectorAll('[data-cdpre]').forEach((b) => (b.onclick = () => {
    const [name, text] = PRESETS[+b.dataset.cdpre], at = lines.findIndex((r) => r.exercise.trim() === name);
    if (at >= 0) { lines.splice(at, 1); drawLines(); return touched(); }
    const p = parsePreset(text);
    add({ ...blank(), exercise: name, amount: p.amount, unit: p.unit, sets: p.sets ?? blank().sets });
  }));
  $('#cd-all').onclick = (e) => { $('.cd-pre-grid').classList.remove('few'); e.target.remove(); };
  $('#cd-add').onclick = () => { add(blank()); box.querySelector('.cd-line:last-child input')?.focus(); };
  if (last) $('#cd-last').onclick = () => { lines = last.items.map(toLine); drawLines(); touched(); };
  drawRounds(); drawLines();
  return () => ({ rounds: n, items: lines.filter((r) => r.exercise.trim()) });
}
