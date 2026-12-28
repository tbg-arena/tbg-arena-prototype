// 코치 승인 탭: 가입 신청 (features/signups) · 승인 대기 콜아웃 (승인하면 바로 경기) · 최근 처리 내역
import { ask, esc, svg, ago, toast } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { route } from '../../core/router.js';
import { coachTab } from '../../core/tabs.js';
import { statusBadge } from './status.js';
import { signupBlock, bindSignups } from '../signups/coach.js';

const pendingOf = (callouts) => callouts.filter((c) => c.status === 'pending_coach');

coachTab({
  id: 'approve', order: 10, label: '승인',
  icon: svg('<path d="M4 12l5 5L20 6"/>'),
  dot: ({ callouts, signups }) => pendingOf(callouts).length + signups.list.length,
  view: ({ callouts, signups }) => signupBlock(signups) + approveView(callouts),
  bind: ({ callouts, signups }) => { bindSignups(signups); bindApproveActions(callouts); },
});

function approveView(callouts) {
  const pending = pendingOf(callouts);
  return `<div class="section-title">승인 대기 콜아웃 (${pending.length})</div>
        ${pending.length ? pending.map((c) => `
          <div class="card">
            <div style="font-size:17px;font-weight:900">${esc(c.challenger)} <span class="badge red px">VS</span> ${esc(c.opponent)}</div>
            <div class="small" style="margin-top:4px">전투력 <b class="px">${c.challengerPower}</b> : <b class="px">${c.opponentPower}</b> <span class="muted">· 차이 ${Math.abs(c.challengerPower - c.opponentPower)}</span></div>
            ${c.message ? `<div class="muted" style="margin-top:4px">“${esc(c.message)}”</div>` : ''}
            <div class="muted small" style="margin-top:4px">${ago(c.createdAt)}</div>
            <div class="row" style="margin-top:12px"><button class="btn green grow" data-approve="${c.id}">승인</button><button class="btn grow" data-reject="${c.id}">반려</button></div>
          </div>`).join('') : '<div class="card empty">승인 대기 중인 콜아웃이 없습니다.</div>'}
        <div class="section-title">최근 처리 내역</div>
        ${callouts.filter((c) => c.status !== 'pending_coach').slice(0, 15).map((c) => `
          <div class="list-item small"><div class="grow ellipsis">${esc(c.challenger)} → ${esc(c.opponent)}</div>${statusBadge(c)}
          ${c.fightId ? `<button class="btn sm" data-go="#/fight/${c.fightId}">중계</button>` : ''}</div>`).join('') || '<div class="card empty">내역 없음</div>'}`;
}

function bindApproveActions(callouts) {
  document.querySelectorAll('[data-approve]').forEach((b) => (b.onclick = () => act(async () => {
    const c = callouts.find((x) => x.id === b.dataset.approve);
    if (!await ask(`${c.challenger} (${c.challengerPower}) vs ${c.opponent} (${c.opponentPower})\n승인하면 바로 경기가 치러지고 되돌릴 수 없어요.`, { ok: '경기 시작' })) return;
    await api('POST', `/api/coach/callouts/${b.dataset.approve}`, { approve: true }); toast('승인했습니다. 경기가 치러졌습니다.'); route();
  })));
  document.querySelectorAll('[data-reject]').forEach((b) => (b.onclick = () => act(async () => {
    const note = await ask('이 콜아웃을 반려할까요?', { ok: '반려', input: '반려 사유 (선택)' });
    if (note === null) return;
    await api('POST', `/api/coach/callouts/${b.dataset.reject}`, { approve: false, note }); route();
  })));
}
