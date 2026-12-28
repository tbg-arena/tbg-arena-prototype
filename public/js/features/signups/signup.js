// 신규 회원 가입 신청 화면: 등록 안 된 번호로 입장하면 로그인 화면에서 바로 넘어온다 (auth/login.js)
// 본명 · 성별 → 수강권 결제일 → 코치 승인 대기
import { $app, esc, fmtPhone, stopTimers } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { todayKST } from '../attendance/calendar.js';
import { mountStartDate } from './start-date.js';

const frame = (inner) => {
  stopTimers();
  $app.innerHTML = `<div class="login signup"><img class="hero-logo" src="/logo.png" alt="TBG BOXING &amp; MMA" />${inner}</div>`;
};

export function renderSignup(phone, back, v = { name: '', gender: 'M', startDate: '' }) {
  frame(`
    <div class="tag">처음 오셨네요!<br/><em>가입 신청</em>을 해주세요.</div>
    <form class="stack">
      <div><label class="field" for="su-phone">전화번호</label><input id="su-phone" value="${fmtPhone(phone)}" readonly /></div>
      <div><label class="field" for="su-name">본명</label><input id="su-name" minlength="2" maxlength="20" required autocomplete="name" placeholder="홍길동" value="${esc(v.name)}" /></div>
      <div><span class="field">성별 (캐릭터)</span><div class="seg two">${[['M', '남자'], ['F', '여자']].map(([g, t]) => `<button type="button" data-g="${g}" class="${v.gender === g ? 'on' : ''}" aria-pressed="${v.gender === g}">${t}</button>`).join('')}</div></div>
      <button class="btn primary block">다음</button>
    </form>
    <button class="link center" id="back">← 이미 회원이에요 (번호 다시 입력)</button>`);
  const name = document.getElementById('su-name');
  $app.querySelectorAll('[data-g]').forEach((b) => (b.onclick = () => {
    v.gender = b.dataset.g;
    $app.querySelectorAll('[data-g]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
  }));
  $app.querySelector('form').onsubmit = (e) => { e.preventDefault(); v.name = name.value.trim(); renderStart(phone, back, v); };
  document.getElementById('back').onclick = back;
  name.focus();
}

function renderStart(phone, back, v) {
  frame(`
    <div class="tag">${esc(v.name)} 님,<br/><em>수강권 결제일</em>은 언제인가요?</div>
    <form class="stack">
      <div><span class="field">수강권 결제일 (복싱 시작일)</span><div id="su-start"></div></div>
      <button class="btn primary block">가입 신청</button>
    </form>
    <button class="link center" id="back">← 이전</button>`);
  const start = mountStartDate(document.getElementById('su-start'), v.startDate || todayKST()); // 보통 막 결제한 사람이라 오늘부터
  $app.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    act(async () => { await api('POST', '/api/signup', { ...v, phone, startDate: start() }); renderWaiting(phone, back); });
  };
  document.getElementById('back').onclick = () => { v.startDate = start(); renderSignup(phone, back, v); };
}

export function renderWaiting(phone, back) {
  frame(`
    <div class="tag"><em>코치 승인</em>을<br/>기다리고 있어요.</div>
    <div class="muted center">${fmtPhone(phone)}<br/>승인되면 이 번호로 바로 입장할 수 있어요.</div>
    <button class="btn block" id="back" style="margin-top:20px">처음 화면으로</button>`);
  document.getElementById('back').onclick = back;
}
