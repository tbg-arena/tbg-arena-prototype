// 코치: 회원의 대회 트로피 등록 · 수정 · 삭제 (회원 관리 카드의 '트로피' 버튼)
// 등록한 트로피는 회원 마이룸 진열장에 놓인다. 등록하면 서버가 '생체 출전' 메달도 켠다
import { ask, esc, toast, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';

const PLACES = [[1, '우승'], [2, '준우승'], [3, '3위'], [0, '출전']];
const placeLabel = (p) => PLACES.find(([v]) => v === p)?.[1] || '출전';
const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

export const trophyButton = (m) => `<button class="btn sm" data-trophies="${m.id}">트로피${m.trophies?.length ? ` ${m.trophies.length}` : ''}</button>`;

export function bindTrophyAdmin(members, onChange) {
  document.querySelectorAll('[data-trophies]').forEach((b) => (b.onclick = (e) => {
    e.preventDefault();
    const m = members.find((x) => x.id === b.dataset.trophies);
    if (m) openTrophies(m, m.trophies || [], onChange);
  }));
}

function trophyList(list) {
  if (!list.length) return '<div class="card empty" style="margin:0">아직 등록한 대회가 없어요.</div>';
  return list.slice().sort((a, b) => b.date.localeCompare(a.date)).map((t) => `
    <div class="trophy-row">
      <span class="trophy-place p${t.place}">${placeLabel(t.place)}</span>
      <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(t.name)}</b>
        <span class="muted small">${t.date}${t.division ? ` · ${esc(t.division)}` : ''}</span></div>
      <button class="btn sm" data-tedit="${t.id}">수정</button>
      <button class="btn sm ghost" data-tdel="${t.id}" aria-label="${esc(t.name)} 삭제">✕</button>
    </div>`).join('');
}

function trophyForm(t = {}) {
  const place = t.place ?? 1;
  return `<div class="stack">
    <div><label class="field" for="t-name">대회 이름</label><input id="t-name" maxlength="40" value="${esc(t.name || '')}" placeholder="예) 2026 서울시장배 생활체육 복싱" /></div>
    <div class="row" style="gap:8px;align-items:flex-end">
      <div class="grow"><label class="field" for="t-date">날짜</label><input id="t-date" type="date" value="${t.date || todayKST()}" max="${todayKST()}" /></div>
      <div class="grow"><label class="field" for="t-div">체급 · 부문 (선택)</label><input id="t-div" maxlength="20" value="${esc(t.division || '')}" placeholder="예) -63kg" /></div>
    </div>
    <div><label class="field">결과</label><div class="seg four" id="t-place">${PLACES.map(([v, l]) => `<button type="button" data-p="${v}" class="${v === place ? 'on' : ''}">${l}</button>`).join('')}</div></div>
  </div>`;
}

function openTrophies(m, list, onChange) {
  openModal(`<h3>${esc(m.name)} · 대회 트로피</h3>
    <div class="muted small" style="margin-bottom:10px">등록한 대회는 회원 마이룸 진열장에 트로피로 놓여요.</div>
    <div class="trophy-list">${trophyList(list)}</div>
    <div class="row" style="margin-top:14px"><button class="btn grow" id="x">닫기</button><button class="btn primary grow" id="add">＋ 대회 등록</button></div>`, (el) => {
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#add').onclick = () => editTrophy(m, list, null, onChange);
    el.querySelectorAll('[data-tedit]').forEach((b) => (b.onclick = () => editTrophy(m, list, list.find((t) => t.id === b.dataset.tedit), onChange)));
    el.querySelectorAll('[data-tdel]').forEach((b) => (b.onclick = () => act(async () => {
      const t = list.find((x) => x.id === b.dataset.tdel);
      if (!await ask(`'${t.name}' 트로피를 지울까요?`, { ok: '삭제', danger: true })) return;
      const r = await api('DELETE', `/api/coach/members/${m.id}/trophies/${t.id}`);
      toast('트로피를 지웠어요.'); await onChange?.(); openTrophies(m, r.trophies, onChange);
    })));
  });
}

function editTrophy(m, list, t, onChange) {
  openModal(`<h3>${t ? '대회 기록 수정' : '대회 등록'} · ${esc(m.name)}</h3>${trophyForm(t || {})}
    <div class="row" style="margin-top:14px"><button class="btn grow" id="x">돌아가기</button><button class="btn primary grow" id="ok">${t ? '저장' : '등록'}</button></div>`, (el) => {
    el.querySelectorAll('#t-place button').forEach((b) => (b.onclick = () => el.querySelectorAll('#t-place button').forEach((x) => x.classList.toggle('on', x === b))));
    el.querySelector('#x').onclick = () => openTrophies(m, list, onChange);
    el.querySelector('#ok').onclick = () => act(async () => {
      const body = {
        name: el.querySelector('#t-name').value, date: el.querySelector('#t-date').value, division: el.querySelector('#t-div').value,
        place: Number(el.querySelector('#t-place button.on')?.dataset.p ?? 0),
      };
      const r = t ? await api('PUT', `/api/coach/members/${m.id}/trophies/${t.id}`, body) : await api('POST', `/api/coach/members/${m.id}/trophies`, body);
      toast(t ? '저장했어요.' : '트로피를 등록했어요. 회원 마이룸에 놓였어요.'); await onChange?.(); openTrophies(m, r.trophies, onChange);
    });
  });
}
