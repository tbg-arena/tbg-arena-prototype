// 코치 '배운 것' 탭
// - 오늘 수업: 오늘 출석한 회원을 각자 다음 주차로 묶어 보여주고, 한 번에 넣는다
//   다르게 가르친 회원만 이름을 눌러 주차를 옮기거나 빼면 된다. 출석 안 찍은 회원은 검색으로 추가.
//   오늘 운동(컨디셔닝)을 골라 두면 같은 버튼으로 같은 회원들에게 같이 기록된다 — 수업 하나 = 저장 한 번
// - 커리큘럼: 주차별 수업 내용 · 지도 포인트 · 배우는 기술 · 오르는 능력치 (추가 · 수정 · 순서 이동 · 삭제)
// - 콤비: 콤비 추가 · 수정 · 삭제 (combos/coach.js)
import { state } from '../../core/state.js';
import { ask, esc, svg, toast, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { coachTab, renderCoach } from '../../core/tabs.js';
import { statsText } from './sheet.js';
import { comboAdminView, bindComboAdmin } from '../combos/coach.js';
import { PRESETS, parsePreset } from '../conditioning/presets.js';

let mode = 'today'; // today | curriculum

// 넣기 전 코치가 손댄 것 (다시 그려도 유지). 날짜가 바뀌면 새로 시작
// rows = 오늘 운동 [{ exercise, kg, amount, unit, sets }] — 넣은 뒤에도 남겨 둬서 다음에 온 회원에게 그대로 넣을 수 있음
const draft = { day: null, week: {}, off: {}, extra: new Set(), rows: [], presetOpen: false };
function resetIfNewDay() {
  const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  if (draft.day !== d) Object.assign(draft, { day: d, week: {}, off: {}, extra: new Set(), rows: [] });
}

const W = () => state.meta.weeks || [];
const weekTitle = (w) => W()[w - 1]?.title || '';
const weekOf = (m) => m.today || draft.week[m.id] || m.next;
const poolOf = (list) => list.filter((m) => m.attended || m.today || draft.extra.has(m.id));
const pendingOf = (list) => poolOf(list).filter((m) => !m.today && !draft.off[m.id]);

coachTab({
  id: 'lessons', order: 15, label: '배운 것',
  icon: svg('<path d="M4 5h11a3 3 0 013 3v11H7a3 3 0 01-3-3V5z"/><path d="M8 9h6M8 13h4"/>'),
  poll: false, // 코치가 고르는 중에 다시 그려지지 않게
  load: async () => {
    resetIfNewDay();
    // 커리큘럼은 코치가 고칠 수 있어서 탭을 열 때마다 새로 받는다 (출석 시트 · 이름 표시에도 씀)
    const [lessons, weeks, combos] = await Promise.all([
      api('GET', '/api/coach/lessons'), api('GET', '/api/curriculum'), mode === 'combos' ? api('GET', '/api/coach/combos') : null,
    ]);
    state.meta.weeks = weeks;
    return { lessons, combos };
  },
  view: ({ lessons, combos }) => `<div class="seg" style="margin-bottom:14px">
      ${[['today', '오늘 수업'], ['curriculum', '커리큘럼'], ['combos', '콤비']].map(([k, t]) => `<button data-mode="${k}" class="${mode === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${mode === 'today' ? lessonsView(lessons) : mode === 'curriculum' ? curriculumView(lessons) : comboAdminView(combos)}`,
  bind: ({ lessons, combos }) => {
    document.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { mode = b.dataset.mode; renderCoach('lessons'); }));
    if (mode === 'today') bindLessons(lessons);
    else if (mode === 'curriculum') bindCurriculum();
    else bindComboAdmin(combos, redraw);
  },
});

let openWeek = null; // 펼쳐 둔 주차 (고친 뒤 다시 그려도 펼친 채로)

// 커리큘럼: 주차마다 접었다 펴는 카드 (내 기술 목록과 같은 모양). 오른쪽 숫자 = 이 주차가 다음 차례인 회원 수
function curriculumView(list) {
  const C = state.meta.categories || {};
  const waiting = {};
  for (const m of list) waiting[m.next] = (waiting[m.next] || 0) + 1;
  return `<button class="btn primary block" data-wadd>＋ 주차 추가</button>
    <div class="muted small" style="margin:12px 2px">주차를 넣으면(= 그 주차를 배움) 아래 기술이 생기고 능력치가 올라요. 이미 있는 기술은 숙련 +5. 넣은 걸 되돌리면 같이 내려가요.</div>
    ${W().length ? '' : '<div class="card empty">주차가 없어요. 주차를 추가해 주세요.</div>'}
    ${W().map((w) => `
    <details class="card group lcur" data-wid="${w.id}" ${w.id === openWeek ? 'open' : ''}>
      <summary class="row"><span class="lweek">${w.week}주</span>
        <div class="grow" style="min-width:0"><b>${esc(w.title)}</b><div class="muted small ellipsis">${w.skill ? `${esc(C[w.skillCat]?.label || '')} · ${esc(w.skill)}${w.also?.length ? ` + ${esc(w.also.join(' · '))}` : ''}` : '경기 기술 없음 · 능력치만'}</div></div>
        ${waiting[w.week] ? `<span class="badge" title="이 주차가 다음 차례인 회원">${waiting[w.week]}명</span>` : ''}<span class="muted chev">▸</span></summary>
      <div class="lcur-body">
        <p>${esc(w.content)}</p>
        <div class="lcur-k">지도 포인트</div>
        <ul>${w.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        <div class="lcur-k">배우는 것</div>
        <div class="row small"><span class="grow">${w.skill ? `기술 <b>${esc(w.skill)}</b>${w.also?.length ? ` + ${esc(w.also.join(' · '))}` : ''} <span class="muted">(${esc(C[w.skillCat]?.label || '')}) · 처음이면 숙련 10, 있으면 +5</span>` : '<span class="muted">경기에 쓰는 기술은 없어요</span>'}</span></div>
        <div class="row small" style="margin-top:4px"><span class="grow">능력치 <b>${statsText(w.stats)}</b></span></div>
        <div class="row" style="margin-top:12px"><button class="btn sm grow" data-wedit="${w.id}">수정</button><button class="btn sm ghost" data-wdel="${w.id}" data-title="${esc(w.title)}">삭제</button></div>
      </div>
    </details>`).join('')}`;
}

function bindCurriculum() {
  document.querySelectorAll('details.lcur').forEach((d) => (d.ontoggle = () => { if (d.open) openWeek = d.dataset.wid; else if (openWeek === d.dataset.wid) openWeek = null; }));
  document.querySelector('[data-wadd]').onclick = () => weekEditor(null);
  document.querySelectorAll('[data-wedit]').forEach((b) => (b.onclick = () => weekEditor(W().find((w) => w.id === b.dataset.wedit))));
  document.querySelectorAll('[data-wdel]').forEach((b) => (b.onclick = () => act(async () => {
    if (!await ask(`'${b.dataset.title}' 주차를 지울까요?\n뒤 주차들이 한 칸씩 당겨져요. 이미 받은 회원의 기술 · 능력치는 그대로예요.`, { ok: '삭제' })) return;
    await api('DELETE', `/api/coach/curriculum/${b.dataset.wdel}`); toast('주차를 지웠어요.'); redraw();
  })));
}

// 주차 추가 · 수정 창. w = null 이면 추가 (위치 기본: 맨 뒤)
function weekEditor(w) {
  const C = state.meta.categories, MV = state.meta.moves || {};
  const STATS = [['power', '파워'], ['speed', '스피드'], ['stamina', '체력'], ['iq', 'IQ'], ['chin', '맷집']];
  const total = W().length;
  let cat = w?.skillCat || null, move = w?.skillMove || null;
  openModal(`<h3>${w ? `${w.week}주 수정` : '주차 추가'}</h3>
    <div class="stack">
      <div class="row"><div class="grow"><label class="field">주차 이름</label><input id="e-title" maxlength="30" value="${esc(w?.title || '')}" placeholder="예: 슬립" /></div>
        <div style="width:96px"><label class="field">위치 (1~${w ? total : total + 1})</label><input id="e-at" type="number" inputmode="numeric" min="1" max="${w ? total : total + 1}" value="${w ? w.week : total + 1}" /></div></div>
      <div><label class="field">수업 내용</label><input id="e-content" maxlength="100" value="${esc(w?.content || '')}" placeholder="예: 잽·스트레이트에 대한 좌우 슬립" /></div>
      <div><label class="field">지도 포인트 (한 줄에 하나, 6개까지)</label><textarea id="e-points" rows="3" placeholder="최소한의 머리 이동&#10;몸통 회전">${esc((w?.points || []).join('\n'))}</textarea></div>
      <div><label class="field">배우는 기술</label>
        <div class="seg" id="e-cat" style="grid-template-columns:repeat(3,1fr)"><button data-c="" class="${cat ? '' : 'on'}">기술 없음</button>${Object.entries(C).map(([k, v]) => `<button data-c="${k}" class="${k === cat ? 'on' : ''}">${esc(v.label)}</button>`).join('')}</div>
        <div class="seg four" id="e-move" style="margin-top:6px"></div>
        <input id="e-skill" maxlength="24" style="margin-top:6px" value="${esc(w?.skill || '')}" placeholder="기술 이름 (예: 슬립)" /></div>
      <div><label class="field">오르는 능력치 (0.5 단위, 주차당 합계 2 정도 권장)</label>
        <div class="lstats">${STATS.map(([k, t]) => `<label><span>${t}</span><input type="number" step="0.5" min="0" max="5" data-stat="${k}" value="${w?.stats?.[k] || ''}" placeholder="0" /></label>`).join('')}</div></div>
    </div>
    <div class="row" style="margin-top:14px"><button class="btn grow" id="x">닫기</button><button class="btn primary grow" id="ok">${w ? '저장' : '추가'}</button></div>`, (el) => {
    const skillIn = el.querySelector('#e-skill');
    const labelOf = (id) => (MV[cat] || []).find(([k]) => k === id)?.[1] || '';
    const draw = () => {
      el.querySelectorAll('#e-cat button').forEach((b) => b.classList.toggle('on', b.dataset.c === (cat || '')));
      el.querySelector('#e-move').innerHTML = cat ? (MV[cat] || []).map(([k, t]) => `<button data-m="${k}" class="${k === move ? 'on' : ''}">${esc(t)}</button>`).join('') : '';
      el.querySelector('#e-move').classList.toggle('hidden', !cat);
      skillIn.classList.toggle('hidden', !cat);
      el.querySelectorAll('#e-move button').forEach((b) => (b.onclick = () => {
        // 세부 기술을 고르면 이름을 채운다 (코치가 직접 고친 이름은 덮어쓰지 않음)
        if (!skillIn.value || skillIn.value === labelOf(move)) skillIn.value = labelOf(b.dataset.m);
        move = b.dataset.m; draw();
      }));
    };
    el.querySelectorAll('#e-cat button').forEach((b) => (b.onclick = () => {
      cat = b.dataset.c || null; move = cat ? MV[cat]?.[0]?.[0] : null;
      if (cat && !skillIn.value) skillIn.value = labelOf(move);
      draw();
    }));
    draw();
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#ok').onclick = () => act(async () => {
      const body = {
        title: el.querySelector('#e-title').value, content: el.querySelector('#e-content').value,
        points: el.querySelector('#e-points').value.split('\n'),
        skill: cat ? { name: skillIn.value, category: cat, move } : null,
        stats: Object.fromEntries([...el.querySelectorAll('[data-stat]')].map((i) => [i.dataset.stat, i.value])),
        at: Number(el.querySelector('#e-at').value) || undefined,
      };
      const saved = w ? await api('PUT', `/api/coach/curriculum/${w.id}`, body) : await api('POST', '/api/coach/curriculum', body);
      openWeek = w ? w.id : saved[Math.min(body.at || saved.length, saved.length) - 1]?.id;
      closeModal(); toast(w ? '저장했어요.' : '주차를 추가했어요.'); redraw();
    });
  });
}

async function redraw() {
  const y = window.scrollY;
  await renderCoach('lessons');
  window.scrollTo(0, y);
}

function lessonsView(list) {
  const pool = poolOf(list);
  const groups = {};
  for (const m of pool) (groups[weekOf(m)] = groups[weekOf(m)] || []).push(m);
  const weeks = Object.keys(groups).map(Number).sort((a, b) => a - b);
  const pending = pendingOf(list), done = pool.filter((m) => m.today);
  const cta = pending.length
    ? `<button class="btn primary block" id="lgive">${pending.length}명 넣기 · 주차${draft.rows.length ? ` + 운동 ${draft.rows.length}종목` : ''}</button>`
    : done.length ? `<button class="btn block" id="lundo">오늘 넣은 ${done.length}명 되돌리기</button>`
    : `<button class="btn block" disabled>넣을 회원이 없어요</button>`;
  return `
    <label class="lsearch">${svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>')}
      <input id="lq" type="search" placeholder="이름 검색 — 출석 안 찍은 회원 추가" aria-label="회원 검색" autocomplete="off" /></label>
    <div id="lres"></div>
    <div class="section-title">오늘 ${pool.length}명 <span class="muted">· ${weeks.length}개 주차 · 이름을 누르면 주차 바꾸기</span></div>
    ${weeks.length ? weeks.map((w) => `
      <div class="card lgroup">
        <div class="row"><span class="lweek">${w}주</span><b class="grow">${esc(weekTitle(w))}</b>
          <span class="muted small">${W()[w - 1]?.skill ? `기술 · ${esc([W()[w - 1].skill, ...W()[w - 1].also].join(' · '))}` : '기술 없음'}</span></div>
        <div class="lchips">${groups[w].map((m) => {
          const cls = m.today ? 'done' : draft.off[m.id] ? 'off' : weekOf(m) !== m.next ? 'moved' : '';
          return `<button class="lchip ${cls}" data-chip="${m.id}">${m.today ? '✓ ' : ''}${esc(m.name)}${m.laps ? ' ★' : ''}${m.trained ? ' <small>운동 ✓</small>' : ''}</button>`;
        }).join('')}</div>
      </div>`).join('') : '<div class="card empty">오늘 출석한 회원이 없어요.<br/>출석 체크를 하거나 위에서 이름을 검색해 추가하세요.</div>'}
    ${workoutView()}
    <div class="lcta">${draft.rows.length && pending.some((m) => m.trained) ? `<div class="att-msg center" style="margin-bottom:8px">${pending.filter((m) => m.trained).length}명은 오늘 운동이 이미 있어요. 넣으면 추가로 기록돼요.</div>` : ''}${cta}<div class="muted small center">출석한 회원은 다음 주차로 미리 채워져요 · ★ 31주 완주 (다음은 1주부터 복습)</div></div>`;
}

function bindLessons(list) {
  const byId = (id) => list.find((m) => m.id === id);
  const q = document.getElementById('lq'), res = document.getElementById('lres');
  // 검색 결과만 다시 그려서 입력 중 포커스가 안 날아가게
  q.oninput = () => {
    const s = q.value.trim();
    const pool = new Set(poolOf(list).map((m) => m.id));
    const hits = s ? list.filter((m) => !pool.has(m.id) && m.name.includes(s)).slice(0, 8) : [];
    res.innerHTML = hits.length ? `<div class="card lres">${hits.map((m) => `<button class="row" data-add="${m.id}"><b class="grow">${esc(m.name)}</b><span class="muted small">${m.last ? `지난번 ${m.last}주` : '첫 수업'} · 다음 ${m.next}주</span><span>＋</span></button>`).join('')}</div>`
      : s ? '<div class="muted small" style="padding:8px 2px">이미 목록에 있거나 없는 이름이에요.</div>' : '';
    res.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => { draft.extra.add(b.dataset.add); redraw(); }));
  };
  document.querySelectorAll('[data-chip]').forEach((b) => (b.onclick = () => chipSheet(byId(b.dataset.chip))));

  const give = document.getElementById('lgive');
  if (give) give.onclick = () => act(async () => {
    const items = pendingOf(list).map((m) => ({ memberId: m.id, week: weekOf(m) }));
    // 운동 먼저: 운동 칸에 잘못 적은 게 있으면 서버가 거절 → 주차도 안 넣은 채로 고칠 수 있음
    // (주차를 먼저 넣으면 그 회원들이 '넣음'으로 바뀌어 여기서 운동을 다시 넣을 길이 없어짐)
    if (draft.rows.length) await api('POST', '/api/coach/conditioning', { memberIds: items.map((x) => x.memberId), items: draft.rows });
    const r = await api('POST', '/api/coach/lessons', { items });
    toast(`${r.given}명에게 넣었어요.${draft.rows.length ? ` 운동 ${draft.rows.length}종목도 기록.` : ''}${r.skipped ? ` (${r.skipped}명은 오늘 주차 이미 받음)` : ''}`);
    redraw();
  });
  bindWorkout();
  const undo = document.getElementById('lundo');
  if (undo) undo.onclick = () => act(async () => {
    const ids = poolOf(list).filter((m) => m.today).map((m) => m.id);
    if (!await ask(`오늘 넣은 ${ids.length}명의 주차를 되돌릴까요? 새로 생긴 기술은 지워지고 올린 숙련은 내려가요.\n운동 기록은 그대로예요 (컨디셔닝 탭에서 지울 수 있어요).`, { ok: '되돌리기' })) return;
    const r = await api('POST', '/api/coach/lessons/undo', { memberIds: ids });
    toast(`${r.undone}명 되돌렸어요.`); redraw();
  });
}

// ── 오늘 운동: 프리셋을 눌러 넣고 빼기 + 직접 추가 · 줄 수정. 넣는 회원 모두에게 같은 운동
const UNITS = [['rep', '회'], ['sec', '초'], ['m', 'm']];
const blankRow = () => ({ exercise: '', kg: '', amount: '', unit: 'rep', sets: '3' });
const rowText = (r) => [r.kg ? `${r.kg}kg` : '', r.amount ? `${r.amount}${r.unit === 'sec' ? '' : UNITS.find(([k]) => k === r.unit)[1]}` : '', `${r.sets}세트`].filter(Boolean).join(' × ');

function workoutView() {
  const names = new Set(draft.rows.map((r) => r.exercise));
  return `<div class="section-title">오늘 운동 <span class="muted">${draft.rows.length ? `${draft.rows.length}종목 · 넣는 회원 모두에게` : '선택 · 고르면 주차와 같이 기록'}</span></div>
    <details class="cd-presets" ${draft.presetOpen ? 'open' : ''}>
      <summary><b>프리셋</b><span class="muted small">눌러서 넣고 빼기</span></summary>
      <div class="cd-pre-grid">${PRESETS.map(([name, text], i) => `<button data-lpre="${i}" class="${names.has(name) ? 'on' : ''}" aria-pressed="${names.has(name)}"><b>${esc(name)}</b><span>${esc(text)}</span></button>`).join('')}</div>
    </details>
    ${draft.rows.map((r, i) => `<div class="card row lwork"><div class="grow" style="min-width:0"><b class="ellipsis">${esc(r.exercise)}</b><div class="muted small">${esc(rowText(r))}</div></div>
      <button class="btn sm" data-ledit="${i}">수정</button><button class="btn sm ghost" data-lrm="${i}" aria-label="${esc(r.exercise)} 빼기">✕</button></div>`).join('')}
    <button class="btn sm block" data-ledit="-1">＋ 직접 추가</button>`;
}

function bindWorkout() {
  const box = document.querySelector('.cd-presets');
  if (!box) return;
  box.ontoggle = () => { draft.presetOpen = box.open; };
  document.querySelectorAll('[data-lpre]').forEach((b) => (b.onclick = () => {
    const [name, text] = PRESETS[+b.dataset.lpre];
    const at = draft.rows.findIndex((r) => r.exercise === name);
    if (at >= 0) draft.rows.splice(at, 1);
    else if (draft.rows.length >= 20) return toast('한 번에 20종목까지 넣을 수 있어요.', true);
    else { const p = parsePreset(text); draft.rows.push({ ...blankRow(), exercise: name, amount: p.amount, unit: p.unit, sets: p.sets ?? '3' }); }
    redraw();
  }));
  document.querySelectorAll('[data-lrm]').forEach((b) => (b.onclick = () => { draft.rows.splice(+b.dataset.lrm, 1); redraw(); }));
  document.querySelectorAll('[data-ledit]').forEach((b) => (b.onclick = () => workoutEditor(+b.dataset.ledit)));
}

// 운동 한 줄 수정 창 (i = -1 이면 직접 추가). 단위 · 무게 · 양 · 세트 검사는 서버가 다시 한다
function workoutEditor(i) {
  if (i < 0 && draft.rows.length >= 20) return toast('한 번에 20종목까지 넣을 수 있어요.', true);
  const r = { ...(draft.rows[i] || blankRow()) };
  openModal(`<h3>${i < 0 ? '운동 추가' : '운동 수정'}</h3>
    <div class="stack">
      <div><label class="field">종목</label><input id="w-ex" maxlength="30" value="${esc(r.exercise)}" placeholder="예: 스쿼트" /></div>
      <div><label class="field">단위</label><div class="seg" id="w-unit" style="grid-template-columns:repeat(3,1fr)">${UNITS.map(([k, t]) => `<button data-u="${k}" class="${r.unit === k ? 'on' : ''}">${k === 'sec' ? '시간' : k === 'm' ? '거리' : '횟수'}</button>`).join('')}</div></div>
      <div class="row">
        <div class="grow"><label class="field" id="w-amt-l"></label><input id="w-amt" value="${esc(r.amount)}" /></div>
        <div class="grow"><label class="field">무게 kg (선택)</label><input id="w-kg" inputmode="decimal" value="${esc(r.kg)}" placeholder="맨몸" /></div>
        <div style="width:72px"><label class="field">세트</label><input id="w-sets" inputmode="numeric" value="${esc(r.sets)}" /></div>
      </div>
    </div>
    <div class="row" style="margin-top:14px"><button class="btn grow" id="x">닫기</button><button class="btn primary grow" id="ok">${i < 0 ? '추가' : '저장'}</button></div>`, (el) => {
    const amt = el.querySelector('#w-amt');
    const drawUnit = () => {
      el.querySelectorAll('#w-unit button').forEach((b) => b.classList.toggle('on', b.dataset.u === r.unit));
      el.querySelector('#w-amt-l').textContent = r.unit === 'sec' ? '시간 (1:30)' : r.unit === 'm' ? '거리 m' : '횟수';
      amt.inputMode = r.unit === 'sec' ? 'text' : 'numeric';
    };
    el.querySelectorAll('#w-unit button').forEach((b) => (b.onclick = () => { r.unit = b.dataset.u; drawUnit(); }));
    drawUnit();
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#ok').onclick = () => {
      const row = { exercise: el.querySelector('#w-ex').value.trim(), kg: el.querySelector('#w-kg').value.trim(), amount: amt.value.trim(), unit: r.unit, sets: el.querySelector('#w-sets').value.trim() };
      if (!row.exercise) return toast('종목을 적어 주세요.', true);
      if (!/^\d+$/.test(row.sets) || +row.sets < 1 || +row.sets > 50) return toast('세트는 1~50 사이로 적어 주세요.', true);
      if (i < 0) draft.rows.push(row); else draft.rows[i] = row;
      closeModal(); redraw();
    };
  });
}

// 이름을 눌렀을 때: 주차 옮기기 · 오늘은 빼기 / 이미 넣었으면 그 회원만 되돌리기
function chipSheet(m) {
  const last = (m.last ? `지난번 ${m.last}주 ${esc(weekTitle(m.last))}` : '첫 수업') + (m.laps ? ` · ★ 31주 완주 ${m.laps}회` : '');
  if (m.today) return openModal(`<h3>${esc(m.name)}</h3>
    <div class="muted small" style="margin-bottom:12px">오늘 ${m.today}주 ${esc(weekTitle(m.today))} 넣음</div>
    <div class="row"><button class="btn grow" id="x">닫기</button><button class="btn grow" id="u">이 회원만 되돌리기</button></div>`, (el) => {
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#u').onclick = () => act(async () => {
      await api('POST', '/api/coach/lessons/undo', { memberIds: [m.id] });
      closeModal(); toast('되돌렸어요.'); redraw();
    });
  });
  let w = weekOf(m);
  openModal(`<h3>${esc(m.name)}</h3>
    <div class="muted small" style="margin-bottom:12px">${last}</div>
    <div class="row lstep"><button class="btn" id="p" aria-label="이전 주차">‹</button>
      <div class="grow lpick"><span class="lweek" id="lw"></span><b id="lt"></b></div>
      <button class="btn" id="n" aria-label="다음 주차">›</button></div>
    <div class="row" style="margin-top:14px"><button class="btn grow" id="off">${draft.off[m.id] ? '다시 넣기' : '오늘은 안 넣기'}</button><button class="btn primary grow" id="ok">확인</button></div>`, (el) => {
    const draw = () => { el.querySelector('#lw').textContent = `${w}주`; el.querySelector('#lt').textContent = weekTitle(w); };
    const move = (d) => { w = Math.max(1, Math.min(W().length, w + d)); draw(); };
    el.querySelector('#p').onclick = () => move(-1);
    el.querySelector('#n').onclick = () => move(1);
    el.querySelector('#off').onclick = () => { draft.off[m.id] = !draft.off[m.id]; closeModal(); redraw(); };
    el.querySelector('#ok').onclick = () => {
      if (w === m.next) delete draft.week[m.id]; else draft.week[m.id] = w;
      delete draft.off[m.id]; closeModal(); redraw();
    };
    draw();
  });
}
