// 필살기 콤보 (회원당 1개): 내 기술을 순서대로 엮어 저장. 경기 막판에 한 번, 첫 펀치가 맞으면 끝까지 들어간다
import { state } from '../../core/state.js';
import { esc, toast, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { route } from '../../core/router.js';

// 저장된 필살기를 기술 목록으로 (지워진 기술은 빠짐, 하나도 없으면 null)
export function finisherOf(me) {
  const byId = new Map(me.skills.map((s) => [s.id, s]));
  const c = (me.member.finisher || []).map((id) => byId.get(id)).filter(Boolean);
  return c.length ? c : null;
}

// 콤보 짜기 칸 (필살기 화면 · 도전장 창 공용). draft = 기술 id 목록 (눌러서 채워짐), onChange = 바뀔 때마다
export function mountCombo(box, me, draft, { empty, onChange }) {
  const L = state.meta.finLen, C = state.meta.categories;
  const picks = me.skills.filter((s) => C[s.category]); // 공격 + 방어 + 스텝 기술
  if (!picks.length) { box.innerHTML = '<div class="card empty">배운 기술이 없어요. 코치에게 기술 등록을 받으세요.</div>'; return; }
  // 분류 탭: 기술 있는 첫 분류부터. 탭 안에서는 숙련 높은 순
  let tab = Object.keys(C).find((k) => picks.some((s) => s.category === k));
  box.innerHTML = `<div class="card fin-draft"></div>
    <div class="seg fin-cat">${Object.entries(C).map(([k, v]) => `<button data-c="${k}" ${picks.some((s) => s.category === k) ? '' : 'disabled'}>${v.icon}<br/>${esc(v.label)}</button>`).join('')}</div>
    <div class="seg fin-pick"></div>
    <div class="row" style="margin-top:12px;gap:8px"><button class="btn sm grow" data-undo>한 칸 지우기</button><button class="btn sm grow" data-clear>전부 지우기</button></div>`;
  const $ = (q) => box.querySelector(q);
  const draw = () => {
    const list = draft.map((id) => picks.find((s) => s.id === id)).filter(Boolean);
    $('.fin-draft').innerHTML = list.length ? comboChips(list) : `<span class="muted small">${empty}</span>`;
    box.querySelectorAll('.fin-cat button').forEach((b) => b.classList.toggle('on', b.dataset.c === tab));
    $('.fin-pick').innerHTML = picks.filter((s) => s.category === tab).sort((a, b) => b.mastery - a.mastery)
      .map((s) => `<button data-id="${s.id}" ${draft.length >= L.max ? 'disabled' : ''}>${esc(s.name)} <span class="px" style="opacity:.6">${s.mastery}</span></button>`).join('');
    box.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => { draft.push(b.dataset.id); draw(); }));
    onChange?.();
  };
  box.querySelectorAll('.fin-cat button').forEach((b) => (b.onclick = () => { tab = b.dataset.c; draw(); }));
  $('[data-undo]').onclick = () => { draft.pop(); draw(); };
  $('[data-clear]').onclick = () => { draft.length = 0; draw(); };
  draw();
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
  pick.mine = !!own && pick.mine !== false;
  box.innerHTML = `<label class="field">이번 경기 필살기</label>
    ${own ? `<div class="seg two" style="margin-bottom:10px"><button type="button" data-m="own">내 필살기 그대로</button><button type="button" data-m="new">새로 짜기</button></div>
    <div data-own class="card fin-draft">${comboChips(own)}</div>` : ''}
    <div data-new><div data-combo></div>
      <label class="row switch-row" style="margin-top:12px"><span class="small grow">내 필살기로도 저장</span><input type="checkbox" class="switch" role="switch" data-save /></label></div>`;
  const $ = (q) => box.querySelector(q);
  const paint = () => {
    $('[data-own]')?.classList.toggle('hidden', !pick.mine); $('[data-new]').classList.toggle('hidden', pick.mine);
    box.querySelectorAll('[data-m]').forEach((b) => { const on = (b.dataset.m === 'own') === pick.mine; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  };
  mountCombo($('[data-combo]'), me, draft, { empty: '기술을 순서대로 누르세요. 비워 두면 필살기 없이 싸워요', onChange: () => { $('[data-save]').disabled = !draft.length; } });
  box.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { pick.mine = b.dataset.m === 'own'; paint(); }));
  $('[data-save]').checked = !!pick.save;
  $('[data-save]').onchange = (e) => { pick.save = e.target.checked; };
  paint();
  return () => (pick.mine ? { finisher: own.map((s) => s.id) } : { finisher: draft.length ? draft : null, saveFinisher: !!pick.save });
}

export function finisherModal(me) {
  const L = state.meta.finLen, draft = finisherOf(me)?.map((s) => s.id) || [];
  openModal(`
    <h3>필살기 콤보</h3>
    <div class="muted small" style="margin-bottom:10px">경기 막판(3라운드 후반이나 둘 중 한 명이 지쳤을 때) 한 번 터져요. 첫 펀치가 맞으면 끝까지 들어가고, 나보다 센 상대일수록 더 세게 들어가요. 방어 동작 바로 다음 펀치도 더 세요. ${L.full + 1}번째 펀치부터는 갈수록 약해져요.</div>
    <label class="field">기술을 순서대로 누르세요 (${L.min}개 이상 · 방어·스텝만으로도 돼요)</label>
    <div id="c-combo"></div>
    <div class="row" style="margin-top:14px"><button class="btn grow" id="x">닫기</button><button class="btn primary grow" id="ok">저장</button></div>`, (el) => {
    const ok = el.querySelector('#ok');
    mountCombo(el.querySelector('#c-combo'), me, draft, { empty: '비워 두고 저장하면 필살기가 해제돼요', onChange: () => { ok.disabled = draft.length > 0 && draft.length < L.min; } });
    el.querySelector('#x').onclick = closeModal;
    ok.onclick = () => act(async () => {
      await api('PUT', '/api/me/finisher', { finisher: draft.length ? draft : null });
      closeModal(); toast(draft.length ? '필살기를 저장했어요.' : '필살기를 해제했어요.'); route();
    });
  });
}
