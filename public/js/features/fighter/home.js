// 회원 홈 탭: 내 선수 카드 · 출석 · 기본 전략 · 필살기 콤보 · 옷장·상점 가기 · 내 기술
import { state } from '../../core/state.js';
import { esc, svg, toast, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { route } from '../../core/router.js';
import { memberTab } from '../../core/tabs.js';
import { fighterCard, gainChips } from './components.js';
import { skillGroups } from '../skills/components.js';
import { finisherOf, finisherModal } from './finisher.js';
import { openAttendModal } from '../attendance/member.js';

memberTab({
  id: 'home', order: 10, label: '홈',
  icon: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  load: async () => ({ callouts: await api('GET', '/api/callouts') }),
  view: ({ me, callouts }) => homeView(me, callouts),
  bind: ({ me }) => {
    const strat = document.getElementById('editStrategy');
    if (strat) strat.onclick = () => strategyModal(me.member.strategy, me.recommend);
    const fin = document.getElementById('editFinisher');
    if (fin) fin.onclick = () => finisherModal(me);
    // 타일을 키보드로도 열 수 있게 (Enter · Space)
    document.querySelectorAll('.prep-tile[role=button]').forEach((t) => (t.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t.click(); } }));
    // 로그인 직후 한 번만: 아직 출석 전이면 출석 창
    if (state.attendPrompt) {
      state.attendPrompt = false;
      if (!me.member.attended) act(() => openAttendModal(route));
    }
  },
});

function homeView(me, callouts) {
  const m = me.member;
  const pending = (callouts || []).filter((c) => c.opponentId === m.id && c.status === 'pending_coach');
  const s = m.strategy;
  return `
    ${pending.map((c) => `<div class="banner blue" data-go="#/callout"><div class="grow" style="min-width:0"><b>${esc(c.challenger)}</b> 님의 도전장!${c.message ? `<div class="ellipsis">“${esc(c.message)}”</div>` : ''}<div class="small" style="opacity:.75">코치가 승인하면 바로 경기</div></div><span>→</span></div>`).join('')}
    ${todayStrip(m)}
    ${fighterCard(m)}
    <div class="section-title">내 준비</div>
    <div class="prep">
      ${prepTile({ go: '#/attend', code: 'GYM', title: '출석', sub: `누적 ${m.attendCount}회 · 체육관에서 출석하면 능력치가 올라요`,
        chip: m.attended ? '<span class="badge solid">오늘 완료</span>' : '<span class="badge">미출석</span>' })}
      ${prepTile({ id: 'editFinisher', code: 'FIN', title: '필살기',
        sub: finisherOf(me) ? finisherOf(me).map((x) => esc(x.name)).join(' · ') : '배운 기술로 막판 한 방',
        chip: finisherOf(me) ? `<span class="badge solid">${finisherOf(me).length}타 장착</span>` : '<span class="badge gold">만들기</span>' })}
      ${prepTile({ go: '#/combos', code: 'CMB', title: '내 콤비', sub: m.comboOpen ? '탭 한 번으로 필살기 장착' : '기술을 배우면 열려요',
        chip: m.comboOpen ? `<span class="badge">열림 ${m.comboOpen}</span>` : '<span class="badge">잠김</span>' })}
      ${prepTile({ id: 'editStrategy', code: 'STR', title: '기본 전략', sub: `${esc(s.stance)} · ${esc(s.guard)} · ${esc(s.style)}`,
        chip: '<span class="badge">바꾸기</span>' })}
      ${prepTile({ go: '#/room', code: 'ROOM', title: '마이룸', sub: '트로피 진열 · 샌드백 꾸미기 · 옷장 · 상점', wide: true,
        chip: `<span class="badge gold">COIN ${m.coins ?? 0}</span>` })}
    </div>
    <div class="section-title">내 기술 <span class="muted">${me.skills.length}</span></div>
    ${skillGroups(me.skills)}
    <div class="muted small" style="margin:10px 2px">숫자는 숙련도예요. 숙련이 높을수록 경기에서 자주 나오고 잘 들어가요. 코치가 수업에서 본 실력대로 조정하고, 경기에서 성공하면 조금씩 올라요. 같은 기술로 ${state.meta.finishTitleAt}번 피니시하면 칭호가 붙어요.</div>`;
}

// 내 준비 타일: 약어 칸 + 상태 칩 (오른쪽 위) + 이름 + 한 줄 설명
function prepTile({ go, id, code, title, sub, chip, wide }) {
  const attr = go ? `data-go="${go}"` : `id="${id}" role="button" tabindex="0"`;
  return `<div class="prep-tile${wide ? ' wide' : ''}" data-code="${code}" ${attr}>
    <div class="row" style="justify-content:space-between"><span class="prep-code px">${code}</span>${chip}</div>
    <b>${title}</b><div class="muted small prep-sub">${sub}</div>
  </div>`;
}

// 맨 위 '오늘' 띠: 오늘 체육관에서 한 것 + 그걸로 오른 능력치 (m.growth = 서버 fighter/growth.js). 누르면 기록 탭
// 오늘 한 게 없으면 이번 주 합계를 보여 줘서 '쌓이고 있다'는 게 보이게
function todayStrip(m) {
  const g = m.growth;
  if (!g) return '';
  const d = g.days.find((x) => x.day === g.today);
  const parts = d ? [
    d.attended ? '출석 ✓' : null,
    d.lesson ? `${d.lesson.week}주 ${esc(d.lesson.title)}` : null,
    d.workouts.length ? `${esc(d.workouts[0].exercise)}${d.workouts.length > 1 ? ` 외 ${d.workouts.length - 1}` : ''}` : null,
  ].filter(Boolean) : [];
  const todayGain = d ? gainChips(d.total) : '', weekGain = gainChips(g.week);
  return `<div class="card today-strip" data-go="#/conditioning" role="link" aria-label="오늘 기록 보기">
    <div class="row"><span class="ts-tag px">TODAY</span><span class="grow small ellipsis">${parts.length ? parts.join(' · ') : '아직 출석 전 · 체육관에서 출석하면 능력치가 올라요'}</span><span class="muted">→</span></div>
    ${todayGain ? `<div class="ts-gains">${todayGain}</div>` : weekGain ? `<div class="ts-gains"><span class="muted small">이번 주</span>${weekGain}</div>` : ''}
  </div>`;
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
