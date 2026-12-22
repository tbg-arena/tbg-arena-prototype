// 코치 회원 관리 탭: 회원 등록·수정·삭제 + (체육관 위치 · 출석 상태 · 출석 기록, 기술 관리는 각 기능 파일에서)
import { ask, esc, svg, avatar, fmtPhone, record, toast, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { coachTab, renderCoach } from '../../core/tabs.js';
import { STAT_LABEL, tierMark } from '../fighter/components.js';
import { skillGroups } from '../skills/components.js';
import { addSkillButton, bindSkillAdmin } from '../skills/admin.js';
import { gymCard, bindGym, attendBadge, bindTodaySheet, attendLogButton, bindAttendLog } from '../attendance/admin.js';
import { trophyButton, bindTrophyAdmin } from '../room/admin.js';

coachTab({
  id: 'members', order: 20, label: '회원·기술',
  icon: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14a6 6 0 013.5 6"/>'),
  poll: false, // 펼쳐 둔 회원·입력 중인 폼이 4초마다 닫히지 않도록
  load: async () => {
    const [members, { gym, radius, mapKey }] = await Promise.all([api('GET', '/api/coach/members'), api('GET', '/api/coach/gym')]);
    return { members, gym, radius, mapKey };
  },
  view: ({ members, gym }) => membersView(members, gym),
  bind: ({ members, gym, radius, mapKey }) => {
    bindMemberActions(members);
    bindGym({ gym, radius, mapKey }, refreshMembers);
    bindTodaySheet(members, refreshMembers);
    bindAttendLog(members);
    bindTrophyAdmin(members, refreshMembers);
    bindSkillAdmin(members, refreshMembers);
  },
});

// 검색어 · 오늘 출석만 (다시 그려도 유지)
const filter = { q: '', only: false };

function membersView(members, gym) {
  return `
        ${gymCard(gym)}
        <button class="btn primary block" id="addMember">＋ 회원 등록</button>
        <div class="row mfilter">
          <label class="lsearch">${svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>')}
            <input id="mq" type="search" placeholder="이름 · 전화번호 검색" aria-label="회원 검색" autocomplete="off" value="${esc(filter.q)}" /></label>
          <button class="btn sm ${filter.only ? 'primary' : ''}" id="monly" aria-pressed="${filter.only}">오늘 출석만</button>
        </div>
        <div class="section-title">회원 (${members.length}) · 오늘 출석 ${members.filter((m) => m.attended).length}명 <span class="muted" id="mcount"></span></div>
        ${members.length ? members.map((m) => `
          <details class="card member" data-mid="${m.id}" data-find="${esc(m.name + ' ' + m.phone)}" data-att="${m.attended ? 1 : ''}">
            <summary class="row">${avatar(m)}
              <div class="grow" style="min-width:0"><div style="font-weight:800" class="ellipsis">${esc(m.name)}${tierMark(m)}</div>
                <div class="muted small">${fmtPhone(m.phone)} · 전투력 ${m.power} · 기술 ${m.skills.length}</div></div>
              ${m.selfStats ? '<span class="badge gold">능력치 확인</span>' : ''}${attendBadge(m)}</summary>
            <div style="margin-top:12px">
              ${m.selfStats ? `<div class="row" style="margin-bottom:8px"><span class="muted small grow">회원이 첫 로그인 때 직접 정한 능력치예요. '수정'에서 조정하거나 확인을 눌러 주세요.</span><button class="btn" data-statok="${m.id}">확인</button></div>` : ''}
              <div class="muted mstats">${Object.entries(STAT_LABEL).map(([k, [ic]]) => `${ic} <b style="color:var(--ink)">${m.stats[k]}</b>`).join(' · ')}</div>
              <div class="row" style="margin:8px 0"><span class="muted small grow">${record(m)} · 누적 출석 ${m.attendCount}</span>${trophyButton(m)}${attendLogButton(m)}</div>
              ${m.tier === 'god' ? '' : `<label class="row switch-row" style="margin:8px 0"><span class="small grow">생체 대회 출전${tierMark({ tier: 'pro' })}</span>
                <input type="checkbox" class="switch" role="switch" data-pro="${m.id}" ${m.tier === 'pro' ? 'checked' : ''} /></label>`}
              <div class="row" style="margin:12px 0 8px">
                ${addSkillButton(m)}
                <button class="btn" data-edit="${m.id}">수정</button>
                <button class="btn ghost" data-delmember="${m.id}" data-name="${esc(m.name)}">삭제</button>
              </div>
              ${skillGroups(m.skills, { coach: true, open: true, empty: '등록된 기술이 없습니다. 수업에서 배운 기술을 등록해 주세요.' })}
            </div>
          </details>`).join('') : '<div class="card empty">등록된 회원이 없습니다.</div>'}`;
}

function memberForm(m = {}) {
  return `
    <div class="stack">
      <div><label class="field">이름</label><input id="f-name" maxlength="20" value="${esc(m.name || '')}" placeholder="홍길동" /></div>
      <div><label class="field">전화번호 (로그인용)</label><input id="f-phone" type="tel" inputmode="numeric" maxlength="13" value="${m.phone ? fmtPhone(m.phone) : ''}" placeholder="010-0000-0000" /></div>
      <div><label class="field">성별 (캐릭터)</label><div class="seg two" id="f-gender">${[['M', '남자'], ['F', '여자']].map(([g, t]) => `<button type="button" data-g="${g}" class="${(m.gender || 'M') === g ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    </div>`;
}

// 코치용 능력치 막대 (수정 창 안): 끌어서 조절, '저장'을 눌러야 반영 — 목록에서 스크롤하다 건드려 저장되는 일 방지
function statSliders(m) {
  return `<div class="stat-grid">${Object.entries(STAT_LABEL).map(([k, [ic, lb]]) => `
    <label class="statrow"><span class="sl"><i>${ic}</i>${lb}</span><input type="range" min="0" max="100" value="${m.stats[k]}" data-stat="${k}" data-sid="${m.id}" aria-label="${lb}" /><b>${m.stats[k]}</b></label>`).join('')}</div>`;
}

// 펼쳐진 회원 유지하며 다시 그리기
async function refreshMembers() {
  const open = [...document.querySelectorAll('details.member[open]')].map((d) => d.dataset.mid);
  const y = window.scrollY;
  await renderCoach('members');
  open.forEach((id) => document.querySelector(`[data-mid="${id}"]`)?.setAttribute('open', ''));
  window.scrollTo(0, y);
}

function bindMemberActions(members) {
  const byId = (id) => members?.find((m) => m.id === id);
  const phoneFmt = (el) => {
    const p = el.querySelector('#f-phone'); p.oninput = () => (p.value = fmtPhone(p.value));
    el.querySelectorAll('#f-gender button').forEach((b) => (b.onclick = () => el.querySelectorAll('#f-gender button').forEach((x) => x.classList.toggle('on', x === b))));
  };
  const genderVal = (el) => el.querySelector('#f-gender button.on')?.dataset.g || 'M';

  const addBtn = document.getElementById('addMember');
  if (addBtn) addBtn.onclick = () => openModal(`<h3>회원 등록</h3>${memberForm()}
      <div class="row" style="margin-top:14px"><button class="btn grow" id="x">닫기</button><button class="btn primary grow" id="ok">등록</button></div>`, (el) => {
    phoneFmt(el);
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#ok').onclick = () => act(async () => {
      await api('POST', '/api/coach/members', { name: el.querySelector('#f-name').value, phone: el.querySelector('#f-phone').value, gender: genderVal(el) });
      closeModal(); toast('회원이 등록되었습니다.'); refreshMembers();
    });
  });
  document.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => {
    const m = byId(b.dataset.edit);
    openModal(`<h3>회원 수정</h3>${memberForm(m)}
      <label class="field" style="margin-top:14px">능력치 (직접 조정)</label>${statSliders(m)}
      <div class="row" style="margin-top:14px"><button class="btn grow" id="x">닫기</button><button class="btn primary grow" id="ok">저장</button></div>`, (el) => {
      phoneFmt(el);
      el.querySelectorAll('[data-stat]').forEach((r) => (r.oninput = () => (r.nextElementSibling.textContent = r.value)));
      el.querySelector('#x').onclick = closeModal;
      el.querySelector('#ok').onclick = () => act(async () => {
        // 능력치는 정수가 바뀐 것만 서버가 반영 (안 건드린 칸의 소수점 성장분은 그대로)
        const stats = Object.fromEntries([...el.querySelectorAll('[data-stat]')].map((r) => [r.dataset.stat, r.value]));
        await api('PUT', `/api/coach/members/${m.id}`, { name: el.querySelector('#f-name').value, phone: el.querySelector('#f-phone').value, gender: genderVal(el), stats });
        closeModal(); toast('저장되었습니다.'); refreshMembers();
      });
    });
  }));
  // 검색 · 오늘 출석만: 다시 그리지 않고 카드만 숨김 (입력 중 포커스 유지)
  const applyFilter = () => {
    const q = filter.q.trim().replace(/-/g, '');
    let shown = 0;
    document.querySelectorAll('details.member').forEach((d) => {
      const hit = (!q || d.dataset.find.includes(q)) && (!filter.only || d.dataset.att);
      d.classList.toggle('hidden', !hit); if (hit) shown++;
    });
    document.getElementById('mcount').textContent = q || filter.only ? `· ${shown}명 보는 중` : '';
  };
  const mq = document.getElementById('mq');
  if (mq) {
    mq.oninput = () => { filter.q = mq.value; applyFilter(); };
    document.getElementById('monly').onclick = () => { filter.only = !filter.only; refreshMembers(); };
    applyFilter();
  }
  // 생체 출전 등급 스위치 (이름 옆 메달). 신 등급 회원에겐 없음. 저장이 실패해도 다시 그려서 스위치가 실제 값으로 돌아감
  document.querySelectorAll('[data-pro]').forEach((sw) => (sw.onchange = () => act(async () => {
    try { await api('PUT', `/api/coach/members/${sw.dataset.pro}`, { pro: sw.checked }); }
    finally { refreshMembers(); }
  })));
  document.querySelectorAll('[data-statok]').forEach((b) => (b.onclick = () => act(async () => {
    await api('PUT', `/api/coach/members/${b.dataset.statok}`, { statsChecked: true });
    refreshMembers();
  })));
  document.querySelectorAll('[data-delmember]').forEach((b) => (b.onclick = () => act(async () => {
    if (!await ask(`${b.dataset.name} 회원을 삭제할까요? 기술과 기록도 함께 사라집니다.`, { ok: '삭제' })) return;
    await api('DELETE', `/api/coach/members/${b.dataset.delmember}`); toast('삭제되었습니다.'); refreshMembers();
  })));
}
