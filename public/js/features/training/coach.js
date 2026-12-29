// 코치 '피드백' 탭: 회원이 적은 하루 운동(복싱 + 컨디셔닝)을 보고 한마디 남기며 확인 · 틀린 기록 수정
import { ask, esc, svg, toast, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { route } from '../../core/router.js';
import { coachTab } from '../../core/tabs.js';
import { dayLabel, setText } from '../conditioning/components.js';
import { mountEditor, roundsText } from './editor.js';

const drafts = {}; // 쓰던 한마디 (다른 카드를 확인해 다시 그려도 유지)
const keyOf = (r) => `${r.memberId}|${r.day}`;

coachTab({
  id: 'feedback', order: 17, label: '피드백',
  icon: svg('<path d="M4 5h16v11H9l-5 4V5z"/><path d="M8 9h8M8 12h5"/>'),
  poll: false, // 한마디를 쓰는 중에 다시 그려지지 않게
  dot: ({ feedback }) => feedback.filter((r) => !r.feedback).length,
  view: ({ feedback }) => feedbackView(feedback),
  bind: ({ feedback }) => bindFeedback(feedback),
});

function card(r, i) {
  const done = !!r.feedback;
  return `<div class="card fb-card">
    <div class="row"><b class="grow">${esc(r.name)} <span class="muted small">${dayLabel(r.day)}</span></b>${done ? '<span class="badge">확인함</span>' : ''}<button class="btn sm" data-fbedit="${i}">기록 수정</button></div>
    ${roundsText(r.rounds) ? `<div class="fb-line"><span class="muted small">복싱</span><div>${roundsText(r.rounds)}</div></div>` : ''}
    ${r.items.length ? `<div class="fb-line"><span class="muted small">컨디셔닝</span><div>${r.items.map((e) => `<div>${esc(e.exercise)} <span class="muted small">${setText(e)}</span></div>`).join('')}</div></div>` : ''}
    <div class="row fb-say"><input class="grow" data-fbtext="${i}" maxlength="100" placeholder="한마디 (선택)" aria-label="${esc(r.name)} 님에게 한마디" value="${esc(drafts[keyOf(r)] ?? r.feedback?.text ?? '')}" />
      <button class="btn sm ${done ? '' : 'primary'}" data-fbok="${i}">${done ? '다시 보내기' : '확인'}</button></div>
  </div>`;
}

function feedbackView(list) {
  const wait = list.filter((r) => !r.feedback), done = list.filter((r) => r.feedback);
  const cards = (rs) => rs.map((r) => card(r, list.indexOf(r))).join('');
  return `<div class="section-title">확인할 운동 (${wait.length})</div>
    <div class="muted small" style="margin-bottom:10px">확인해야 회원의 능력치가 올라요.</div>
    ${wait.length > 1 ? `<button class="btn block" id="fbAll" style="margin-bottom:10px">한마디 없이 ${wait.length}건 모두 확인</button>` : ''}
    ${wait.length ? cards(wait) : '<div class="card empty">확인할 운동 기록이 없습니다.</div>'}
    ${done.length ? `<div class="section-title">오늘 확인한 운동 (${done.length})</div>${cards(done)}` : ''}`;
}

function bindFeedback(list) {
  const send = (items, question) => act(async () => {
    if (question && !await ask(question, { ok: '모두 확인' })) return;
    const { done } = await api('POST', '/api/coach/feedback', { items });
    items.forEach((it) => delete drafts[keyOf(it)]);
    toast(items.length === 1 && items[0].text ? '피드백을 보냈습니다.' : `${done}건을 확인했습니다.`); route();
  });
  document.querySelectorAll('[data-fbtext]').forEach((inp) => {
    inp.oninput = () => { drafts[keyOf(list[inp.dataset.fbtext])] = inp.value; };
    inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) document.querySelector(`[data-fbok="${inp.dataset.fbtext}"]`).click(); };
  });
  document.querySelectorAll('[data-fbok]').forEach((b) => (b.onclick = () => {
    const { memberId, day } = list[b.dataset.fbok];
    send([{ memberId, day, text: document.querySelector(`[data-fbtext="${b.dataset.fbok}"]`).value }]);
  }));
  const all = document.getElementById('fbAll');
  // 쓰던 한마디가 있으면 같이 보낸다
  if (all) all.onclick = () => send(list.filter((r) => !r.feedback).map((r) => ({ memberId: r.memberId, day: r.day, text: drafts[keyOf(r)] || '' })), `${list.filter((r) => !r.feedback).length}건을 모두 확인할까요?\n회원 능력치에 바로 반영돼요. 적어 둔 한마디는 같이 보내요.`);
  document.querySelectorAll('[data-fbedit]').forEach((b) => (b.onclick = () => {
    const r = list[b.dataset.fbedit];
    openModal(`<h3>${esc(r.name)} · ${dayLabel(r.day)} 기록 수정</h3><div class="muted small">저장하면 확인한 기록이 되고 고친 대로 능력치에 반영돼요.</div><div id="ed"></div>
      <div class="row" style="margin-top:14px"><button class="btn grow" id="x">닫기</button><button class="btn primary grow" id="ok">저장</button></div>`, (el) => {
      const value = mountEditor(el.querySelector('#ed'), r);
      el.querySelector('#x').onclick = closeModal;
      el.querySelector('#ok').onclick = () => act(async () => {
        await api('PUT', `/api/coach/members/${r.memberId}/workout`, { day: r.day, ...value() });
        closeModal(); toast('수정했습니다.'); route();
      });
    });
  }));
}
