// 공지 (회원 · 코치 공용)
//   위쪽 오른쪽 종 아이콘 → 공지 목록 #/notices → 누르면 상세 #/notices/<id>. 회원은 안 읽은 공지 수가 종 위에 뜬다
//   회원이 앱에 들어오면(로그인 직후 · 앱을 새로 열 때) 팝업 공지를 하나씩 띄운다: [다시 보지 않기] · [닫기] · ✕
//     닫기 · ✕ = 이번만 닫음 (다음에 들어오면 또 뜸) / 다시 보지 않기 = 이 공지는 다시 팝업으로 안 뜸 (목록에선 그대로)
//   코치는 같은 화면에서 쓰기 · 고치기 · 지우기: 팝업으로 띄우기 · 맨 위 고정 · 게시 기간(datefield.js — 숫자로 쓰거나 달력)
//   서버: lib/notices
import { state } from '../../core/state.js';
import { $app, esc, svg, toast, openModal, closeModal, ask } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { addPage, go } from '../../core/router.js';
import { addTopButton } from '../../core/tabs.js';
import { rangeFields, bindRangeFields } from './datefield.js';

const BELL = svg('<path d="M6 16v-5a6 6 0 0112 0v5l2 3H4z"/><path d="M10 21h4"/>');
const PIN = svg('<path d="M9 3h6l-1 6 4 3v2H6v-2l4-3z"/><path d="M12 14v7"/>');
const STATUS = { scheduled: '예약', ended: '종료' };

// ── 위쪽 종 아이콘 (회원: 안 읽은 공지 수)
addTopButton({
  order: 10,
  html: (role, d) => {
    const n = role === 'member' ? d.me?.member?.noticeUnread || 0 : 0;
    return `<button class="top-icon" data-go="#/notices" aria-label="공지${n ? ` · 안 읽은 공지 ${n}개` : ''}">${BELL}${n ? `<span class="top-dot px">${n > 9 ? '9+' : n}</span>` : ''}</button>`;
  },
});
// 지금 화면의 종 숫자만 바꿈 (읽은 바로 다음)
function setBell(n) {
  const b = document.querySelector('.top-icon');
  if (!b) return;
  b.querySelector('.top-dot')?.remove();
  if (n > 0) b.insertAdjacentHTML('beforeend', `<span class="top-dot px">${n > 9 ? '9+' : n}</span>`);
  b.setAttribute('aria-label', `공지${n ? ` · 안 읽은 공지 ${n}개` : ''}`);
}

// ── 글 모양: 줄바꿈 그대로, 주소(http · https)는 눌러서 열리게
const linkify = (s) => esc(s).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
const kday = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '.');
const period = (n) => (n.start || n.end ? `${n.start ? n.start.replace(/-/g, '.') : '바로'} ~ ${n.end ? n.end.replace(/-/g, '.') : '계속'}` : '');
const markRead = (ids) => api('POST', '/api/notices/read', { ids }).catch(() => {});

// ── 들어올 때 팝업 공지 (fighter/home.js 가 홈을 그린 뒤 부른다). 한 번 들어올 때 한 번만, 다 보면 onDone
let entryDone = false;
export const resetEntryNotices = () => { entryDone = false; }; // 다시 로그인했을 때
export async function openEntryNotices(onDone) {
  if (entryDone || state.role !== 'member') return onDone?.();
  entryDone = true;
  let list;
  try { ({ notices: list } = await api('GET', '/api/notices')); } catch { return onDone?.(); }
  const queue = list.filter((n) => n.showPopup);
  if (!queue.length) return onDone?.();
  markRead(queue.map((n) => n.id)); // 팝업으로 봤으면 읽음
  setBell(list.filter((n) => !n.read && !n.showPopup).length); // 종 숫자도 바로 (다음 새로고침을 기다리지 않게)
  const show = (i) => {
    if (i >= queue.length) { closeModal(); return onDone?.(); }
    const n = queue[i];
    openModal(`<div class="notice-pop">
        <div class="row notice-pop-head"><span class="px notice-tag">NOTICE${queue.length > 1 ? ` ${i + 1}/${queue.length}` : ''}</span><span class="grow"></span>
          <button class="notice-x" id="nX" aria-label="닫기">✕</button></div>
        <h3>${esc(n.title)}</h3>
        <div class="muted small">${kday(n.createdAt)}</div>
        <div class="notice-body">${linkify(n.body)}</div>
        <div class="row" style="margin-top:16px"><button class="btn grow" id="nHide">다시 보지 않기</button><button class="btn primary grow" id="nClose">${i + 1 < queue.length ? '다음' : '닫기'}</button></div>
      </div>`, (el) => {
      const next = () => show(i + 1);
      el.querySelector('#nX').onclick = next;
      el.querySelector('#nClose').onclick = next;
      el.querySelector('#nHide').onclick = () => { api('POST', `/api/notices/${n.id}/hide`).catch(() => {}); toast('이 공지는 다시 띄우지 않을게요. 공지 목록에선 볼 수 있어요.'); next(); };
    });
  };
  show(0);
}

// ── 공지 화면: #/notices = 목록, #/notices/<id> = 상세
addPage('notices', renderNotices, { needsId: false });
let fromList = false; // 목록에서 눌러 들어온 상세 → 돌아가기 = 뒤로 가기 (목록 위치 그대로)

async function renderNotices(id) {
  const seq = state.seq, coach = state.role === 'coach';
  let list;
  try { ({ notices: list } = await api('GET', '/api/notices')); }
  catch (e) { toast(e.message, true); return go('#/'); }
  if (seq !== state.seq) return;
  state.tab = 'notices';
  if (!id) return listPage(list, coach);
  const n = list.find((x) => x.id === id);
  if (!n) { toast('지워졌거나 아직 볼 수 없는 공지예요.', true); return go('#/notices'); }
  detailPage(n, list, coach);
}

const shell = (inner, back) => `
  <div class="topbar"><span style="width:60px"></span><div class="muted small">공지</div><span style="width:60px"></span></div>
  <div class="page no-tabs notice-page">${inner}</div>
  <div class="backbar"><button class="btn block" id="back">${back}</button></div>`;

// 목록: 한 줄씩 — 고정 · 안 읽음(빨간 점 + 글자) · 제목 · 날짜. 코치는 팝업 · 예약 · 종료 표시
function listPage(list, coach) {
  const unread = coach ? 0 : list.filter((n) => !n.read).length;
  $app.innerHTML = shell(`
    ${coach ? `<button class="btn primary block" id="nWrite">＋ 공지 쓰기</button>
      <div class="muted small" style="margin:8px 2px 0">회원 앱 위쪽 종 아이콘에서 보이고, '팝업'을 켠 공지는 회원이 앱에 들어올 때 바로 떠요.</div>` : ''}
    <div class="notice-head"><b>전체 <span class="px">${list.length}</span></b>${unread ? `<span class="notice-unread-count">안 읽음 <b class="px">${unread}</b></span>` : ''}</div>
    ${list.length ? `<div class="notice-list">${list.map((n) => row(n, coach)).join('')}</div>`
      : `<div class="card empty">${coach ? '아직 쓴 공지가 없어요. 휴관 · 이벤트 · 대회 소식을 회원에게 알려 보세요.' : '아직 공지가 없어요.'}</div>`}`, '← 돌아가기');
  document.getElementById('back').onclick = () => (history.length > 1 ? history.back() : go('#/'));
  document.getElementById('nWrite')?.addEventListener('click', () => editNotice(null));
  document.querySelectorAll('[data-nid]').forEach((b) => (b.onclick = () => { fromList = true; go(`#/notices/${b.dataset.nid}`); }));
  window.scrollTo(0, 0);
}
function row(n, coach) {
  const unread = !coach && !n.read;
  const tags = [
    n.pinned ? `<span class="ntag pin">${PIN}고정</span>` : '',
    coach && n.popup ? '<span class="ntag">팝업</span>' : '',
    coach && STATUS[n.status] ? `<span class="ntag ${n.status}">${STATUS[n.status]}</span>` : '',
  ].join('');
  return `<button class="notice-row ${n.pinned ? 'pinned' : ''} ${unread ? 'unread' : ''} ${n.status === 'ended' ? 'ended' : ''}" data-nid="${n.id}">
      <span class="notice-mark" aria-hidden="true"></span>
      <span class="grow">
        ${tags ? `<span class="notice-tags">${tags}</span>` : ''}
        <span class="notice-title">${esc(n.title)}</span>
        <span class="notice-meta">${kday(n.createdAt)}${n.updatedAt > n.createdAt ? ' · 수정됨' : ''}${coach && period(n) ? ` · 게시 ${period(n)}` : ''}${unread ? '<span class="unread-tag">안 읽음</span>' : ''}</span>
      </span>
      <span class="chev" aria-hidden="true">›</span>
    </button>`;
}

// 상세: 제목 · 날짜 · 본문. 회원이 열면 읽음, 코치는 아래에 게시 정보 · 수정 · 삭제
function detailPage(n, list, coach) {
  const i = list.indexOf(n), prev = list[i - 1], next = list[i + 1];
  $app.innerHTML = shell(`
    <article class="notice-detail">
      ${n.pinned || (coach && (n.popup || STATUS[n.status])) ? `<div class="notice-tags">${n.pinned ? `<span class="ntag pin">${PIN}고정</span>` : ''}${coach && n.popup ? '<span class="ntag">팝업</span>' : ''}${coach && STATUS[n.status] ? `<span class="ntag ${n.status}">${STATUS[n.status]}</span>` : ''}</div>` : ''}
      <h2>${esc(n.title)}</h2>
      <div class="notice-meta">TBG 코치 · ${kday(n.createdAt)}${n.updatedAt > n.createdAt ? (kday(n.updatedAt) === kday(n.createdAt) ? ' · 수정됨' : ` · ${kday(n.updatedAt)} 수정`) : ''}</div>
      <div class="notice-body">${linkify(n.body)}</div>
    </article>
    ${coach ? `<div class="card notice-info">
        <div><span class="muted">게시 기간</span><b>${period(n) || '바로 · 계속'}</b></div>
        <div><span class="muted">들어올 때 팝업</span><b>${n.popup ? '켜짐' : '꺼짐'}</b></div>
        <div class="row" style="margin-top:12px"><button class="btn grow" id="nEdit">수정</button><button class="btn ghost grow" id="nDel">삭제</button></div>
      </div>` : ''}
    <nav class="notice-nav">
      ${prev ? `<button data-go-n="${prev.id}"><span class="muted small">이전 글</span><span class="ellipsis">${esc(prev.title)}</span></button>` : ''}
      ${next ? `<button data-go-n="${next.id}"><span class="muted small">다음 글</span><span class="ellipsis">${esc(next.title)}</span></button>` : ''}
    </nav>`, '← 목록');
  document.getElementById('back').onclick = () => { if (fromList) { fromList = false; history.back(); } else go('#/notices'); };
  document.querySelectorAll('[data-go-n]').forEach((b) => (b.onclick = () => { location.replace(`#/notices/${b.dataset.goN}`); }));
  if (!coach && !n.read) markRead([n.id]); // 열어 보면 읽음 (종 숫자는 다음 화면에서 줄어듦)
  if (coach) {
    document.getElementById('nEdit').onclick = () => editNotice(n);
    document.getElementById('nDel').onclick = () => act(async () => {
      if (!(await ask(`'${n.title}' 공지를 지울까요? 회원 앱에서도 사라져요.`, { ok: '지우기' }))) return;
      await api('DELETE', `/api/coach/notices/${n.id}`);
      toast('공지를 지웠어요.'); fromList = false; location.replace('#/notices');
    });
  }
  window.scrollTo(0, 0);
}

// 창을 닫은 다음 할 일: 창을 닫을 때 쌓아 둔 방문 기록을 '뒤로' 치우는데(core/ui.js), 그게 끝난 뒤에 화면을 옮겨야
// 옮긴 화면이 그 '뒤로'에 밀려 되돌아가지 않는다
function closeThen(fn) {
  const waits = history.state?.modal;
  closeModal();
  if (!waits) return fn();
  let done = false;
  const run = () => { if (!done) { done = true; fn(); } };
  window.addEventListener('popstate', () => setTimeout(run, 0), { once: true });
  setTimeout(run, 400); // 혹시 '뒤로'가 안 일어나도
}

// ── 코치: 쓰기 · 고치기 (저장하면 그 공지 상세로)
function editNotice(n) {
  const v = n || { title: '', body: '', popup: true, pinned: false, start: '', end: '' };
  openModal(`<h3>${n ? '공지 고치기' : '공지 쓰기'}</h3>
    <div class="stack notice-form">
      <div><label class="field" for="nt">제목</label><input id="nt" maxlength="60" value="${esc(v.title)}" placeholder="예) 12월 31일 휴관 안내" /></div>
      <div><div class="row"><label class="field grow" for="nb">내용</label><span class="field muted" id="nbCount"></span></div>
        <textarea id="nb" rows="8" maxlength="2000" placeholder="회원에게 알릴 내용을 적어 주세요. 주소(https://…)는 눌러서 열려요.">${esc(v.body)}</textarea></div>
      <div class="notice-opts">
        <label class="row switch-row"><span class="grow"><b>들어올 때 팝업으로 띄우기</b><span class="muted small">회원이 '다시 보지 않기'를 누르기 전까지 앱에 들어올 때마다 떠요</span></span>
          <input type="checkbox" class="switch" role="switch" id="np" ${v.popup ? 'checked' : ''} /></label>
        <label class="row switch-row"><span class="grow"><b>목록 맨 위에 고정</b><span class="muted small">중요한 공지를 늘 맨 위에</span></span>
          <input type="checkbox" class="switch" role="switch" id="npin" ${v.pinned ? 'checked' : ''} /></label>
      </div>
      <div><label class="field">게시 기간</label><div class="muted small" style="margin:-2px 0 8px">비우면 바로 올리고 계속 보여요. 숫자로 적거나(20261231) 달력에서 골라요.</div>${rangeFields(v.start, v.end)}</div>
    </div>
    <div class="row" style="margin-top:16px"><button class="btn grow" id="x">취소</button><button class="btn primary grow" id="ok">${n ? '저장' : '올리기'}</button></div>`, (el) => {
    const nb = el.querySelector('#nb'), cnt = el.querySelector('#nbCount');
    const count = () => (cnt.textContent = `${nb.value.length}/2000`);
    nb.addEventListener('input', count); count();
    const range = bindRangeFields(el);
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#ok').onclick = () => act(async () => {
      const { start, end, error } = range.get();
      if (error) return toast(error, true);
      const body = { title: el.querySelector('#nt').value, body: nb.value, popup: el.querySelector('#np').checked, pinned: el.querySelector('#npin').checked, start, end };
      const r = n ? await api('PUT', `/api/coach/notices/${n.id}`, body) : await api('POST', '/api/coach/notices', body);
      toast(n ? '공지를 고쳤어요.' : r.notice.status === 'scheduled' ? '공지를 예약했어요. 시작일부터 회원에게 보여요.' : '공지를 올렸어요.');
      closeThen(() => { if (n) renderNotices(n.id); else { fromList = true; go(`#/notices/${r.notice.id}`); } });
    });
  });
}
