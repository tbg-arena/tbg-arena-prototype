// 로그인 화면: 회원(전화번호) / 코치(PIN). 배경은 밤의 체육관 앞 (street.js), 들어가면 문이 열린다
import { state } from '../../core/state.js';
import { $app, fmtPhone, vibrate, stopTimers } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { route, setLoginPage } from '../../core/router.js';
import { renderSignup, renderWaiting } from '../signups/signup.js';
import { mountStreet } from './street.js';

setLoginPage(renderLogin);

// 창 안에서 스파링하는 두 선수: 상점 옷(state.meta.wardrobe — lib/shop/items.js, 신 등급 전용 제외)을 부위마다 무작위로 입힌 선수 둘
// 열 번 칠 때마다 새로 뽑는다 (성별도 무작위, 부위별로 그 성별이 입을 수 있는 것 중 기본템 포함 하나)
const SLOTS = ['gloves', 'shirt', 'trunks', 'shoes', 'hair'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
let demoN = 0;
function randomFighter() {
  const gender = Math.random() < 0.5 ? 'F' : 'M', look = { arts: {} };
  for (const slot of SLOTS) {
    const it = pick((state.meta?.wardrobe || []).filter((w) => w.slot === slot && (!w.gender || w.gender === gender)));
    if (!it) continue;
    Object.assign(look, it.look);
    if (it.art) look.arts[slot] = it.art;
  }
  return { id: `demo-${++demoN}`, gender, look }; // id 마다 숨 쉬는 박자가 달라짐 (sprite.js lookOf phase)
}
const demoCast = () => [randomFighter(), randomFighter()];

function renderLogin(coach) {
  stopTimers();
  $app.innerHTML = `
    <div class="login street">
      <canvas id="street" role="img" aria-label="저녁의 TBG 아레나 체육관 앞"></canvas>
      <div class="street-form">
        ${coach
          ? '<input id="pin" class="phone-input" type="password" aria-label="코치 PIN" inputmode="numeric" placeholder="PIN" autocomplete="off" />'
          : '<input id="phone" class="phone-input" type="tel" aria-label="전화번호" inputmode="numeric" placeholder="010-0000-0000" autocomplete="tel" maxlength="13" />'}
        <button id="go" class="btn primary block">${coach ? '코치 입장' : '입장하기'}</button>
        <div class="login-links">${coach ? '' : '<a class="link" href="/tutorial">튜토리얼 보기</a>'}<button id="switch" class="link">${coach ? '회원 입장으로' : '코치이신가요?'}</button></div>
      </div>
    </div>`;
  const street = mountStreet(document.getElementById('street'), document.querySelector('.street-form'), demoCast);
  const input = document.getElementById(coach ? 'pin' : 'phone');
  if (!coach) input.addEventListener('input', () => { input.value = fmtPhone(input.value); });
  const submit = () => act(async () => {
    const data = coach
      ? await api('POST', '/api/coach/login', { pin: input.value })
      : await api('POST', '/api/login', { phone: input.value }).catch((e) => {
        // 등록 안 된 번호 → 바로 가입 신청으로, 이미 신청한 번호 → 승인 대기 안내
        const next = { NO_MEMBER: renderSignup, PENDING: renderWaiting }[e.data?.code];
        if (!next) throw e;
        next(input.value, () => renderLogin());
      });
    if (!data) return;
    state.token = data.token; state.role = data.role;
    localStorage.setItem('tbg_token', data.token); localStorage.setItem('tbg_role', data.role);
    state.attendPrompt = data.role === 'member'; // 홈에 처음 들어가면 출석 창 (fighter/home.js)
    vibrate(30);
    await (await street).openDoor();
    location.hash = ''; route();
  });
  document.getElementById('go').onclick = submit;
  input.addEventListener('keydown', (e) => e.key === 'Enter' && submit());
  document.getElementById('switch').onclick = () => renderLogin(!coach);
}
