// 화면 이동: 주소(#/...)에 맞는 화면을 그린다. 화면은 각 기능이 등록한다.
//   addPage('fight', renderFight)       → #/fight/<id> 같은 단독 화면 (탭바 없음)
//   addPage('shop', renderShop, { needsId: false }) → #/shop 처럼 id 없이 여는 단독 화면
//   setLoginPage(renderLogin)           → 로그인 전 화면
//   setRoleHome('member', renderMember) → 그 밖의 주소는 역할별 탭 화면 (core/tabs.js)
import { state } from './state.js';
import { $app, esc, stopTimers, closeModal, closeAsk, doneEditing } from './ui.js';
import { api, setAuthLost } from './api.js';

const pages = new Map();
const homes = new Map();
let loginPage = () => {};

export const addPage = (name, render, opts = {}) => { pages.set(name, { render, needsId: opts.needsId !== false }); };
export const setLoginPage = (render) => { loginPage = render; };
export const setRoleHome = (role, render) => { homes.set(role, render); };

// 화면을 못 불러왔을 때: 빈 화면 대신 이유 + 다시 시도
// wrap: 실패 안내를 감쌀 틀 (탭 화면은 탭바를 그대로 둠 — tabs.js)
export function loadFail(msg, wrap = (html) => html) {
  if (!state.token) return; // 로그인이 풀려 로그인 화면으로 간 경우
  $app.innerHTML = wrap(`<div class="load-fail"><b>화면을 불러오지 못했어요</b><div class="muted small">${esc(msg)}</div><button class="btn primary" id="retry">다시 시도</button></div>`);
  document.getElementById('retry').onclick = () => route();
}

// 불러오는 동안 맨 위에 진행 막대 (body.loading). 그 사이 다른 화면으로 옮기면 마지막 이동이 끝날 때 끈다
let navs = 0;
// 스크롤: go() 로 새로 연 화면은 맨 위부터, 뒤로 가기는 보던 자리로, 같은 화면을 다시 그릴 땐 그대로
history.scrollRestoration = 'manual';
let here = null, forward = false;
const seenAt = new Map(); // 화면 → 떠날 때 스크롤 위치
export async function route() {
  const n = ++navs, to = state.token ? location.hash : 'login', moved = to !== here;
  if (moved) seenAt.set(here, window.scrollY);
  const y = forward ? 0 : seenAt.get(to) || 0;
  here = to; forward = false;
  document.body.classList.add('loading');
  try { await show(); if (n === navs) document.body.dataset.view = location.hash.split('/')[1] || (state.role === 'coach' ? 'lessons' : 'home'); /* 칸 제목 색 (css/retro.css): 새 화면이 그려진 뒤에 바꿔야 앞 화면이 번쩍이지 않음 */ if (moved && n === navs) window.scrollTo(0, y); } finally { if (n === navs) document.body.classList.remove('loading'); }
}
async function show() {
  if (!state.meta) state.meta = await api('GET', '/api/meta').catch(() => null);
  if (!state.token) return loginPage();
  stopTimers(); closeModal(); closeAsk();
  if (!state.meta) return loadFail('연결이 안 돼요. 인터넷을 확인해 주세요.');
  state.seq = (state.seq || 0) + 1;
  document.body.classList.remove('fight-mode');
  const [, view, id] = location.hash.split('/');
  const page = pages.get(view);
  if (page && (id || !page.needsId)) return page.render(id);
  return homes.get(state.role === 'coach' ? 'coach' : 'member')(view);
}
window.addEventListener('hashchange', route);
export const go = (h) => { doneEditing(); forward = true; if (location.hash === h) route(); else location.hash = h; };

// data-go="#/..." 가 붙은 요소를 누르면 그 화면으로 이동
export function bindGo() {
  document.querySelectorAll('[data-go]').forEach((el) => (el.onclick = (e) => { e.stopPropagation(); go(el.dataset.go); }));
}

export function logout(silent) {
  if (!silent && state.token) fetch('/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + state.token } });
  localStorage.removeItem('tbg_token'); localStorage.removeItem('tbg_role');
  state.token = state.role = state.me = null;
  here = null; seenAt.clear();
  stopTimers(); closeModal(); history.replaceState(null, '', '/');
  loginPage();
}
setAuthLost(() => logout(true));
