// 화면 공용 도구: 포맷 · 아이콘 · 아바타 · 토스트 · 모달 · 타이머
import { state } from './state.js';
import { spriteURL } from '../arena/sprite.js';
import { bustURL } from '../arena/figure.js';

export const $app = document.getElementById('app');
const $modal = document.getElementById('modal');
const $toast = document.getElementById('toast');

// ── 포맷
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtPhone = (v) => {
  const d = String(v).replace(/\D/g, '').slice(0, 11);
  if (d.length < 4) return d;
  if (d.length < 8) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
};
export const ago = (t) => {
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return '방금';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  return `${Math.floor(s / 86400)}일 전`;
};
export const record = (m) => `${m.wins}승 ${m.losses}패${m.draws ? ` ${m.draws}무` : ''}`;

// ── 아이콘 · 캐릭터 이미지
// 탭 아이콘 (12×10 도트, 글자색을 따라감): rows = '#' 이 칠한 점
export const pixIcon = (rows) => `<svg class="pix" viewBox="0 0 12 10" shape-rendering="crispEdges" aria-hidden="true"><path d="${rows.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join('')}"/></svg>`;
export const svg = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`; // 탭 아이콘 (24×24 선 아이콘)
export const sprite = (p, opts) => spriteURL(p, opts);
// 얼굴 아바타 = 기본 캐릭터 얼굴 그림 (성별). side 는 예전 코너 색 아바타용 — 지금은 안 씀
export const avatar = (p, cls = '', side) => `<div class="avatar ${cls}"><img src="${bustURL(p)}" alt="" /></div>`;

// ── 알림
let toastTimer;
export function toast(msg, err) {
  // 문장이 남은 자리에 안 들어가면 통째로 다음 줄로 (base.css .toast span)
  $toast.replaceChildren(...String(msg).split(/(?<=\S[.?!]) /).flatMap((t) => { const e = document.createElement('span'); e.textContent = t; return [e, ' ']; }));
  $toast.className = 'toast' + (err ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.add('hidden'), 2600);
}
export function vibrate(p) { try { navigator.vibrate?.(p); } catch {} }

// ── 모달 (아래에서 올라오는 시트)
// 열 때 방문 기록을 한 칸 쌓아서 휴대폰 뒤로 가기가 화면 대신 창만 닫는다
let dirty = false;    // 창 안에서 입력 · 선택을 바꿈 → 바깥을 누르거나 뒤로 가도 안 닫음
let popping = false;  // 버튼으로 닫아서 쌓아 둔 칸을 치우는 중 (뒤로 가기는 조금 뒤에 처리됨)
const pushEntry = () => { if (!history.state?.modal) history.pushState({ modal: true }, ''); };
const sheetOpen = () => !$modal.classList.contains('hidden');
let opener = null; // 창을 닫으면 초점을 돌려줄 곳
const hideSheet = () => {
  $modal.classList.add('hidden'); $modal.innerHTML = '';
  $app.inert = false;
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
};
export function openModal(html, onMount) {
  if (!sheetOpen()) opener = document.activeElement;
  $modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
  $modal.classList.remove('hidden');
  $app.inert = true; // 창이 떠 있는 동안 뒤 화면은 눌리거나 초점이 가지 않게
  const sheet = $modal.querySelector('.sheet');
  sheet.setAttribute('aria-label', sheet.querySelector('h3, b')?.textContent || '창');
  sheet.focus({ preventScroll: true }); // 입력칸이 아니라 창에: 열자마자 키보드가 올라오지 않게
  dirty = false;
  pushEntry();
  $modal.oninput = () => { dirty = true; };
  $modal.onclick = (e) => {
    if (e.target.closest('.seg button')) dirty = true;
    if (e.target === $modal && !keepDirty()) closeModal();
  };
  onMount?.(sheet);
}
function keepDirty() {
  if (dirty) toast('입력 중이에요. 저장하거나 닫기를 눌러 주세요.', true);
  return dirty;
}
export const doneEditing = () => { dirty = false; }; // 버튼으로 다른 화면에 갈 때 (router go): '입력 중' 안내 없이 창을 닫는다
export function closeModal() {
  if (!sheetOpen()) return;
  hideSheet();
  if (history.state?.modal && !popping) { popping = true; history.back(); }
}
document.addEventListener('keydown', (e) => { // 위에 뜬 확인 창은 브라우저가 스스로 닫음
  if (e.key === 'Escape' && sheetOpen() && !document.querySelector('dialog.ask') && !keepDirty()) closeModal();
});
window.addEventListener('popstate', () => {
  if (popping) { popping = false; if (sheetOpen()) pushEntry(); return; } // 닫자마자 다음 창을 연 경우
  if (!sheetOpen()) return;
  closeAsk();
  if (keepDirty()) pushEntry(); else hideSheet();
});

// ── 확인 창: 창(openModal) 위에도 뜬다. → true/false, input 을 주면 적은 글자/null
// danger: 되돌릴 수 없는 일 (빨간 버튼)
export function ask(msg, { ok = '확인', input, danger } = {}) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'ask';
    d.innerHTML = `<form method="dialog"><p>${esc(msg)}</p>
      ${input ? `<input maxlength="80" placeholder="${esc(input)}" aria-label="${esc(input)}" />` : ''}
      <div class="row"><button type="button" class="btn grow">취소</button><button class="btn ${danger ? 'danger' : 'primary'} grow" value="ok">${esc(ok)}</button></div></form>`;
    d.querySelector('button[type=button]').onclick = () => d.close();
    d.onclose = () => {
      const yes = d.returnValue === 'ok', text = d.querySelector('input')?.value;
      d.remove(); resolve(input ? (yes ? text : null) : yes);
    };
    document.body.append(d); d.showModal();
  });
}
export const closeAsk = () => document.querySelectorAll('dialog.ask').forEach((d) => d.close());
export const modalOpen = () => sheetOpen() || !!document.querySelector('dialog.ask');

// ── 타이머: 화면을 옮길 때 stopTimers() 로 정리된다 (core/router.js)
export function stopTimers() {
  clearInterval(state.pollTimer); clearTimeout(state.playTimer);
  state.pollTimer = state.playTimer = null;
  state.arena?.destroy(); state.arena = null;
}
export function poll(fn, ms) { clearInterval(state.pollTimer); state.pollFn = fn; state.pollTimer = setInterval(fn, ms); }
// 폰 화면이 꺼졌다 켜지거나 다른 앱에 갔다 오면 다음 주기를 기다리지 않고 바로 확인
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.pollTimer) state.pollFn?.(); });
