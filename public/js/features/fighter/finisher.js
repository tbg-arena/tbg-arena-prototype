// 필살기 콤보 (회원당 1개): 내 기술을 순서대로 엮어 저장. 경기 막판에 한 번, 첫 펀치가 맞으면 끝까지 들어간다
import { state } from '../../core/state.js';
import { esc, toast, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { route } from '../../core/router.js';
import { comboRing } from '../../arena/combo-ring.js';

// 저장된 필살기를 기술 목록으로 (지워진 기술은 빠짐, 하나도 없으면 null)
export function finisherOf(me) {
  const byId = new Map(me.skills.map((s) => [s.id, s]));
  const c = (me.member.finisher || []).map((id) => byId.get(id)).filter(Boolean);
  return c.length ? c : null;
}

// 콤보 짜기 칸 (필살기 화면 · 도전장 창 공용): 기술을 누르면 링에서 바로 치고 콤보에 쌓인다. 쌓인 것을 누르면 빠진다
// draft = 기술 id 목록 (눌러서 채워짐), onChange = 바뀔 때마다. 링과 쌓인 콤보는 스크롤해도 위에 붙어 있음 (combos.css .fin-stage)
const GROUPS = ['attack', 'defense', 'step'];
export function mountCombo(box, me, draft, { empty, onChange }) {
  const L = state.meta.finLen, C = state.meta.categories, cats = Object.keys(C);
  const groupOf = (s) => C[s.category].group;
  const picks = me.skills.filter((s) => C[s.category]) // 공격 → 방어 → 스텝, 같은 분류는 숙련 높은 순
    .sort((a, b) => GROUPS.indexOf(groupOf(a)) - GROUPS.indexOf(groupOf(b)) || cats.indexOf(a.category) - cats.indexOf(b.category) || b.mastery - a.mastery);
  if (!picks.length) { box.innerHTML = '<div class="card empty">배운 기술이 없어요. 코치에게 기술 등록을 받으세요.</div>'; return; }
  box.innerHTML = `<div class="fin-stage"><canvas aria-hidden="true"></canvas>
      <div class="fin-line" aria-live="polite"></div>
      <div class="row"><button type="button" class="btn sm" data-clear>비우기</button><span class="muted small grow center" data-tip></span><button type="button" class="btn sm primary" data-play>콤보 치기</button></div></div>
    <div class="fin-pad">${picks.map((s) => `<button type="button" class="${groupOf(s)}" data-id="${s.id}">${esc(s.name)}<span class="px" aria-label="숙련 ${s.mastery}">${s.mastery}</span></button>`).join('')}</div><div class="fin-more small" aria-hidden="true">밀어서 더 보기 ▾</div>`;
  const $ = (q) => box.querySelector(q);
  // 창은 안 움직이고 기술 목록만 줄 단위로 넘어감: 남는 높이에 온전히 들어가는 줄 수만큼만 보여서, 버튼이 반만 보이는 일이 없음
  const pad = $('.fin-pad'), more = $('.fin-more'), sheet = box.closest('.sheet'), ROW = 48, GAP = 5;
  const atEnd = () => more.classList.toggle('end', pad.scrollTop + pad.clientHeight >= pad.scrollHeight - 4);
  const fit = () => {
    if (!sheet || !pad.offsetWidth) return; // 접혀 있음
    const all = Math.ceil(picks.length / 4), now = pad.clientHeight, room = innerHeight * 0.96 - (sheet.scrollHeight - now);
    const rows = Math.max(2, Math.min(all, Math.floor((room + GAP) / (ROW + GAP)))), h = rows * (ROW + GAP) - GAP;
    if (h !== now) pad.style.height = `${h}px`;
    more.classList.toggle('hidden', rows >= all); atEnd();
  };
  pad.onscroll = atEnd; new ResizeObserver(() => requestAnimationFrame(fit)).observe(box); window.addEventListener('resize', function again() { if (box.isConnected) fit(); else window.removeEventListener('resize', again); });
  const ring = comboRing($('canvas'), me.member, state.meta);
  let tips = []; // 비어 있을 때 보여 줄 추천 콤비 (배운 기술로만 된 것)
  const listOf = (ids) => ids.map((id) => picks.find((s) => s.id === id)).filter(Boolean);
  const changed = () => { draw(); box.dispatchEvent(new Event('input', { bubbles: true })); }; // '입력 중'으로 (openModal)
  const draw = () => {
    const list = listOf(draft), full = draft.length >= L.max;
    let n = 0;
    $('.fin-line').innerHTML = list.length
      ? list.map((s, i) => { const g = groupOf(s); return `<button type="button" class="${g} ${g === 'attack' && ++n > L.full ? 'weak' : ''}" data-x="${i}" aria-label="${i + 1}번째 ${esc(s.name)} 빼기">${esc(s.name)}</button>`; }).join('')
      : `<span class="muted small">${tips.length ? '기술을 누르거나 추천으로 시작해요' : '아래 기술을 눌러 이어 붙여요'}</span>${tips.map((ids, i) => `<button type="button" class="tip ellipsis" data-tipno="${i}">${listOf(ids).map((s) => esc(s.name)).join(' · ')}</button>`).join('')}`;
    $('.fin-line').scrollTop = 1e4;
    $('[data-tip]').textContent = !list.length ? empty : `${draft.length}/${L.max} · ${n > L.full ? '흐린 펀치는 약해져요' : '누르면 빠져요'}`;
    $('[data-clear]').disabled = $('[data-play]').disabled = !list.length;
    box.querySelectorAll('.fin-pad button').forEach((b) => { b.disabled = full; });
    box.querySelectorAll('[data-x]').forEach((b) => (b.onclick = () => { draft.splice(0, draft.length, ...list.filter((_, i) => i !== +b.dataset.x).map((s) => s.id)); changed(); }));
    box.querySelectorAll('[data-tipno]').forEach((b) => (b.onclick = () => { draft.push(...tips[b.dataset.tipno]); changed(); ring.combo(listOf(draft)); }));
    onChange?.();
  };
  box.querySelectorAll('.fin-pad button').forEach((b) => (b.onclick = () => { draft.push(b.dataset.id); changed(); ring.hit(picks.find((s) => s.id === b.dataset.id)); }));
  $('[data-clear]').onclick = () => { draft.length = 0; changed(); };
  $('[data-play]').onclick = () => ring.combo(listOf(draft));
  draw();
  api('GET', '/api/me/combos').then((all) => { // 추천은 없어도 짤 수 있으므로 실패하면 안 보여 줌
    tips = all.filter((c) => c.open && c.hits >= 3 && c.hits <= L.full).slice(0, 1).map((c) => c.ids);
    if (!draft.length && box.isConnected) draw();
  }).catch((e) => console.error(e));
}

// 콤보를 칸으로 (디펜스 · 스텝은 점선). 6번째 펀치 뒤로는 흐리게 + 안내
export function comboChips(list) {
  const full = state.meta.finLen.full;
  let n = 0;
  const chips = list.map((s) => {
    const g = state.meta.categories[s.category].group, weak = g === 'attack' && ++n > full;
    return `<span class="cmb-p ${g} ${weak ? 'weak' : ''}">${esc(s.name)}</span>`;
  }).join('');
  return `<div class="cmb-parts">${chips}</div>${n > full ? `<div class="muted small">${full + 1}번째 펀치부터는 갈수록 약해져요</div>` : ''}`;
}

// 도전 · 수락 창의 '이번 경기 필살기'. pick = 고르던 상태 { mine, draft, save } (창을 다시 열 때 이어서 하도록 여기에 적어 둔다). 반환: 보낼 값 { finisher, saveFinisher } 을 돌려주는 함수
export function mountFightFinisher(box, me, pick = {}) {
  const own = finisherOf(me), draft = (pick.draft ||= []);
  pick.mine = pick.mine !== false; // true = 저장된 필살기 그대로 (없으면 필살기 없이), false = 새로 짜기 (누르면 펼쳐짐)
  box.innerHTML = `<label class="field">이번 경기 필살기</label>
    <div class="seg two" style="margin-bottom:10px"><button type="button" data-m="own">${own ? '내 필살기 그대로' : '필살기 없이'}</button><button type="button" data-m="new">새로 짜기</button></div>
    ${own ? `<div data-own class="card fin-draft">${comboChips(own)}</div>` : ''}
    <div data-new><div data-combo></div>
      <label class="row switch-row" style="margin-top:12px"><span class="small grow">내 필살기로도 저장</span><input type="checkbox" class="switch" role="switch" data-save /></label></div>`;
  const $ = (q) => box.querySelector(q);
  const paint = () => {
    box.closest('.sheet')?.classList.toggle('composing', !pick.mine);
    $('[data-own]')?.classList.toggle('hidden', !pick.mine); $('[data-new]').classList.toggle('hidden', pick.mine);
    box.querySelectorAll('[data-m]').forEach((b) => { const on = (b.dataset.m === 'own') === pick.mine; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  };
  mountCombo($('[data-combo]'), me, draft, { empty: '비우면 필살기 없이 싸워요', onChange: () => { $('[data-save]').disabled = !draft.length; } });
  box.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { pick.mine = b.dataset.m === 'own'; paint(); }));
  $('[data-save]').checked = !!pick.save;
  $('[data-save]').onchange = (e) => { pick.save = e.target.checked; };
  paint();
  return () => (pick.mine ? { finisher: own ? own.map((s) => s.id) : null } : { finisher: draft.length ? draft : null, saveFinisher: !!pick.save });
}

export function finisherModal(me) {
  const L = state.meta.finLen, draft = finisherOf(me)?.map((s) => s.id) || [];
  openModal(`
    <h3>필살기 콤보</h3>
    <div class="muted small" style="margin-bottom:10px">경기 막판에 한 번 터져요. 피한 다음 펀치는 더 세고, 7번째 펀치부터는 약해져요.</div>
    <div id="c-combo"></div>
    <div class="row sheet-act"><button class="btn grow" id="x">닫기</button><button class="btn primary grow" id="ok">저장</button></div>`, (el) => {
    el.classList.add('composing');
    const ok = el.querySelector('#ok');
    mountCombo(el.querySelector('#c-combo'), me, draft, { empty: '비우고 저장하면 해제돼요', onChange: () => { ok.disabled = draft.length > 0 && draft.length < L.min; } });
    el.querySelector('#x').onclick = closeModal;
    ok.onclick = () => act(async () => {
      await api('PUT', '/api/me/finisher', { finisher: draft.length ? draft : null });
      closeModal(); toast(draft.length ? '필살기를 저장했어요.' : '필살기를 해제했어요.'); route();
    });
  });
}
