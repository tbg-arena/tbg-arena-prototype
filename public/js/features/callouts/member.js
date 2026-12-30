// 회원 콜아웃 탭: 받은/보낸 콜아웃 · 상대 지목 · 지난 콜아웃
import { ask, esc, svg, pixIcon, ago, avatar, record, toast, vibrate, openModal, closeModal } from '../../core/ui.js';
import { state } from '../../core/state.js';
import { api, act } from '../../core/api.js';
import { route, go } from '../../core/router.js';
import { memberTab } from '../../core/tabs.js';
import { statusBadge as st } from './status.js';
import { tierMark, verdict } from '../fighter/components.js';
import { bandView, mountBand } from '../fighter/bands.js';
import { mountFightFinisher } from '../fighter/finisher.js';
import { todayKST } from '../attendance/calendar.js';

memberTab({
  id: 'callout', order: 20, label: '콜아웃',
  icon: pixIcon(['.......##...', '.....####..#', '..#######.#.', '.########...', '.########.##', '.########...', '..#######.#.', '...######..#', '...##..##...', '...###......']),
  dot: ({ me }) => me.pendingForMe,
  load: async () => {
    const [members, callouts] = await Promise.all([api('GET', '/api/members'), api('GET', '/api/callouts')]);
    return { members, callouts };
  },
  view: ({ me, members, callouts }) => calloutView(me, members, callouts),
  bind: ({ me, members, callouts }) => { bindCalloutActions(); bindSearch(); mountBand('callout', [me.member, bandFoe(me, members, callouts)]); },
});

// 콜아웃을 보낼 수 없는 이유 (보낼 수 있으면 null). 서버 callouts/routes.js 의 검사와 같은 조건 — 한마디까지 쓰고 나서 막히지 않게
// me = /api/me 응답, callouts = 내 콜아웃 목록
export function calloutBlock(me, o, callouts) {
  const between = callouts.filter((c) => c.opponentId === o.id || c.challengerId === o.id);
  const wait = between.find((c) => c.status === 'pending_opponent');
  if (between.some((c) => c.status === 'playing')) return '경기 준비 · 상대가 싸울 차례';
  if (wait) return wait.challengerId === o.id ? '도전 받음 · 콜아웃 탭에서 답하기' : '보냄 · 수락 대기';
  if (between.some((c) => c.status !== 'cancelled' && todayKST(c.createdAt) === todayKST())) return '내일 다시 · 하루 한 번';
  if (!o.hasNick) return '닉네임 정하기 전';
  if (!me.skills.length) return '내 기술 없음';
  return o.skillCount ? null : '상대 기술 없음';
}

// 받은 도전장에 답하는 버튼. 동작은 bindCalloutActions. 홈은 창을 여는 '답하기' 하나만 (창 안에 거절 · 수락), 콜아웃 탭은 거절 · 수락 둘 다
export const answerButton = (c, cls, text = '답하기') => `<button class="btn sm ${cls}" data-accept="${c.id}" data-name="${esc(c.challenger)}" data-msg="${esc(c.message)}" data-foe="${c.challengerId}" ${c.ready ? 'data-ready="1"' : ''}>${text}</button>`;
const answerButtons = (c, cls = '') => `<button class="btn sm ${cls}" data-decline="${c.id}" data-name="${esc(c.challenger)}">거절</button>${answerButton(c, `primary ${cls}`, '수락')}`;

// 그림 띠의 홍코너: 나에게 도전한 회원, 없으면 전투력이 가장 비슷한 회원
const byPower = (me, members) => members.filter((x) => x.id !== me.member.id).sort((a, b) => Math.abs(a.power - me.member.power) - Math.abs(b.power - me.member.power));
function bandFoe(me, members, callouts) {
  const c = callouts.find((x) => x.opponentId === me.member.id && x.status === 'pending_opponent');
  return members.find((x) => x.id === c?.challengerId) || byPower(me, members)[0];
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
  const open = (c) => c.status === 'pending_opponent';
  const incoming = callouts.filter((c) => c.opponentId === myId && open(c));
  const outgoing = callouts.filter((c) => c.challengerId === myId && open(c)), toPlay = callouts.filter((c) => c.opponentId === myId && c.status === 'playing');
  const past = callouts.filter((c) => !open(c) && !toPlay.includes(c)).slice(0, 10);
  // 실력이 비슷한 상대부터 (전투력 차이가 작은 순)
  const others = byPower(me, members);
  const diffTag = (o) => {
    const v = verdict(o, me.member);
    return `<span class="${v.cls}">${v.label}</span>`;
  };
  return `
    ${bandView()}
    ${toPlay.map((c) => `<div class="card row"><div class="grow"><b>${esc(c.challenger)}</b> <span class="muted">님과의 경기</span><div class="muted small">15분 안에 시작하지 않으면 자동 경기로 치러져요</div></div><button class="btn sm primary" data-go="#/play/${c.id}">싸우기</button></div>`).join('')}
    ${incoming.length ? `<div class="section-title">받은 콜아웃 <span class="muted">${incoming.length}건</span></div>` : ''}
    ${incoming.map((c) => `
      <div class="card">
        <div><b>${esc(c.challenger)}</b> <span class="muted">님의 도전!</span></div>
        ${c.message ? `<div style="margin-top:6px">“${esc(c.message)}”</div>` : ''}
        <div class="row" style="margin-top:10px"><button class="btn sm" data-go="#/fighter/${c.challengerId}">분석</button>${answerButtons(c, 'grow')}</div>
      </div>`).join('')}

    ${outgoing.length ? `<div class="section-title">보낸 콜아웃 <span class="muted">수락 대기</span></div>` : ''}
    ${outgoing.map((c) => `
      <div class="card"><div class="row"><div class="grow">→ <b>${esc(c.opponent)}</b></div>${st(c)}</div>
        ${c.message ? `<div class="muted small" style="margin-top:4px">“${esc(c.message)}”</div>` : ''}
        <div class="row" style="margin-top:8px"><span class="muted small grow">${ago(c.createdAt)}</span><button class="btn sm ghost" data-cancel="${c.id}">취소</button></div>
      </div>`).join('')}

    <div class="section-title">상대 지목하기</div>
    ${me.skills.length ? '' : '<div class="card small" style="margin-bottom:8px">배운 기술이 있어야 콜아웃할 수 있어요. 코치에게 기술 등록을 받으세요.</div>'}
    ${others.length ? `<label class="lsearch" style="margin-bottom:8px">${svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>')}
      <input id="coq" type="search" placeholder="닉네임 검색" aria-label="상대 검색" autocomplete="off" value="${esc(query)}" /></label>
      <div class="card empty hidden" id="coNone">그 닉네임의 회원이 없어요.</div>` : ''}
    ${others.length ? others.map((o) => { const block = calloutBlock(me, o, callouts); return `
      <div class="list-item" data-find="${esc(o.name)}">
        <div data-go="#/fighter/${o.id}" style="cursor:pointer">${avatar(o)}</div>
        <div class="grow" style="min-width:0;cursor:pointer" data-go="#/fighter/${o.id}"><div class="lname ellipsis">${esc(o.name)}${tierMark(o)}</div>
          <div class="muted small">${record(o)}</div></div>
        <div class="pow"><b class="px">${o.power}</b>${diffTag(o)}</div>
        ${block ? `<span class="badge">${block.split(' · ')[0]}</span>`
          : `<button class="btn sm outline" data-callout="${o.id}" data-name="${esc(o.name)}">콜아웃</button>`}
      </div>`; }).join('') : '<div class="card empty">닉네임을 정한 회원이 아직 없어요.</div>'}

    ${past.length ? `<div class="section-title">지난 콜아웃</div>${past.map((c) => `
      <div class="list-item small"><div class="grow ellipsis">${esc(c.challenger)} → ${esc(c.opponent)}${c.coachNote ? ` <span class="muted">(${esc(c.coachNote)})</span>` : ''}</div>${st(c)}
      ${c.fightId ? `<button class="btn sm" data-go="#/fight/${c.fightId}">중계</button>` : ''}</div>`).join('')}` : ''}`;
}

let resume = null; // 상대 분석을 보러 간 사이의 수락 창 { id, pick }
const decline = (id, name) => act(async () => {
  if (!await ask(`${name} 님의 도전을 거절할까요?\n오늘은 서로 다시 도전할 수 없어요.`, { ok: '거절' })) return;
  await api('POST', `/api/callouts/${id}/respond`, { accept: false }); closeModal(); toast('도전을 거절했습니다.'); route();
});
// 받은 도전장에 답하는 창: 이번 경기 필살기 고르기 + 상대 분석 · 거절 · 수락. b = 수락 버튼 (answerButtons)
function openAnswer(b, pick = {}) {
  const { accept: id, name, msg, ready, foe } = b.dataset;
  openModal(`
      <div class="row" style="margin-bottom:12px"><h3 class="grow" style="margin:0">${esc(name)} 님의 도전</h3><button class="notice-x" id="x" aria-label="닫기">✕</button></div>
      ${msg ? `<div class="compose-hide" style="margin:0 0 12px">“${esc(msg)}”</div>` : ''}
      ${ready ? `<div class="foe-ready compose-hide"><b>${esc(name)} 님은 필살기 준비 완료</b><span class="small">무엇인지는 경기에서 드러나요</span></div>` : ''}
      <button class="btn sm block compose-hide" id="scout" style="margin-bottom:14px">상대 분석 보기</button>
      <div id="fin"></div>
      <div class="muted small compose-hide" style="margin-top:12px">수락하면 내가 직접 싸워요. 상대는 실력대로 움직이는 엔진이 대신 싸워요.</div>
      <div class="row sheet-act"><button class="btn grow" id="no">거절</button><button class="btn primary grow" id="ok">수락하고 경기</button></div>`,
  (el) => {
    const fin = mountFightFinisher(el.querySelector('#fin'), state.me, pick);
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#scout').onclick = () => { resume = { id, pick }; go(`#/fighter/${foe}`); };
    el.querySelector('#no').onclick = () => decline(id, name);
    el.querySelector('#ok').onclick = () => act(async () => {
      const c = await api('POST', `/api/callouts/${id}/respond`, { accept: true, ...fin() }); vibrate(40);
      go(`#/play/${c.id}`); // 도전받은 사람이 직접 싸운다 (features/fights/play.js)
    });
  });
}

export function bindCalloutActions() { // 선수 분석 화면의 콜아웃 버튼 · 홈 도전장 칸도 같이 씀
  document.querySelectorAll('[data-callout]').forEach((b) => (b.onclick = () => {
    openModal(`
      <h3>${esc(b.dataset.name)} 님에게 콜아웃</h3>
      <div class="muted small compose-hide" style="margin-bottom:10px">상대가 수락하면 상대는 직접, 나는 실력대로 엔진이 대신 싸워요. 같은 상대와는 하루 한 번이에요.</div>
      <div class="compose-hide"><label class="field" for="msg">한마디 (선택)</label>
      <input id="msg" maxlength="80" placeholder="예: 금요일 스파링 빚 갚으러 간다" style="margin-bottom:14px" /></div>
      <div id="fin"></div>
      <div class="row sheet-act"><button class="btn grow" id="cancel">닫기</button><button class="btn primary grow" id="send">도전장 보내기</button></div>`,
    (el) => {
      const fin = mountFightFinisher(el.querySelector('#fin'), state.me);
      el.querySelector('#cancel').onclick = closeModal;
      el.querySelector('#send').onclick = () => act(async () => {
        await api('POST', '/api/callouts', { opponentId: b.dataset.callout, message: el.querySelector('#msg').value, ...fin() });
        closeModal(); toast('도전장을 보냈습니다! 상대의 수락을 기다려주세요.'); vibrate(40); route();
      });
    });
  }));
  document.querySelectorAll('[data-accept]').forEach((b) => (b.onclick = () => openAnswer(b)));
  document.querySelectorAll('[data-decline]').forEach((b) => (b.onclick = () => decline(b.dataset.decline, b.dataset.name)));
  // 상대 분석을 보고 돌아왔으면 보던 수락 창을 짜던 콤보 그대로 다시 연다 (선수 분석 화면엔 그 도전장 버튼이 없어서 거기선 안 열림)
  const back = resume && document.querySelector(`[data-accept="${resume.id}"]`);
  if (back) { const { pick } = resume; resume = null; openAnswer(back, pick); }
  document.querySelectorAll('[data-cancel]').forEach((b) => (b.onclick = () => act(async () => {
    await api('POST', `/api/callouts/${b.dataset.cancel}/cancel`); route();
  })));
}
