// 마이룸 (싸이월드 미니룸 느낌): #/room = 내 방, #/room/<회원 id> = 다른 회원 방 구경 (읽기 전용)
//   방 그림: 진열장(대회 트로피 — 코치가 등록한 실제 대회만) · 걸린 샌드백 · 내 캐릭터(누르면 섀도우) — scene.js
//   아래 탭: [옷장] 가진 옷 입어 보기 · 착용 (features/shop/member.js 패널) · [트로피] 진열 고르기 · [꾸미기] 가진 배경 · 장식장 · 샌드백 · 가구 바꾸기
//   사는 건 「상점」 버튼 → 상점 화면(#/shop, features/shop/member.js)에서만
import { state } from '../../core/state.js';
import { $app, esc, toast, vibrate, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { addPage, go } from '../../core/router.js';
import { tierMark } from '../fighter/components.js';
import { SFX } from '../../arena/sfx.js';
import { mountRoom, trophyCanvas, decorCanvas, decorArtsOf, furnitureBox, fitSpot, thumbURL, LAYOUT, RW, RH } from './scene.js';
import { resetWear, wearer, tryStrip, wardrobePanel, bindWardrobe, bindTryStrip } from '../shop/member.js';

const TABS = [['wardrobe', '옷장'], ['trophy', '트로피'], ['decor', '꾸미기']];
let tab = 'wardrobe';
let decorKind = 'theme'; // 꾸미기에서 보고 있는 종류 (theme · cabinet · bag)
let decorTry = {};       // 꾸미기에서 미리 바꿔 보는 것 { 종류: 상품 id } (화면에서만)
let spotsTry = {};       // 옮겨서 저장 중인 가구 자리 { 가구 id: { x, floor } } (저장되면 서버 값으로)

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
  if (fresh) { resetWear(); decorTry = {}; spotsTry = {}; }
  if (!TABS.some(([k]) => k === tab)) tab = 'wardrobe';
  const ctx = { room, shop, mine: room.mine };
  $app.innerHTML = `
    <div class="topbar"><span style="width:60px"></span>
      <div class="muted small ellipsis">${ctx.mine ? '마이룸' : `${esc(room.member.name)}님의 방`}</div>
      ${ctx.mine ? `<span class="coin room-coin" aria-label="코인">COIN <b id="roomCoin">${room.coins}</b></span>` : '<span style="width:60px"></span>'}</div>
    <div class="page no-tabs room-page">
      ${stage(room)}
      <div class="room-owner"><div class="grow" style="min-width:0"><b>${esc(room.member.name)}</b>${tierMark(room.member)}
          <span class="muted small">트로피 ${room.trophies.length}개</span>
          <div class="muted small">샌드백 · 캐릭터 · 가구를 눌러 보세요</div></div>
        ${ctx.mine ? '<button class="btn primary room-shop" data-go="#/shop">상점 <span class="px">SHOP</span></button>' : ''}</div>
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
  if (ctx.mine) document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; paint(ctx); }));
  paint(ctx);
  if (fresh) window.scrollTo(0, 0);
}

// ── 방 그림 + 누르는 칸 (진열장 6칸 · 샌드백) — 그림 좌표(LAYOUT)를 % 로 바꿔 캔버스 위에 겹친다
const pct = (r) => `left:${(r.x / RW) * 100}%;top:${(r.y / RH) * 100}%;width:${(r.w / RW) * 100}%;height:${(r.h / RH) * 100}%`;
function stage(room) {
  return `<div class="room-stage">
      <canvas id="roomCv" class="room-cv" width="${RW}" height="${RH}" aria-hidden="true"></canvas>
      ${LAYOUT.shelf.map((r, i) => `<button class="room-hit" style="${pct(r)}" data-slot="${i}"></button>`).join('')}
      <button class="room-hit bag" style="${pct(LAYOUT.bag.hit)}" data-bag aria-label="샌드백 치기"></button>
      ${Object.keys(LAYOUT.furniture).map((st) => `<button class="room-hit" style="${pct(furnitureBox(st))}" data-furniture="${st}" hidden></button>`).join('')}
      <button class="room-hit" style="${pct(LAYOUT.char.hit)}" data-char aria-label="섀도우 복싱"></button>
    </div>`;
}
const trophyById = (room) => new Map(room.trophies.map((t) => [t.id, t]));
const shelfTrophies = (room) => { const by = trophyById(room); return room.shelf.map((id) => (id && by.get(id)) || null); };
// 방에 그릴 꾸미기: 미리 바꿔 보는 게 있으면 그것, 아니면 지금 쓰는 것
// 옮기는 중인 가구 자리를 방 정보에 덮어씀
const withSpots = (decor) => ({ ...decor, furniture: (decor.furniture || []).map((d) => (spotsTry[d.id] ? { ...d, pos: spotsTry[d.id] } : d)) });
const decorArts = (ctx) => decorArtsOf(ctx.mine ? withSpots(ctx.room.decor) : ctx.room.decor, ctx.room.items || [], ctx.mine ? decorTry : {});
// 가구를 옮기는 때 = 내 방에서 「꾸미기」 탭을 연 동안 (그동안은 가구를 눌러도 동작 없음 — 누르기 · 끌기가 겹치지 않게)
const movable = (ctx) => ctx.mine && tab === 'decor';
// 방에 놓인 가구: style → { id, name, pos(지금 자리, 기본이면 null) }
const placedOf = (ctx) => new Map(withSpots(ctx.room.decor).furniture.map((d) => [d.art?.style, d]));
const sceneState = (ctx) => ({
  who: ctx.mine ? wearer(ctx.room.member, ctx.shop) : ctx.room.member,
  decor: decorArts(ctx),
  shelf: shelfTrophies(ctx.room),
  combo: ctx.room.combo, // 샌드백을 누르면 치는 필살기 (없으면 원투)
});
function labelSlots(ctx) {
  shelfTrophies(ctx.room).forEach((t, i) => {
    const b = document.querySelector(`[data-slot="${i}"]`);
    if (b) b.setAttribute('aria-label', t ? `진열 ${i + 1}번: ${t.name}` : `진열 ${i + 1}번: 빈 칸`);
  });
  // 놓인 가구만 누를 수 있게 (가구 상품 이름을 버튼 이름으로) · 누르는 칸도 가구 자리를 따라감
  const placed = placedOf(ctx), moving = movable(ctx);
  document.querySelector('.room-stage')?.classList.toggle('moving', moving);
  document.querySelectorAll('[data-furniture]').forEach((b) => {
    const d = placed.get(b.dataset.furniture);
    b.hidden = !d;
    b.style.cssText = pct(furnitureBox(b.dataset.furniture, d?.pos));
    b.setAttribute('aria-label', d ? (moving ? `${d.name} 옮기기 (끌거나 방향키)` : d.name) : '가구');
  });
}
function bindStage(ctx) {
  document.querySelector('[data-bag]').onclick = () => {
    ctx.scene.punch((i, n) => { const last = i === n - 1 && n > 1; SFX.play(last ? 'hit' : 'tap'); vibrate(last ? 25 : 12); }); // 마지막 펀치만 묵직하게
  };
  document.querySelector('[data-char]').onclick = () => { if (ctx.scene.shadow()) vibrate(8); };
  document.querySelectorAll('[data-furniture]').forEach((b) => bindFurniture(b, ctx));
  document.querySelectorAll('[data-slot]').forEach((b) => (b.onclick = () => {
    const t = shelfTrophies(ctx.room)[Number(b.dataset.slot)];
    if (t) return trophyDetail(ctx, t);
    if (!ctx.mine) return;
    tab = 'trophy'; paint(ctx);
    toast(ctx.room.trophies.length ? '빈 칸이에요. 트로피 목록에서 「진열」을 눌러 채워요.' : '트로피는 대회에 나가면 코치가 등록해 줘요.');
  }));
  labelSlots(ctx);
}

// ── 가구: 평소엔 누르면 동작, 꾸미기 탭에선 끌거나(6px 넘게 움직이면 끌기) 방향키로 옮기고 바로 저장
//   놓을 수 없는 자리면 마지막으로 놓을 수 있던 자리에 멈춤
function moveFurniture(ctx, st, raw) {
  const d = placedOf(ctx).get(st), p = d && fitSpot(st, raw);
  if (!p?.ok) return;
  spotsTry[d.id] = { x: p.x, floor: p.floor };
  ctx.scene.set({ decor: decorArts(ctx) });
  labelSlots(ctx);
}
// 옮긴 자리 저장 (act 는 다른 요청 중이면 건너뛰어서 따로) — 실패하면 원래 자리로. 그 사이 또 옮겼으면 그 자리는 남겨 둠
async function saveSpot(ctx, id) {
  const spot = spotsTry[id];
  if (!spot) return;
  try { roomChanged(ctx, await api('PUT', '/api/room/spots', { spots: { [id]: spot } })); }
  catch (e) { toast(e.message, true); }
  finally { if (spotsTry[id] === spot) { delete spotsTry[id]; paint(ctx); } }
}
let keySave = 0;
function bindFurniture(b, ctx) {
  const st = b.dataset.furniture, posOf = () => placedOf(ctx).get(st)?.pos || LAYOUT.furniture[st];
  b.onclick = () => { if (!movable(ctx) && ctx.scene.poke(st)) vibrate(8); };
  b.onpointerdown = (e) => {
    if (!movable(ctx)) return;
    b.setPointerCapture(e.pointerId);
    const k = RW / b.parentElement.clientWidth, x0 = e.clientX, y0 = e.clientY, from = posOf(); // 화면 px → 방 그림 점
    let dragged = false;
    b.onpointermove = (m) => {
      if (!dragged && Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return;
      dragged = true;
      moveFurniture(ctx, st, { x: from.x + (m.clientX - x0) * k, floor: from.floor + (m.clientY - y0) * k });
    };
    b.onpointerup = b.onpointercancel = () => {
      b.onpointermove = null;
      if (dragged) saveSpot(ctx, placedOf(ctx).get(st)?.id);
    };
  };
  b.onkeydown = (e) => {
    const step = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
    if (!movable(ctx) || !step) return;
    e.preventDefault();
    const p = posOf();
    moveFurniture(ctx, st, { x: p.x + step[0], floor: p.floor + step[1] });
    clearTimeout(keySave); keySave = setTimeout(() => saveSpot(ctx, placedOf(ctx).get(st)?.id), 500); // 방향키는 멈추면 저장
  };
}

// ── 탭 패널 · 입어 보는 중 줄 · 방을 다시 그림 (데이터는 그대로)
function paint(ctx) {
  ctx.scene.set(sceneState(ctx));
  labelSlots(ctx);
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

// ── 꾸미기: 가진 배경 · 장식장 · 샌드백 (누르면 방에 미리 바꿔 봄 → 적용). 새 상품은 상점의 마이룸 꾸미기 칸에서
const kindName = (ctx, kind) => Object.fromEntries(ctx.room.kinds)[kind];
const tried = (ctx) => Object.entries(decorTry).map(([kind, id]) => ctx.room.items.find((it) => it.id === id && it.kind === kind)).filter((it) => it && !it.using);
function decorPanel(ctx) {
  const mine = ctx.room.items.filter((it) => it.kind === decorKind && it.owned);
  return `<div class="seg shop-cats" style="grid-template-columns:repeat(${ctx.room.kinds.length},1fr)">${ctx.room.kinds.map(([k, l]) => `<button data-kind="${k}" class="${decorKind === k ? 'on' : ''}" aria-pressed="${decorKind === k}">${esc(l)}</button>`).join('')}</div>
    <div class="ward-grid">${mine.map((it) => {
      const trying = decorTry[it.kind] === it.id && !it.using;
      return `<button class="ward-cell decor-cell ${decorKind} ${it.using ? 'on' : ''} ${trying ? 'try' : ''}" data-decor="${it.id}" aria-pressed="${it.using || trying}">
        ${img(decorCanvas(it.kind, it.art), 1)}<span>${esc(it.name)}</span>${it.using ? '<i class="px">ON</i>' : ''}</button>`;
    }).join('')}</div>
    <div class="row" style="margin-top:10px"><span class="muted small grow">${!Array.isArray(ctx.room.decor[decorKind]) ? '눌러서 방에 바꿔 보고, 적용을 눌러 바꿔요.' : '눌러서 방에 놓거나 치워요. 놓인 가구는 위 방에서 끌어서 옮겨요.'} 새 ${esc(kindName(ctx, decorKind))} 상품은 상점에서.</span><button class="btn sm" data-go-shop>상점</button></div>`;
}
function decorStrip(ctx) {
  const t = tried(ctx);
  if (!t.length) return '';
  return `<div class="try-strip"><div class="grow" style="min-width:0"><div class="small muted">바꿔 보는 중 · ${t.length}개</div>
      <b class="small ellipsis" style="display:block">${t.map((it) => `${esc(kindName(ctx, it.kind))} ${esc(it.name)}`).join(' · ')}</b></div>
    <button class="btn sm" data-decor-off>되돌리기</button><button class="btn sm primary" data-decor-apply>적용</button></div>`;
}
function bindDecorStrip(root, ctx) {
  root.querySelector('[data-decor-off]')?.addEventListener('click', () => { decorTry = {}; paint(ctx); });
  root.querySelector('[data-decor-apply]')?.addEventListener('click', () => act(async () => {
    let next = null;
    for (const it of tried(ctx)) next = await api('POST', '/api/room/use', { itemId: it.id });
    decorTry = {};
    if (next) roomChanged(ctx, next);
    toast('방을 바꿨어요.');
  }));
}
function bindDecorPanel(root, ctx) {
  root.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => { decorKind = b.dataset.kind; paint(ctx); }));
  root.querySelectorAll('[data-decor]').forEach((el) => (el.onclick = () => {
    const it = ctx.room.items.find((x) => x.id === el.dataset.decor);
    if (Array.isArray(ctx.room.decor[it.kind])) { // 가구: 눌러서 바로 놓기 · 치우기
      return act(async () => { roomChanged(ctx, await api('POST', '/api/room/use', { itemId: it.id })); toast(it.using ? `${it.name}을(를) 치웠어요.` : `${it.name}을(를) 놓았어요.`); });
    }
    if (decorTry[it.kind] === it.id || it.using) delete decorTry[it.kind]; else decorTry[it.kind] = it.id;
    paint(ctx);
  }));
  root.querySelector('[data-go-shop]')?.addEventListener('click', () => go('#/shop/room')); // 상점의 마이룸 꾸미기 칸으로
}
