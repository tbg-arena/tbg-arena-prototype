// 닉네임: 처음 정하는 화면 (#/nickname, 안 정하면 다른 화면을 못 씀) · 상점의 닉네임 변경권
import { state } from '../../core/state.js';
import { $app, esc, toast, openModal, closeModal } from '../../core/ui.js';
import { api, act, setNickRequired } from '../../core/api.js';
import { go, addPage, loadFail, logout } from '../../core/router.js';

setNickRequired(() => { if (location.hash !== '#/nickname') go('#/nickname'); });
addPage('nickname', renderNickname, { needsId: false });

const field = () => {
  const { min, max } = state.meta.nickname;
  return `<label class="field" for="nick">닉네임 (한글 · 영문 · 숫자 ${min}~${max}자)</label>
    <input id="nick" minlength="${min}" maxlength="${max}" required autocomplete="off" />`;
};

async function renderNickname() {
  state.tab = 'nickname';
  const seq = state.seq;
  try { await api('GET', '/api/me'); if (seq === state.seq) go('#/home'); return; } // 이미 정함 (주소로 직접 들어온 경우)
  catch (e) { if (seq !== state.seq) return; if (e.data?.code !== 'NO_NICK') return loadFail(e.message); }
  $app.innerHTML = `<div class="login signup"><img class="hero-logo" src="/logo.png" alt="TBG BOXING &amp; MMA" />
    <div class="tag">링에서 쓸<br/><em>닉네임</em>을 정해 주세요.</div>
    <form class="stack">
      <div>${field()}</div>
      <div class="muted small">다른 회원에게는 닉네임만 보이고, 본명은 코치만 볼 수 있어요.<br/>나중에 바꾸려면 상점에서 변경권(${state.meta.nickname.price}코인)을 사야 해요.</div>
      <button class="btn primary block">이 닉네임으로 시작</button>
    </form>
    <button class="link center" id="back">로그아웃</button></div>`;
  $app.querySelector('form').onsubmit = (e) => { e.preventDefault(); act(async () => {
    const { nickname } = await api('POST', '/api/me/nickname', { nickname: document.getElementById('nick').value });
    toast(`${nickname}님, 환영해요!`); go('#/home');
  }); };
  document.getElementById('back').onclick = () => logout();
}

// 상점에 놓는 변경권 한 줄. now: 지금 닉네임
export const nickTicket = (now, coins) => {
  const { price } = state.meta.nickname, short = coins < price;
  return `<div class="card row"><div class="grow" style="min-width:0"><b>닉네임 변경권</b><div class="muted small ellipsis">지금 닉네임 ${esc(now)}</div></div>
    <div class="shop-buy"><div class="price px">${price} COIN</div><button class="btn sm primary" id="nickBuy" ${short ? 'disabled' : ''}>${short ? '코인 부족' : '바꾸기'}</button></div></div>`;
};
export function bindNickTicket(changed) {
  const b = document.getElementById('nickBuy');
  if (b) b.onclick = () => openModal(`<h3>닉네임 바꾸기</h3><form class="stack"><div>${field()}</div>
    <div class="muted small">바꾸면 ${state.meta.nickname.price}코인을 써요. 닫으면 코인은 그대로예요.</div>
    <div class="row"><button type="button" class="btn grow" id="x">닫기</button><button class="btn primary grow">바꾸기</button></div></form>`, (el) => {
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('form').onsubmit = (e) => { e.preventDefault(); act(async () => {
      const { nickname } = await api('POST', '/api/me/nickname', { nickname: el.querySelector('#nick').value, buy: true });
      closeModal(); toast(`이제 ${nickname}님이에요!`); changed();
    }); };
  });
}
