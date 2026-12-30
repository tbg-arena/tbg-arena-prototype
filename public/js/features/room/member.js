// 마이룸 (싸이월드 미니룸 느낌): #/room = 내 방, #/room/<회원 id> = 다른 회원 방 구경 (읽기 전용)
//   방 그림: 진열장(대회 트로피 — 코치가 등록한 실제 대회만) · 걸린 샌드백 · 내 캐릭터(누르면 섀도우) — scene.js
//   아래 탭: [꾸미기] 배경 · 장식장 · 샌드백 · 가구 · 네온 바꾸기와 사기 · [옷장] 가진 옷 입어 보기 · 착용 (features/shop/member.js 패널) · [트로피] 진열 고르기
//   안 산 꾸미기 상품은 누르면 방에 놓아 볼 수 있고, 옮기고 돌려 본 그 자리 그대로 산다 (ctx.edit.buy). 옷 사기는 상점 화면(#/shop)
import { state } from '../../core/state.js';
import { $app, ask, esc, toast, vibrate, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { addPage, go } from '../../core/router.js';
import { tierMark } from '../fighter/components.js';
import { SFX } from '../../arena/sfx.js';
import { mountRoom, trophyCanvas, decorCanvas, decorArtsOf, thumbURL, nearestSpot, isFree, spotBox, RW, RH } from './scene.js';
import { roomHits, placeHits, bindHits, placedItems, NEON_SLOTS as MAX_NEON } from './furniture.js';
import { resetWear, wearer, tryStrip, wardrobePanel, bindWardrobe, bindTryStrip } from '../shop/member.js';

const TABS = [['decor', '꾸미기'], ['wardrobe', '옷장'], ['trophy', '트로피']];
let tab = 'decor';
let decorKind = 'furniture'; // 꾸미기에서 보고 있는 종류
let decorTry = {};       // 꾸미기에서 미리 바꿔 보는 것 { 종류: 상품 id } (화면에서만)
let spotsTry = {};       // 배치 모드 동안의 자리 { 가구 id | 'bag' | 'cabinet': { x, floor, dir } } (모드를 켤 때 지금 자리로 채움)

addPage('room', renderRoom, { needsId: false });

async function renderRoom(id) {
  const seq = state.seq;
  if (!id && state.role === 'coach') return go('#/'); // 코치는 방이 없음 (회원 방 구경만)
  let room, shop = null;
  try {
    // 주소에 내 id 를 넣어 열어도 서버가 mine 으로 알려 주면 내 방 (옷장 · 상점 정보도 불러옴)
    room = await api('GET', id ? `/api/room/${id}` : '/api/room');
    if (room.mine) shop = await api('GET', '/api/shop');
  } catch (e) { toast(e.message, true); return history.length > 1 ? history.back() : go('#/home'); }
  if (seq !== state.seq) return; // 그 사이 다른 화면으로 이동함
  const fresh = state.tab !== 'room';
  state.tab = 'room';
  if (fresh) { resetWear(); decorTry = {}; }
  spotsTry = {}; // 배치 모드는 화면을 새로 열면 꺼짐
  if (!TABS.some(([k]) => k === tab)) tab = 'wardrobe';
  const ctx = { room, shop, mine: room.mine };
  $app.innerHTML = `
    <div class="topbar"><span style="width:60px"></span>
      <div class="muted small ellipsis">${ctx.mine ? '마이룸' : `${esc(room.member.name)}님의 방`}</div>
      ${ctx.mine ? `<span class="coin room-coin" aria-label="코인"><i class="coin-ic"></i><b id="roomCoin">${room.coins}</b></span>` : '<span style="width:60px"></span>'}</div>
    <div class="page no-tabs room-page">
      ${stage()}
      <div id="editBar"></div>
      <div class="room-owner"><div class="grow" style="min-width:0"><b>${esc(room.member.name)}</b>${tierMark(room.member)}
          <span class="muted small">트로피 ${room.trophies.length}개</span>
          <div class="muted small">샌드백 · 캐릭터 · 가구를 눌러 보세요</div></div>
        ${ctx.mine ? '<button class="btn room-arrange" id="arrange">배치</button><button class="btn room-shop" data-go="#/shop">옷 상점</button>' : ''}</div>
      ${ctx.mine ? `<div id="tryStrip"></div>
        <div class="seg room-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
      <div id="roomPanel"></div>
    </div>
    <div class="backbar"><button class="btn block" id="back">← 돌아가기</button></div>`;
  // 내 방은 홈으로 (상점에서 돌아온 경우 뒤로 가기면 다시 상점이라), 남의 방은 들어온 화면으로
  document.getElementById('back').onclick = () => (ctx.mine ? go('#/home') : history.length > 1 ? history.back() : go('#/home'));
  document.querySelector('[data-go="#/shop"]')?.addEventListener('click', () => go('#/shop'));
  ctx.scene = mountRoom(document.getElementById('roomCv'), sceneState(ctx));
  bindStage(ctx);
  if (ctx.mine) document.getElementById('arrange').onclick = () => startEdit(ctx);
  if (ctx.mine) document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; endTry(ctx); }));
  paint(ctx);
  if (fresh) window.scrollTo(0, 0);
}

// ── 방 그림 + 누르는 칸 (furniture.js)
const stage = () => `<div class="room-stage"><canvas id="roomCv" class="room-cv" width="${RW}" height="${RH}" aria-hidden="true"></canvas>${roomHits()}</div>`;
const trophyById = (room) => new Map(room.trophies.map((t) => [t.id, t]));
const shelfTrophies = (room) => { const by = trophyById(room); return room.shelf.map((id) => (id && by.get(id)) || null); };
// 방에 그릴 꾸미기: 미리 바꿔 보는 게 있으면 그것, 아니면 지금 쓰는 것. 끄는 중인 것은 손가락 자리 그대로 (못 놓는 자리여도)
function decorArts(ctx) {
  const arts = decorArtsOf(ctx.room.decor, ctx.room.items || [], ctx.mine ? decorTry : {}, spotsTry), drag = ctx.edit?.drag;
  if (drag) { const f = arts.furniture.find((x) => x.id === drag.key); if (f) f.pos = drag.pos; else arts.spots[drag.key] = drag.pos; }
  return arts;
}
const selected = (ctx) => (ctx.edit && placedItems(decorArts(ctx)).find((x) => x.key === ctx.edit.sel)) || null;
const sceneState = (ctx) => ({
  who: ctx.mine ? wearer(ctx.room.member, ctx.shop) : ctx.room.member,
  decor: decorArts(ctx),
  shelf: shelfTrophies(ctx.room),
  combo: ctx.room.combo, // 샌드백을 누르면 치는 필살기 (없으면 원투)
  edit: ctx.edit ? { sel: selected(ctx), bad: !!ctx.edit.drag?.bad } : null,
});
function labelSlots(ctx) {
  shelfTrophies(ctx.room).forEach((t, i) => {
    const b = document.querySelector(`[data-slot="${i}"]`);
    if (b) b.setAttribute('aria-label', t ? `진열 ${i + 1}번: ${t.name}` : `진열 ${i + 1}번: 빈 칸`);
  });
  placeHits(document.querySelector('.room-stage'), decorArts(ctx), { slots: true, edit: ctx.edit && { sel: ctx.edit.sel, bad: ctx.edit.drag?.bad } });
}
function bindStage(ctx) {
  const redraw = () => { ctx.scene.set(sceneState(ctx)); labelSlots(ctx); };
  bindHits(document.querySelector('.room-stage'), {
    arts: () => decorArts(ctx),
    edit: () => !!ctx.edit,
    tap: (kind, b) => {
      if (kind === 'bag') ctx.scene.punch((i, n) => { const last = i === n - 1 && n > 1; SFX.play(last ? 'hit' : 'tap'); vibrate(last ? 25 : 12); }); // 마지막 펀치만 묵직하게
      else if (kind === 'char') { if (ctx.scene.shadow()) vibrate(8); }
      else if (kind === 'furniture') { if (ctx.scene.poke(b.dataset.furniture)) vibrate(8); }
      else if (kind === 'neon') { const n = decorArts(ctx).neon[Number(b.dataset.neon)]; if (n && ctx.scene.flick(n.id)) vibrate(8); }
      else if (kind === 'slot') tapSlot(ctx, Number(b.dataset.slot));
    },
    hold: ctx.mine ? (key) => { vibrate(15); startEdit(ctx, key); } : null,
    select: (key) => { if (ctx.edit.sel !== key) { ctx.edit.sel = key; redraw(); paintEdit(ctx); } },
    move: (key, pos, bad) => { ctx.edit.drag = { key, pos, bad }; redraw(); },
    drop: () => {
      const { key, pos, bad } = ctx.edit.drag || {};
      ctx.edit.drag = null;
      if (!key) return redraw();
      // 겹친 자리에서 손을 떼면 가장 가까운 빈자리로 (빈자리가 없으면 원래 자리)
      const all = placedItems(decorArts(ctx)), it = all.find((x) => x.key === key);
      const to = bad ? nearestSpot(it.style, pos, all.filter((x) => x.key !== key)) : pos;
      if (bad) toast(to ? '겹쳐서 가까운 빈자리에 놓았어요.' : '놓을 자리가 없어요.', !to);
      if (to) { spotsTry[key] = to; saveSpots(ctx); }
      redraw();
    },
  });
  labelSlots(ctx);
}
function tapSlot(ctx, i) {
  const t = shelfTrophies(ctx.room)[i];
  if (t) return trophyDetail(ctx, t);
  if (!ctx.mine) return;
  tab = 'trophy'; paint(ctx);
  toast(ctx.room.trophies.length ? '빈 칸이에요. 트로피 목록에서 「진열」을 눌러 채워요.' : '트로피는 대회에 나가면 코치가 등록해 줘요.');
}

// ── 배치 모드: 고르고 끌어서 옮기기 · 돌리기 · 치우기 · 다시 놓기. 바꿀 때마다 바로 저장
//   켤 때 지금 보이는 자리를 모두 고정(spotsTry) — 하나를 옮겨도 아직 안 옮긴 가구가 따라 움직이지 않게
const freeze = (ctx) => { spotsTry = Object.fromEntries(placedItems(decorArts(ctx)).map((x) => [x.key, x.pos])); };
function startEdit(ctx, key = null) {
  if (ctx.edit?.buy) ctx.edit = null; // 놓아 보던 것은 그만두고
  if (ctx.edit) return;
  decorTry = {}; spotsTry = {}; // 안 산 것 · 적용 안 한 것은 빼고 배치
  ctx.edit = { sel: key, drag: null };
  freeze(ctx); paint(ctx);
}
// 안 산 가구 · 네온 놓아 보기: 가장 가까운 빈자리에 놓고 바로 옮겨 볼 수 있게 (저장은 살 때 한 번에)
function startTry(ctx, it) {
  if (it.kind === 'neon' && ctx.room.decor.neon.length >= MAX_NEON) return toast(`네온은 ${MAX_NEON}개까지 걸 수 있어요. 하나를 떼고 걸어 보세요.`, true);
  spotsTry = {}; decorTry = { [it.kind]: it.id };
  const all = placedItems(decorArts(ctx)), me = all.find((x) => x.key === it.id);
  if (!me || !isFree(me.style, me.pos, all.filter((x) => x.key !== it.id))) { decorTry = {}; paint(ctx); return toast('놓을 자리가 없어요. 하나를 치워 주세요.', true); }
  ctx.edit = { sel: it.id, drag: null, buy: it };
  freeze(ctx); paint(ctx);
}
function endTry(ctx) { ctx.edit = null; decorTry = {}; spotsTry = {}; paint(ctx); }
function endEdit(ctx) { ctx.edit = null; paint(ctx); }
// 저장은 순서대로 (빠르게 여러 번 옮겨도 마지막 자리가 남게). 실패하면 저장된 자리로 되돌림
let saving = Promise.resolve();
function saveSpots(ctx) {
  const spots = { ...spotsTry };
  if (ctx.edit?.buy) delete spots[ctx.edit.buy.id]; // 아직 안 산 것은 살 때 같이 저장
  saving = saving.then(async () => {
    try { ctx.room = await api('PUT', '/api/room/spots', { spots }); }
    catch (e) { toast(e.message, true); spotsTry = {}; if (ctx.edit) freeze(ctx); if (ctx.scene && document.getElementById('roomPanel')) paint(ctx); }
  });
}
function rotate(ctx) {
  const all = placedItems(decorArts(ctx)), it = all.find((x) => x.key === ctx.edit.sel), dir = (it.pos.dir + 1) % 4;
  const x = it.pos.x + (spotBox(it.style, it.pos).w - spotBox(it.style, { ...it.pos, dir }).w) / 2; // 가운데를 기준으로 돌림
  const pos = nearestSpot(it.style, { x, floor: it.pos.floor, dir }, all.filter((o) => o.key !== it.key));
  if (!pos) return toast('돌릴 자리가 없어요. 주변을 비워 주세요.', true);
  spotsTry[it.key] = pos; vibrate(8); saveSpots(ctx); paint(ctx);
}
// 가구 치우기 · 다시 놓기 (서버가 놓임을 뒤집음). 다시 놓으면 빈자리를 찾아 고른 상태로
const toggleFurniture = (ctx, id, on) => act(async () => {
  await saving; // 옮긴 자리 저장이 먼저 끝나야 그 가구를 치울 수 있음
  const next = await api('POST', '/api/room/use', { itemId: id });
  if (!on) delete spotsTry[id];
  ctx.room = next; ctx.edit.sel = on ? id : null;
  freeze(ctx); if (on) saveSpots(ctx);
  paint(ctx);
});
function paintEdit(ctx) {
  const bar = document.getElementById('editBar'), it = selected(ctx);
  document.querySelector('.room-page').classList.toggle('arranging', !!ctx.edit && !ctx.edit.buy);
  if (!ctx.edit) { bar.innerHTML = ''; return; }
  const buy = ctx.edit.buy;
  if (buy) {
    bar.innerHTML = `<div class="edit-bar try-bar"><div class="row"><b class="grow ellipsis">${esc(buy.name)}</b><button class="btn sm" data-cancel>취소</button>
      ${buy.kind === 'furniture' ? '<button class="btn sm" data-rot>회전</button>' : ''}${buyButton(ctx, buy)}</div></div>`;
    bar.querySelector('[data-cancel]').onclick = () => endTry(ctx);
    bar.querySelector('[data-rot]')?.addEventListener('click', () => { ctx.edit.sel = buy.id; rotate(ctx); });
    bar.querySelector('[data-buy-decor]')?.addEventListener('click', () => buyDecor(ctx, buy, placedItems(decorArts(ctx)).find((x) => x.key === buy.id).pos));
    return;
  }
  const furniture = it && !['bag', 'cabinet'].includes(it.key), neon = it?.style === 'neon'; // 가구 · 네온은 치우기(떼기), 돌리기는 바닥 가구만
  const away = ctx.room.items.filter((x) => (x.kind === 'furniture' || x.kind === 'neon') && x.owned && !x.using);
  bar.innerHTML = `<div class="edit-bar">
      <div class="row"><div class="grow"><b>${it ? esc(it.name) : '배치 바꾸기'}</b><div class="muted small">${!it ? '옮길 것을 눌러서 끌어 보세요' : it.key === 'cabinet' ? '왼쪽 벽이나 오른쪽 벽으로 끌어 보세요' : neon ? '벽 위에서 끌어서 옮겨요' : '끌어서 옮겨요'}</div></div>
        ${neon ? '<button class="btn" data-away>떼기</button>' : furniture ? '<button class="btn" data-rot>회전</button><button class="btn" data-away>치우기</button>' : ''}</div>
      ${away.length ? `<div class="edit-away"><span class="muted small">치워 둔 가구 · 네온</span>${away.map((x) => `<button class="btn sm" data-back="${x.id}">＋ ${esc(x.name)}</button>`).join('')}</div>` : ''}
      <button class="btn primary block" data-done>완료</button></div>`;
  bar.querySelector('[data-rot]')?.addEventListener('click', () => rotate(ctx));
  bar.querySelector('[data-away]')?.addEventListener('click', () => toggleFurniture(ctx, it.key, false));
  bar.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => toggleFurniture(ctx, b.dataset.back, true)));
  bar.querySelector('[data-done]').onclick = () => endEdit(ctx);
}

// ── 탭 패널 · 입어 보는 중 줄 · 방을 다시 그림 (데이터는 그대로)
function paint(ctx) {
  ctx.scene.set(sceneState(ctx));
  labelSlots(ctx);
  paintEdit(ctx);
  const panel = document.getElementById('roomPanel');
  if (!ctx.mine) { panel.innerHTML = trophyPanel(ctx); bindTrophyPanel(panel, ctx); return; }
  document.getElementById('roomCoin').textContent = ctx.room.coins;
  document.querySelectorAll('[data-tab]').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  // 방 아래 줄: 지금 탭의 미리보기만 (다른 탭에서 입어 본 · 걸어 본 것은 방에 그대로 남음)
  const strip = document.getElementById('tryStrip');
  strip.innerHTML = tab === 'wardrobe' ? tryStrip(ctx.shop) : tab === 'decor' ? decorStrip(ctx) : '';
  const on = { repaint: () => paint(ctx), changed: (next) => { ctx.shop = next; ctx.room.coins = next.coins; paint(ctx); } };
  bindTryStrip(strip, ctx.shop, on);
  bindDecorStrip(strip, ctx);
  if (tab === 'wardrobe') { panel.innerHTML = wardrobePanel(ctx.room.member, ctx.shop); bindWardrobe(panel, ctx.room.member, ctx.shop, on); }
  else if (tab === 'trophy') { panel.innerHTML = trophyPanel(ctx); bindTrophyPanel(panel, ctx); }
  else { panel.innerHTML = decorPanel(ctx); bindDecorPanel(panel, ctx); }
}
// 서버가 돌려준 새 방 정보로 바꾸고 다시 그림 (코인은 옷 상점과 같이 씀)
function roomChanged(ctx, next) {
  ctx.room = next;
  if (ctx.shop) ctx.shop.coins = next.coins;
  paint(ctx);
}

// ── 트로피
const img = (cv, scale, cls = '') => `<img class="${cls}" src="${thumbURL(cv, scale)}" width="${cv.width * scale}" height="${cv.height * scale}" alt="" />`;
const trophySub = (t) => [t.placeLabel, t.date, t.division].filter(Boolean).join(' · ');
function trophyRow(ctx, t) {
  const at = ctx.room.shelf.indexOf(t.id);
  const btn = !ctx.mine ? '' : at >= 0 ? `<button class="btn sm" data-unshelf="${esc(t.id)}">내리기</button>` : `<button class="btn sm primary" data-shelf="${esc(t.id)}">진열</button>`;
  return `<div class="trophy-item ${at >= 0 ? 'shown' : ''}">
      <button class="trophy-open" data-trophy="${esc(t.id)}">
        <span class="trophy-thumb">${img(trophyCanvas(t), 2)}</span>
        <span class="grow trophy-text"><b class="tname">${esc(t.name)}</b><span class="muted small">${esc(trophySub(t))}</span>${at >= 0 ? `<span class="badge">진열 ${at + 1}</span>` : ""}</span><span class="chev" aria-hidden="true">›</span>
      </button>${btn}
    </div>`;
}
function trophyPanel(ctx) {
  const { room } = ctx;
  const shown = room.shelf.filter(Boolean).length;
  return `${ctx.mine ? `<div class="row" style="margin:4px 2px 10px"><span class="small grow">진열장 <b class="px">${shown}/${room.shelfSize}</b>${room.autoShelf ? ' · 자동 진열 중' : ''}</span>
      ${room.autoShelf ? '' : '<button class="btn sm" data-autoshelf>자동 진열로</button>'}</div>` : ''}
    <div class="section-title">대회 트로피 <span class="muted">${room.trophies.length}</span></div>
    ${room.trophies.length ? room.trophies.map((t) => trophyRow(ctx, t)).join('') : `<div class="card empty">${ctx.mine ? '트로피는 실제 대회에 나가야 받아요. 대회에 나가면 코치가 결과를 등록해 주고, 등록한 대회가 진열장에 트로피로 놓여요.' : '아직 받은 트로피가 없어요.'}</div>`}`;
}
function trophyDetail(ctx, t) {
  const at = ctx.room.shelf.indexOf(t.id);
  openModal(`<div class="trophy-detail">
      <div class="trophy-big">${img(trophyCanvas(t), 4)}</div>
      <div class="small muted">대회 트로피${at >= 0 ? ` · 진열 ${at + 1}번` : ''}</div>
      <h3 style="margin:4px 0 6px">${esc(t.name)}</h3>
      <div class="trophy-facts"><span class="trophy-place p${t.place}">${esc(t.placeLabel)}</span>${esc(t.date)}${t.division ? ` · ${esc(t.division)}` : ''}</div>
    </div>
    <div class="row" style="margin-top:14px"><button class="btn grow" id="x">닫기</button>
      ${ctx.mine ? (at >= 0 ? '<button class="btn grow" id="un">진열장에서 내리기</button>' : '<button class="btn primary grow" id="up">진열하기</button>') : ''}</div>`, (el) => {
    el.querySelector('#x').onclick = closeModal;
    el.querySelector('#un')?.addEventListener('click', () => { closeModal(); setShelf(ctx, ctx.room.shelf.map((id) => (id === t.id ? null : id))); });
    el.querySelector('#up')?.addEventListener('click', () => { closeModal(); putOnShelf(ctx, t); });
  });
}
function setShelf(ctx, shelf) {
  return act(async () => roomChanged(ctx, await api('PUT', '/api/room/shelf', { shelf })));
}
// 빈 칸이 있으면 첫 빈 칸에, 다 찼으면 바꿀 칸을 고르게
function putOnShelf(ctx, t) {
  const shelf = ctx.room.shelf.slice(), empty = shelf.indexOf(null);
  if (empty >= 0) { shelf[empty] = t.id; return setShelf(ctx, shelf); }
  const cur = shelfTrophies(ctx.room);
  openModal(`<h3>어느 칸과 바꿀까요?</h3><div class="muted small" style="margin-bottom:10px">「${esc(t.name)}」을(를) 놓을 칸을 골라 주세요.</div>
    <div class="slot-pick">${cur.map((c, i) => `<button data-pick="${i}"><span class="trophy-thumb">${c ? img(trophyCanvas(c), 2) : ''}</span><span class="small ellipsis">${i + 1}. ${c ? esc(c.name) : '빈 칸'}</span></button>`).join('')}</div>
    <button class="btn block" id="x" style="margin-top:12px">취소</button>`, (el) => {
    el.querySelector('#x').onclick = closeModal;
    el.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => { closeModal(); shelf[Number(b.dataset.pick)] = t.id; setShelf(ctx, shelf); }));
  });
}
function bindTrophyPanel(root, ctx) {
  const by = trophyById(ctx.room);
  root.querySelectorAll('[data-trophy]').forEach((b) => (b.onclick = () => trophyDetail(ctx, by.get(b.dataset.trophy))));
  root.querySelectorAll('[data-shelf]').forEach((b) => (b.onclick = () => putOnShelf(ctx, by.get(b.dataset.shelf))));
  root.querySelectorAll('[data-unshelf]').forEach((b) => (b.onclick = () => setShelf(ctx, ctx.room.shelf.map((id) => (id === b.dataset.unshelf ? null : id)))));
  root.querySelector('[data-autoshelf]')?.addEventListener('click', () => act(async () => {
    roomChanged(ctx, await api('PUT', '/api/room/shelf', { auto: true })); toast('최근 대회와 높은 기록부터 자동으로 진열해요.');
  }));
}

// ── 꾸미기: 가진 것은 누르면 바로 놓기 · 치우기 (배경 · 장식장 · 샌드백은 바꿔 보고 적용), 안 산 것은 방에 놓아 보고 산다
const lockText = (it) => it.require.filter((r) => !r.ok).map((r) => `${r.label} ${Math.min(r.have, r.need)}/${r.need}`).join(' · ');
function buyButton(ctx, it) {
  if (!it.unlocked) return `<button class="btn sm" disabled>${esc(lockText(it))}</button>`;
  const short = it.price - ctx.room.coins;
  return short > 0 ? `<button class="btn sm" disabled>${short}코인 부족</button>` : `<button class="btn sm primary" data-buy-decor><i class="coin-ic"></i>${it.price} 사기</button>`;
}
const buyDecor = (ctx, it, pos) => act(async () => {
  if (!await ask(`${it.name}, ${it.price}코인에 살까요?`, { ok: '사기' })) return;
  await saving; // 옮긴 다른 가구의 저장이 먼저 끝나야 자리가 어긋나지 않음
  const next = await api('POST', '/api/room/buy', { itemId: it.id, ...(pos ? { pos } : {}) });
  ctx.edit = null; decorTry = {}; spotsTry = {};
  roomChanged(ctx, next); vibrate(40);
  toast(next.full ? `${it.name} 구매! 벽이 꽉 차서 아직 걸지는 않았어요.` : `${it.name} 구매! 방에 놓았어요.`);
});
const kindName = (ctx, kind) => Object.fromEntries(ctx.room.kinds)[kind];
const tried = (ctx) => Object.entries(decorTry).map(([kind, id]) => ctx.room.items.find((it) => it.id === id && it.kind === kind)).filter((it) => it && !it.using);
function decorPanel(ctx) {
  const items = ctx.room.items.filter((it) => it.kind === decorKind).sort((a, b) => b.owned - a.owned), multi = Array.isArray(ctx.room.decor[decorKind]);
  return `<div class="seg shop-cats" style="grid-template-columns:repeat(${ctx.room.kinds.length},1fr)">${ctx.room.kinds.map(([k, l]) => `<button data-kind="${k}" class="${decorKind === k ? 'on' : ''}" aria-pressed="${decorKind === k}">${esc(l)}</button>`).join('')}</div>
    <div class="ward-grid">${items.map((it) => {
      const trying = decorTry[it.kind] === it.id && !it.using;
      return `<button class="ward-cell decor-cell ${decorKind} ${it.using ? 'on' : ''} ${trying ? 'try' : ''} ${it.owned || it.unlocked ? '' : 'locked'}" data-decor="${it.id}" aria-pressed="${it.using || trying}">
        ${img(decorCanvas(it.kind, it.art), 1)}<span>${esc(it.name)}</span>
        <em>${it.using ? (multi ? '놓음' : '쓰는 중') : it.owned ? '보유' : it.unlocked ? `<i class="coin-ic"></i>${it.price}` : esc(lockText(it))}</em></button>`;
    }).join('')}</div>`;
}
function decorStrip(ctx) {
  const t = tried(ctx), one = t.find((it) => !it.owned);
  if (!t.length || ctx.edit?.buy) return '';
  if (one) return `<div class="try-strip"><b class="grow ellipsis">${esc(one.name)}</b><button class="btn sm" data-decor-off>취소</button>${buyButton(ctx, one)}</div>`;
  return `<div class="try-strip"><div class="grow" style="min-width:0"><div class="small muted">바꿔 보는 중 · ${t.length}개</div>
      <b class="small ellipsis" style="display:block">${t.map((it) => `${esc(kindName(ctx, it.kind))} ${esc(it.name)}`).join(' · ')}</b></div>
    <button class="btn sm" data-decor-off>되돌리기</button><button class="btn sm primary" data-decor-apply>적용</button></div>`;
}
function bindDecorStrip(root, ctx) {
  root.querySelector('[data-decor-off]')?.addEventListener('click', () => { decorTry = {}; paint(ctx); });
  root.querySelector('[data-buy-decor]')?.addEventListener('click', () => buyDecor(ctx, tried(ctx).find((it) => !it.owned)));
  root.querySelector('[data-decor-apply]')?.addEventListener('click', () => act(async () => {
    let next = null;
    for (const it of tried(ctx)) next = await api('POST', '/api/room/use', { itemId: it.id });
    decorTry = {};
    if (next) roomChanged(ctx, next);
    toast('방을 바꿨어요.');
  }));
}
function bindDecorPanel(root, ctx) {
  root.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => { decorKind = b.dataset.kind; endTry(ctx); }));
  root.querySelectorAll('[data-decor]').forEach((el) => (el.onclick = () => {
    const it = ctx.room.items.find((x) => x.id === el.dataset.decor);
    if (ctx.edit?.buy) { const same = ctx.edit.buy.id === it.id; endTry(ctx); if (same) return; }
    if (!it.owned && Array.isArray(ctx.room.decor[it.kind])) return startTry(ctx, it);
    if (Array.isArray(ctx.room.decor[it.kind])) { // 가진 가구: 눌러서 바로 놓기 · 치우기
      return act(async () => { roomChanged(ctx, await api('POST', '/api/room/use', { itemId: it.id })); toast(it.using ? `${it.name} 치웠어요.` : `${it.name} 놓았어요.`); });
    }
    decorTry = decorTry[it.kind] === it.id || it.using ? {} : { [it.kind]: it.id }; // 하나씩 바꿔 봄
    paint(ctx);
  }));
}
