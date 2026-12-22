// 회원 콜아웃 탭: 받은/보낸 콜아웃 · 상대 지목 · 지난 콜아웃
import { esc, svg, ago, avatar, record, toast, vibrate, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { route } from '../../core/router.js';
import { memberTab } from '../../core/tabs.js';
import { statusBadge as st } from './status.js';
import { tierMark, verdict } from '../fighter/components.js';

memberTab({
  id: 'callout', order: 20, label: '콜아웃',
  icon: svg('<path d="M3 10v4h3l7 4V6L6 10H3z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/>'),
  dot: ({ me }) => me.pendingForMe,
  load: async () => {
    const [members, callouts] = await Promise.all([api('GET', '/api/members'), api('GET', '/api/callouts')]);
    return { members, callouts };
  },
  view: ({ me, members, callouts }) => calloutView(me, members, callouts),
  bind: () => { bindCalloutActions(); bindSearch(); },
});

// 콜아웃을 보낼 수 없는 이유 (보낼 수 있으면 null). 서버 callouts/routes.js 의 검사와 같은 조건 — 한마디까지 쓰고 나서 막히지 않게
// me = /api/me 응답, callouts = 내 콜아웃 목록
export function calloutBlock(me, o, callouts) {
  const wait = callouts.find((c) => c.status === 'pending_coach' && (c.opponentId === o.id || c.challengerId === o.id));
  if (wait) return wait.challengerId === o.id ? '도전 받음 · 승인 대기' : '보냄 · 승인 대기';
  if (!me.skills.length) return '내 기술 없음';
  return o.skillCount ? null : '상대 기술 없음';
}

let query = ''; // 상대 검색어 (다시 그려도 유지)
function bindSearch() {
  const input = document.getElementById('coq');
  if (!input) return;
  const apply = () => {
    const q = query.trim();
    let shown = 0;
    document.querySelectorAll('[data-find]').forEach((el) => { const hit = el.dataset.find.includes(q); el.classList.toggle('hidden', !hit); if (hit) shown++; });
    document.getElementById('coNone').classList.toggle('hidden', shown > 0);
  };
  input.oninput = () => { query = input.value; apply(); };
  apply();
}

function calloutView(me, members, callouts) {
  const myId = me.member.id;
  const open = (c) => c.status === 'pending_coach';
  const incoming = callouts.filter((c) => c.opponentId === myId && open(c));
  const outgoing = callouts.filter((c) => c.challengerId === myId && open(c));
  const past = callouts.filter((c) => !open(c)).slice(0, 10);
  // 실력이 비슷한 상대부터 (전투력 차이가 작은 순)
  const myPower = me.member.power;
  const others = members.filter((x) => x.id !== myId).sort((a, b) => Math.abs(a.power - myPower) - Math.abs(b.power - myPower));
  const diffTag = (o) => {
    const v = verdict(o, me.member);
    return `<span class="badge ${v.cls === 'even' ? 'solid' : ''}">${v.label} ${v.diff > 0 ? '+' : ''}${v.diff}</span>`;
  };
  return `
    <div class="steps"><b>콜아웃</b><i>→</i>코치 승인<i>→</i>자동 경기</div>
    ${incoming.length ? `<div class="section-title">받은 콜아웃 <span class="muted">${incoming.length}건</span></div>` : ''}
    ${incoming.map((c) => `
      <div class="card">
        <div class="row"><div class="grow"><b>${esc(c.challenger)}</b> <span class="muted">님의 도전!</span></div>${st(c)}</div>
        ${c.message ? `<div style="margin-top:6px">“${esc(c.message)}”</div>` : ''}
        <div class="row" style="margin-top:10px"><span class="muted small grow">코치가 승인하면 바로 경기가 치러져요.</span><button class="btn sm" data-go="#/fighter/${c.challengerId}">분석</button></div>
      </div>`).join('')}

    ${outgoing.length ? `<div class="section-title">보낸 콜아웃 <span class="muted">승인 대기</span></div>` : ''}
    ${outgoing.map((c) => `
      <div class="card"><div class="row"><div class="grow">→ <b>${esc(c.opponent)}</b></div>${st(c)}</div>
        ${c.message ? `<div class="muted small" style="margin-top:4px">“${esc(c.message)}”</div>` : ''}
        <div class="row" style="margin-top:8px"><span class="muted small grow">${ago(c.createdAt)}</span><button class="btn sm ghost" data-cancel="${c.id}">취소</button></div>
      </div>`).join('')}

    <div class="section-title">상대 지목하기</div>
    ${me.skills.length ? '' : '<div class="card small" style="margin-bottom:8px">배운 기술이 있어야 콜아웃할 수 있어요. 코치에게 기술 등록을 받으세요.</div>'}
    ${others.length ? `<label class="lsearch" style="margin-bottom:8px">${svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>')}
      <input id="coq" type="search" placeholder="이름 검색" aria-label="상대 검색" autocomplete="off" value="${esc(query)}" /></label>
      <div class="card empty hidden" id="coNone">그 이름의 회원이 없어요.</div>` : ''}
    ${others.length ? others.map((o) => { const block = calloutBlock(me, o, callouts); return `
      <div class="list-item" data-find="${esc(o.name)}">
        <div data-go="#/fighter/${o.id}" style="cursor:pointer">${avatar(o)}</div>
        <div class="grow" style="min-width:0;cursor:pointer" data-go="#/fighter/${o.id}"><div class="ellipsis" style="font-weight:800">${esc(o.name)}${tierMark(o)}</div>
          <div class="muted small">전투력 <b class="px" style="color:var(--ink)">${o.power}</b> · ${record(o)} · 기술 ${o.skillCount}</div>
          <div style="margin-top:4px">${diffTag(o)}</div></div>
        ${block ? `<span class="badge">${block.split(' · ')[0]}</span>`
          : `<button class="btn sm outline" data-callout="${o.id}" data-name="${esc(o.name)}">콜아웃</button>`}
      </div>`; }).join('') : '<div class="card empty">다른 회원이 아직 없어요.</div>'}

    ${past.length ? `<div class="section-title">지난 콜아웃</div>${past.map((c) => `
      <div class="list-item small"><div class="grow ellipsis">${esc(c.challenger)} → ${esc(c.opponent)}${c.coachNote ? ` <span class="muted">(${esc(c.coachNote)})</span>` : ''}</div>${st(c)}
      ${c.fightId ? `<button class="btn sm" data-go="#/fight/${c.fightId}">중계</button>` : ''}</div>`).join('')}` : ''}`;
}

export function bindCalloutActions() { // 선수 분석 화면의 콜아웃 버튼도 같이 씀
  document.querySelectorAll('[data-callout]').forEach((b) => (b.onclick = () => {
    openModal(`
      <h3>${esc(b.dataset.name)} 님에게 콜아웃</h3>
      <div class="muted small" style="margin-bottom:10px">코치가 승인하는 순간 바로 경기가 치러집니다. 그 전에 전략을 챙기세요!</div>
      <input id="msg" maxlength="80" placeholder="한마디 (선택) 예: 금요일 스파링 빚 갚으러 간다" />
      <div class="row" style="margin-top:12px"><button class="btn grow" id="cancel">닫기</button><button class="btn primary grow" id="send">도전장 보내기</button></div>`,
    (el) => {
      el.querySelector('#cancel').onclick = closeModal;
      el.querySelector('#send').onclick = () => act(async () => {
        await api('POST', '/api/callouts', { opponentId: b.dataset.callout, message: el.querySelector('#msg').value });
        closeModal(); toast('도전장을 보냈습니다! 코치 승인을 기다려주세요.'); vibrate(40); route();
      });
    });
  }));
  document.querySelectorAll('[data-cancel]').forEach((b) => (b.onclick = () => act(async () => {
    await api('POST', `/api/callouts/${b.dataset.cancel}/cancel`); route();
  })));
}
