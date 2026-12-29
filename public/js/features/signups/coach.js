// 코치 승인 탭: 가입 신청 승인/거절 · 구글 시트에 없는 회원 보내기
import { ask, esc, svg, ago, fmtPhone, toast } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { route } from '../../core/router.js';
import { coachTab } from '../../core/tabs.js';

coachTab({
  id: 'approve', order: 40, label: '승인',
  icon: svg('<path d="M4 12l5 5L20 6"/>'),
  dot: ({ signups }) => signups.list.length,
  view: ({ signups }) => signupBlock(signups),
  bind: ({ signups }) => bindSignups(signups),
});

function signupBlock({ list, unsent }) {
  return `<div class="section-title">가입 신청 (${list.length})</div>
        ${list.length ? list.map((s) => `
          <div class="card">
            <div style="font-size:17px;font-weight:900">${esc(s.name)} <span class="badge">${s.gender === 'F' ? '여자' : '남자'}</span></div>
            <div class="small" style="margin-top:4px">${fmtPhone(s.phone)} · 수강권 결제일 <b>${s.startDate}</b></div>
            ${s.same.length ? `<div class="small" style="margin-top:6px"><span class="badge gold">확인</span> 비슷한 회원이 이미 있어요: ${s.same.map((m) => `${esc(m.name)} ${fmtPhone(m.phone)}`).join(', ')}<br/>번호만 바뀐 회원이면 거절하고 '회원·기술' 탭에서 번호를 수정해 주세요.</div>` : ''}
            <div class="muted small" style="margin-top:4px">${ago(s.createdAt)}</div>
            <div class="row" style="margin-top:12px"><button class="btn green grow" data-signok="${s.id}">승인</button><button class="btn grow" data-signno="${s.id}">거절</button></div>
          </div>`).join('') : '<div class="card empty">대기 중인 가입 신청이 없습니다.</div>'}
        ${unsent ? `<div class="card row"><span class="small grow">구글 시트에 없는 회원 ${unsent}명</span><button class="btn sm" id="sheetSend">시트로 보내기</button></div>` : ''}`;
}

function bindSignups({ list }) {
  const nameOf = (id) => list.find((s) => s.id === id).name;
  document.querySelectorAll('[data-signok]').forEach((b) => (b.onclick = () => act(async () => {
    const { sheet } = await api('POST', `/api/coach/signups/${b.dataset.signok}`, { approve: true });
    if (sheet === false) toast('승인했지만 구글 시트에는 못 올렸어요. 아래 버튼으로 다시 보내 주세요.', true);
    else toast(`${nameOf(b.dataset.signok)} 회원을 승인했습니다.`);
    route();
  })));
  document.querySelectorAll('[data-signno]').forEach((b) => (b.onclick = () => act(async () => {
    if (!await ask(`${nameOf(b.dataset.signno)} 님의 가입 신청을 거절할까요?\n신청 정보가 지워집니다.`, { ok: '거절' })) return;
    await api('POST', `/api/coach/signups/${b.dataset.signno}`, { approve: false }); toast('거절했습니다.'); route();
  })));
  const send = document.getElementById('sheetSend');
  if (send) send.onclick = () => act(async () => {
    const { sent } = await api('POST', '/api/coach/sheet'); toast(`${sent}명을 시트로 보냈습니다.`); route();
  });
}
