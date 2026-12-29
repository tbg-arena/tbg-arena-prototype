// 공지 (회원 · 코치 공용)
//   위쪽 오른쪽 종 아이콘 → 공지 화면 #/notices. 회원은 안 읽은 공지 수가 종 위에 뜬다
//   회원이 앱에 들어오면(로그인 직후 · 앱을 새로 열 때) 팝업 공지를 하나씩 띄운다: [다시 보지 않기] · [닫기] · ✕
//     닫기 · ✕ = 이번만 닫음 (다음에 들어오면 또 뜸) / 다시 보지 않기 = 이 공지는 다시 팝업으로 안 뜸 (목록에선 그대로)
//   코치는 같은 화면에서 쓰기 · 고치기 · 지우기: 팝업으로 띄우기 · 맨 위 고정 · 게시 기간(비우면 바로 · 계속)
//   서버: lib/notices
import { state } from '../../core/state.js';
import { $app, esc, svg, toast, openModal, closeModal, ask } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { addPage, go } from '../../core/router.js';
import { addTopButton } from '../../core/tabs.js';

const BELL = svg('<path d="M6 16v-5a6 6 0 0112 0v5l2 3H4z"/><path d="M10 21h4"/>');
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
  api('POST', '/api/notices/read', { ids: queue.map((n) => n.id) }).catch(() => {}); // 팝업으로 봤으면 읽음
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

// ── 공지 화면 #/notices
addPage('notices', renderNotices, { needsId: false });
let openId = null; // 펼쳐 둔 공지 (다시 그려도 유지)

async function renderNotices() {
  const seq = state.seq, coach = state.role === 'coach';
  let list;
  try { ({ notices: list } = await api('GET', '/api/notices')); }
  catch (e) { toast(e.message, true); return go('#/'); }
  if (seq !== state.seq) return;
  state.tab = 'notices';
  $app.innerHTML = `
    <div class="topbar"><span style="width:60px"></span><div class="muted small">공지</div><span style="width:60px"></span></div>
    <div class="page no-tabs notice-page">
      ${coach ? '<button class="btn primary block" id="nWrite">＋ 공지 쓰기</button><div class="muted small" style="margin:8px 2px 0">회원 앱의 종 아이콘에서 보이고, \'팝업\'을 켠 공지는 회원이 들어올 때 바로 떠요.</div>' : ''}
      <div id="nList">${listView(list, coach)}</div>
    </div>
    <div class="backbar"><button class="btn block" id="back">← 돌아가기</button></div>`;
  document.getElementById('back').onclick = () => (history.length > 1 ? history.back() : go('#/'));
  document.getElementById('nWrite')?.addEventListener('click', () => editNotice(null));
  bindList(list, coach);
  window.scrollTo(0, 0);
}

function listView(list, coach) {
  if (!list.length) return `<div class="card empty" style="margin-top:14px">${coach ? '아직 쓴 공지가 없어요. 휴관 · 이벤트 · 대회 소식을 회원에게 알려 보세요.' : '아직 공지가 없어요.'}</div>`;
  return list.map((n) => {
    const badges = [
      n.pinned ? '<span class="badge red">고정</span>' : '',
      coach && n.popup ? '<span class="badge line">팝업</span>' : '',
      coach && STATUS[n.status] ? `<span class="badge line">${STATUS[n.status]}</span>` : '',
      !coach && !n.read ? '<span class="badge gold px">NEW</span>' : '',
    ].join('');
    return `<details class="card notice ${n.pinned ? 'pinned' : ''} ${!coach && !n.read ? 'unread' : ''} ${n.status === 'ended' ? 'ended' : ''}" data-nid="${n.id}" ${openId === n.id ? 'open' : ''}>
        <summary><div class="grow" style="min-width:0">
            ${badges ? `<div class="notice-badges">${badges}</div>` : ''}
            <b class="notice-title">${esc(n.title)}</b>
            <div class="muted small">${kday(n.createdAt)}${n.updatedAt > n.createdAt ? ' · 수정됨' : ''}${coach && period(n) ? ` · 게시 ${period(n)}` : ''}</div>
          </div><span class="chev" aria-hidden="true">›</span></summary>
        <div class="notice-body">${linkify(n.body)}</div>
        ${coach ? `<div class="row" style="margin-top:12px"><span class="grow"></span><button class="btn sm" data-nedit="${n.id}">수정</button><button class="btn sm ghost" data-ndel="${n.id}">삭제</button></div>` : ''}
      </details>`;
  }).join('');
}

function bindList(list, coach) {
  const byId = new Map(list.map((n) => [n.id, n]));
  document.querySelectorAll('details.notice').forEach((d) => (d.ontoggle = () => {
    if (!d.open) { if (openId === d.dataset.nid) openId = null; return; }
    openId = d.dataset.nid;
    const n = byId.get(d.dataset.nid);
    if (coach || n.read) return;
    n.read = true; // 펼쳐 보면 읽음
    d.classList.remove('unread'); d.querySelector('.badge.gold')?.remove();
    api('POST', '/api/notices/read', { ids: [n.id] }).catch(() => {});
  }));
  if (!coach) return;
  document.querySelectorAll('[data-nedit]').forEach((b) => (b.onclick = () => editNotice(byId.get(b.dataset.nedit))));
  document.querySelectorAll('[data-ndel]').forEach((b) => (b.onclick = () => act(async () => {
    const n = byId.get(b.dataset.ndel);
    if (!(await ask(`'${n.title}' 공지를 지울까요? 회원 앱에서도 사라져요.`, { ok: '지우기', danger: true }))) return;
    await api('DELETE', `/api/coach/notices/${n.id}`);
    toast('공지를 지웠어요.'); renderNotices();
  })));
}

// ── 코치: 쓰기 · 고치기
function editNotice(n) {
  const v = n || { title: '', body: '', popup: true, pinned: false, start: '', end: '' };
  openModal(`<h3>${n ? '공지 고치기' : '공지 쓰기'}</h3>
    <div class="stack">
      <div><label class="field" for="nt">제목</label><input id="nt" maxlength="60" value="${esc(v.title)}" placeholder="예) 12월 31일 휴관 안내" /></div>
      <div><label class="field" for="nb">내용 <span class="muted" id="nbCount"></span></label><textarea id="nb" rows="8" maxlength="2000" placeholder="회원에게 알릴 내용을 적어 주세요. 주소(https://…)는 눌러서 열려요.">${esc(v.body)}</textarea></div>
      <label class="row switch-row"><span class="small grow">들어올 때 팝업으로 띄우기<span class="muted small" style="display:block">회원이 '다시 보지 않기'를 누르기 전까지 앱에 들어올 때마다 떠요</span></span>
        <input type="checkbox" class="switch" role="switch" id="np" ${v.popup ? 'checked' : ''} /></label>
      <label class="row switch-row"><span class="small grow">목록 맨 위에 고정</span><input type="checkbox" class="switch" role="switch" id="npin" ${v.pinned ? 'checked' : ''} /></label>
      <div><label class="field">게시 기간 (비우면 바로 올리고 계속 보여요)</label>
        <div class="row" style="gap:8px"><input type="date" id="ns" value="${v.start}" aria-label="게시 시작일" class="grow" /><span class="muted">~</span><input type="date" id="ne" value="${v.end}" aria-label="게시 종료일" class="grow" /></div></div>
    </div>
    <div class="row" style="margin-top:16px"><button class="btn grow" id="x">취소</button><button class="btn primary grow" id="ok">${n ? '저장' : '올리기'}</button></div>`, (el) => {
    const nb = el.querySelector('#nb'), cnt = el.querySelector('#nbCount');
    const count = () => (cnt.textContent = `${nb.value.length}/2000`);
    nb.oninput = count; count();
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#ok').onclick = () => act(async () => {
      const body = {
        title: el.querySelector('#nt').value, body: nb.value, popup: el.querySelector('#np').checked, pinned: el.querySelector('#npin').checked,
        start: el.querySelector('#ns').value, end: el.querySelector('#ne').value,
      };
      const r = n ? await api('PUT', `/api/coach/notices/${n.id}`, body) : await api('POST', '/api/coach/notices', body);
      closeModal(); openId = r.notice.id;
      toast(n ? '공지를 고쳤어요.' : r.notice.status === 'scheduled' ? '공지를 예약했어요. 시작일부터 회원에게 보여요.' : '공지를 올렸어요.');
      renderNotices();
    });
  });
}
