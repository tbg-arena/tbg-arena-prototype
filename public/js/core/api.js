// 서버 API 호출
import { state } from './state.js';
import { toast } from './ui.js';

// 로그인이 풀렸을 때(401) 할 일 — core/router.js 가 등록한다 (로그아웃 → 로그인 화면)
let onAuthLost = () => {};
export const setAuthLost = (fn) => { onAuthLost = fn; };

// 닉네임을 아직 안 정했을 때(403 NO_NICK) 할 일. features/nickname 이 등록한다 (닉네임 화면으로)
let onNoNick = () => {};
export const setNickRequired = (fn) => { onNoNick = fn; };

// 버튼을 눌러 시작한 요청이 0.25초를 넘기면 그 버튼에 '처리 중' 표시 (base.css .busy)
let pressed = null, acting = null;
document.addEventListener('click', (e) => { pressed = e.target.closest?.('button'); }, true);
function showBusy(b) {
  if (!b) return () => {};
  const t = setTimeout(() => { b.classList.add('busy'); b.setAttribute('aria-busy', 'true'); }, 250);
  return () => { clearTimeout(t); b.classList.remove('busy'); b.removeAttribute('aria-busy'); };
}

export async function api(method, url, body) {
  const done = showBusy(acting);
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(state.token ? { Authorization: 'Bearer ' + state.token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw new Error('연결이 안 돼요. 인터넷을 확인해 주세요.'); }).finally(done);
  const data = await res.json().catch(() => ({}));
  // 서버가 새로 배포됐으면 새 코드로 다시 불러오기 (중계 보는 중엔 나간 뒤에)
  const ver = res.headers.get('x-app-version');
  if (ver) {
    if (!state.ver) state.ver = ver;
    else if (ver !== state.ver && !document.body.classList.contains('fight-mode')) { location.reload(); return new Promise(() => {}); }
  }
  if (res.status === 401 && state.token) { onAuthLost(); throw new Error(data.error || '다시 로그인해주세요.'); }
  if (data.code === 'NO_NICK') onNoNick();
  if (!res.ok) { const err = new Error(data.error || '요청 실패'); err.data = data; throw err; } // err.data.code 로 이유 구분 (예: NO_PASS)
  return data;
}
// 버튼 동작용: 실패하면 토스트로 알려준다
// 앞 요청이 끝나기 전에 다시 누르면 무시 (두 번 눌러 회원이 두 명 생기는 일 방지)
let busy = false;
export async function act(fn) {
  if (busy) return;
  busy = true; acting = pressed; pressed = null;
  try { return await fn(); } catch (e) { toast(e.message, true); } finally { busy = false; acting = null; }
}
