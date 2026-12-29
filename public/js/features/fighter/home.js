// 회원 홈 탭: 지금 할 일 하나(크게) + 나머지 할 일 · 내 선수 카드 · 바로가기(필살기 · 전략 · 마이룸 · 출석) · 내 기술
import { state } from '../../core/state.js';
import { esc, svg, toast, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { route } from '../../core/router.js';
import { memberTab } from '../../core/tabs.js';
import { fighterCard, gainChips } from './components.js';
import { skillGroups } from '../skills/components.js';
import { dayLabel } from '../conditioning/components.js';
import { answerButton, bindCalloutActions } from '../callouts/member.js';
import { roundsText } from '../training/editor.js';
import { finisherOf } from './finisher.js';
import { openAttendModal } from '../attendance/member.js';
import { todayKST } from '../attendance/calendar.js';
import { openEntryNotices, resetEntryNotices } from '../notices/notices.js';

let skillsOpen = false; // 펼쳐 둔 '내 기술' (4초 새로고침으로 다시 그려도 유지)

memberTab({
  id: 'home', order: 10, label: '홈',
  icon: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  load: async () => ({ callouts: await api('GET', '/api/callouts') }),
  view: ({ me, callouts }) => homeView(me, callouts),
  bind: ({ me }) => {
    bindCalloutActions();
    const strat = document.getElementById('editStrategy');
    if (strat) strat.onclick = () => strategyModal(me.member.strategy, me.recommend);
    const att = document.getElementById('attendNow');
    if (att) att.onclick = () => act(() => openAttendModal(route));
    document.querySelector('.home-skills').ontoggle = (e) => { skillsOpen = e.target.open; };
    const seen = document.getElementById('fbSeen');
    if (seen) seen.onclick = () => act(async () => { await api('POST', '/api/me/feedback/seen'); route(); });
    // 앱에 들어올 때 한 번: 팝업 공지(features/notices) → 로그인 직후이고 아직 출석 전이면 출석 창
    const attend = state.attendPrompt && !me.member.attended;
    if (state.attendPrompt) { state.attendPrompt = false; resetEntryNotices(); }
    openEntryNotices(() => { if (attend) act(() => openAttendModal(route)); });
  },
});

// 지금 할 일: 중요한 순서대로. 맨 앞 하나만 크게, 나머지는 한 줄씩. btn(cls) = 버튼 (큰 카드 · 줄에서 모양만 다름)
function todoList(me, callouts) {
  const m = me.member, unseen = me.unseenFights;
  const pending = (callouts || []).filter((c) => c.opponentId === m.id && c.status === 'pending_opponent');
  const first = pending.at(-1); // 먼저 온 것부터 하나만: 답하면 다음 도전장이 같은 자리에 뜬다
  const link = (to, text) => (cls) => `<button class="btn sm ${cls}" data-go="${to}">${text}</button>`;
  const list = [];
  if (!m.attended) list.push({ tag: '오늘 할 일', title: '체육관에 도착했나요?', btn: (cls) => `<button class="btn sm ${cls}" id="attendNow">출석하기</button>` });
  if (unseen.length) list.push({ tag: unseen.length > 1 ? `안 본 경기 ${unseen.length}개` : '새 경기 결과', title: `${esc(unseen[0].name)}님과의 경기`, btn: link(`#/fight/${unseen[0].id}`, '경기 보기') });
  if (first) list.push({ tag: pending.length > 1 ? `받은 도전 ${pending.length}건` : '받은 도전', title: `${esc(first.challenger)}님의 도전`, btn: (cls) => answerButton(first, cls) });
  if (m.attended && !m.workout && !m.workoutDone) list.push({ tag: '오늘 할 일', title: '오늘 한 운동을 적어요', btn: link('#/workout', '운동 기록') });
  // 도전 권유: 보낸 도전장이 답을 기다리는 중이거나 오늘 경기를 했으면 안 띄운다 (거절 · 취소된 것은 안 침). 기술이 없으면 콜아웃을 못 함
  const engaged = (callouts || []).some((c) => (c.status === 'pending_opponent' && c.challengerId === m.id) || (c.status === 'done' && todayKST(c.createdAt) === todayKST()));
  if (me.skills.length && !engaged) list.push({ tag: '다음 할 일', title: '상대를 골라 도전해요', btn: link('#/callout', '상대 고르기') });
  return list;
}

function homeView(me, callouts) {
  const m = me.member, [top, ...rest] = todoList(me, callouts), fin = finisherOf(me);
  return `
    ${top ? `<div class="todo-main"><div class="grow"><small>${top.tag}</small><b>${top.title}</b></div>${top.btn('')}</div>` : ''}
    ${rest.map((t) => `<div class="todo-row"><span class="grow ellipsis">${t.title}</span>${t.btn('ghost')}</div>`).join('')}
    ${todayRow(m)}
    ${m.feedback ? `<div class="banner blue fb-news"><div class="grow"><div class="muted small">코치 확인 ✓ · ${dayLabel(m.feedback.day)}</div>${m.feedback.text ? `<div>${esc(m.feedback.text)}</div>` : ''}${gainChips(m.feedback.gain) ? `<div class="ts-gains">${gainChips(m.feedback.gain)}</div>` : ''}</div><button class="btn sm" id="fbSeen">확인</button></div>` : ''}
    ${fighterCard(m)}
    <div class="prep">
      ${prepTile('data-go="#/attend"', 'GYM', '출석 기록', `누적 ${m.attendCount}회`, m.attended ? '<span class="badge solid">오늘 완료</span>' : '<span class="badge">미출석</span>')}
      ${prepTile('data-go="#/combos"', 'FIN', '필살기', fin ? fin.map((x) => esc(x.name)).join(' · ') : m.comboOpen ? `추천 콤비 ${m.comboOpen}개 열림` : '막판 한 방', fin ? `<span class="badge solid">${fin.length}개 연결</span>` : '<span class="badge gold">만들기</span>')}
      ${prepTile('id="editStrategy"', 'STR', '기본 전략', `${esc(m.strategy.guard)} · ${esc(m.strategy.style)}`, '<span class="badge">바꾸기</span>')}
      ${prepTile('data-go="#/room"', 'ROOM', '마이룸', '방 꾸미기 · 옷장', `<span class="badge gold">COIN ${m.coins ?? 0}</span>`)}
    </div>
    <details class="home-skills" ${skillsOpen ? 'open' : ''}><summary class="todo-row"><span class="grow">내 기술 ${me.skills.length}개</span><span class="muted chev">▸</span></summary>
      ${skillGroups(me.skills)}
      <div class="muted small" style="margin:10px 2px">숫자는 숙련도예요. 숙련이 높을수록 경기에서 자주 나오고 잘 들어가요. 코치가 수업에서 본 실력대로 조정하고, 경기에서 성공하면 조금씩 올라요. 같은 기술로 ${state.meta.finishTitleAt}번 피니시하면 칭호가 붙어요.</div>
    </details>`;
}

// 바로가기 타일: 도트 약어 + 상태 칩 (오른쪽 위) + 이름 + 한 줄 설명. 약어는 배경에도 크게 흐리게 (fighter.css .prep-tile)
const prepTile = (attr, code, title, sub, chip) => `<button class="prep-tile" data-code="${code}" ${attr}>
    <span class="prep-top"><span class="prep-code px">${code}</span>${chip}</span><b>${title}</b><span class="prep-sub ellipsis">${sub}</span></button>`;

// 오늘 체육관에서 한 것 + 그걸로 오른 능력치 (m.growth = 서버 fighter/growth.js). 적은 운동도 오른 능력치도 없으면 안 보임
function todayRow(m) {
  const d = m.growth?.days.find((x) => x.day === m.growth.today);
  const gain = d ? gainChips(d.total) : '';
  if (!m.workout && !gain) return '';
  const parts = [
    d?.lesson ? `${d.lesson.week}주 ${esc(d.lesson.title)}` : null,
    d?.training ? roundsText(d.training) : null,
    d?.workouts.length ? `${esc(d.workouts[0].exercise)}${d.workouts.length > 1 ? ` 외 ${d.workouts.length - 1}` : ''}` : null,
  ].filter(Boolean);
  const edit = m.workout && !m.workoutDone;
  return `<div class="todo-row"><div class="grow"><div class="ellipsis">오늘 ${parts.join(' · ')}</div>${edit ? '<div class="muted small">코치가 확인하면 능력치가 올라요</div>' : ''}${gain ? `<div class="ts-gains">${gain}</div>` : ''}</div>
    <button class="btn sm ghost" data-go="${edit ? '#/workout' : '#/conditioning'}">${edit ? '수정' : '기록 보기'}</button></div>`;
}

// rec: 서버가 배운 기술 · 능력치 · 컨디셔닝으로 고른 추천 { style, guard, focus: { v, why } } (배운 게 없으면 null)
function strategyModal(cur, rec) {
  const S = state.meta.strategy;
  const sel = { ...cur, focus: [...(cur.focus || ['헤드', '바디'])] };
  const isRec = (k, v) => !!rec?.[k] && (k === 'focus' ? rec.focus.v.includes(v) : rec[k].v === v);
  const HELP = {
    stance: { 오소독스: '왼발 앞. 가장 흔한 자세', 사우스포: '오른발 앞. 오소독스 상대로 타격 정확도 ↑' },
    guard: { 하이가드: '얼굴 펀치 방어 ↑ / 바디에 약간 취약', 숄더롤: '잽·스트레이트 방어 ↑↑ · 카운터 ↑ / 훅에 약함', 밸런스: '모든 펀치 방어 조금 ↑' },
    style: { 인파이팅: '공격권 ↑ · 훅·어퍼컷·바디 비중 ↑', 카운터: '공격권 ↓ · 상대 펀치가 빗나가면 받아치기', 아웃복싱: '잽·스트레이트 비중 ↑ · 어퍼컷 비중 ↓' },
  };
  const seg = (k) => `<div class="seg" style="grid-template-columns:repeat(${S[k].length},1fr)">${S[k].map((v) => `<button data-k="${k}" data-v="${esc(v)}" class="${(k === 'focus' ? sel.focus.includes(v) : sel[k] === v) ? 'on' : ''}">${esc(v)}${isRec(k, v) ? '<span class="rec-dot" aria-label="추천">★</span>' : ''}</button>`).join('')}</div>`;
  const help = (k) => (HELP[k] ? `<div class="muted small" id="h-${k}" style="margin-top:4px">${HELP[k][sel[k]]}</div>` : '');
  const recCard = rec ? `<div class="card rec-card">
      <div class="row" style="justify-content:space-between"><b class="small">★ 내 훈련 기록으로 본 추천</b><button class="btn sm" id="useRec">추천대로 맞추기</button></div>
      <div class="small" style="margin-top:8px"><b>${esc(rec.style.v)}</b> · ${esc(rec.style.why)}</div>
      <div class="small"><b>${esc(rec.guard.v)}</b> · ${esc(rec.guard.why)}</div>
      <div class="small"><b>${rec.focus.v.map(esc).join('·')} 공략</b> · ${esc(rec.focus.why)}</div>
    </div>` : '<div class="muted small" style="margin-bottom:10px">기술을 배우면 내 훈련 기록으로 전략을 추천해 드려요.</div>';
  openModal(`
    <h3>내 기본 전략</h3>
    ${recCard}
    <div class="stack">
      <div><label class="field">스탠스</label>${seg('stance')}${help('stance')}</div>
      <div><label class="field">가드</label>${seg('guard')}${help('guard')}</div>
      <div><label class="field">스타일</label>${seg('style')}${help('style')}</div>
      <div><label class="field">공략 부위 (복수 선택) — 해당 펀치를 더 자주 시도</label>${seg('focus')}</div>
    </div>
    <div class="row" style="margin-top:14px"><button class="btn grow" id="x">닫기</button><button class="btn primary grow" id="ok">저장</button></div>`, (el) => {
    // sel 그대로 버튼 켜짐 · 설명 다시 그리기
    const paint = () => {
      el.querySelectorAll('.seg button').forEach((x) => { const { k, v } = x.dataset; x.classList.toggle('on', k === 'focus' ? sel.focus.includes(v) : sel[k] === v); });
      for (const k of Object.keys(HELP)) { const h = el.querySelector(`#h-${k}`); if (h) h.textContent = HELP[k][sel[k]]; }
    };
    el.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => {
      const { k, v } = b.dataset;
      if (k === 'focus') {
        if (sel.focus.includes(v)) { if (sel.focus.length > 1) sel.focus = sel.focus.filter((x) => x !== v); }
        else sel.focus.push(v);
      } else sel[k] = v;
      paint();
    }));
    // 추천대로: 선택만 바꾸고 저장은 따로 (스탠스는 그대로)
    const useRec = el.querySelector('#useRec');
    if (useRec) useRec.onclick = () => { Object.assign(sel, { style: rec.style.v, guard: rec.guard.v, focus: [...rec.focus.v] }); paint(); toast('추천대로 골랐어요. 저장을 눌러 주세요.'); };
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#ok').onclick = () => act(async () => {
      await api('PUT', '/api/me/strategy', sel); closeModal(); toast('전략을 저장했어요.'); route();
    });
  });
}
