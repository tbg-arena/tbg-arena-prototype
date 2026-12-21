// 상점 (#/shop) — 마이룸의 「상점」 버튼 · 위쪽 COIN 버튼으로 들어온다. 옷(글러브 · 상의 · 트렁크 · 복싱화 · 헤어)과 샌드백을 코인으로 산다
//   누르면 위 카드에서 입어 · 걸어 보고, 조건을 채우면 구매 (사면 바로 착용 · 걸림). 꾸미기 전용이라 능력치 영향 없음
//   옷 판매 목록 · 가격 · 조건은 서버 lib/shop/items.js, 샌드백은 lib/room/items.js
// 마이룸 [옷장] 탭(가진 옷 입어 보기 · 착용)도 이 파일의 wardrobePanel · tryStrip 을 쓴다 (features/room/member.js)
import { state } from '../../core/state.js';
import { $app, esc, toast, vibrate, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { addPage, go } from '../../core/router.js';
import { gearArtURL } from '../../arena/gear-art.js';
import { figureURL, bustURL } from '../../arena/figure.js';
import { mountRoom, decorCanvas, decorArtsOf, thumbURL, LAYOUT, RW, RH } from '../room/scene.js';
import { furnitureHits, placeHits, bindHits } from '../room/furniture.js';

// 입어 보는 중: { 부위: 아이템 id } (화면에서만, 저장 안 함) · 마이룸 옷장에서 보고 있는 부위
export const wear = { preview: {}, category: null };
export const resetWear = () => { wear.preview = {}; };

const itemOf = (shop, id) => shop.items.find((it) => it.id === id);
export const fullName = (it) => (it.basic || !it.brand ? it.name : `${it.brand} ${it.name}`);
// 지금 장착 위에 over({ 부위: id })를 겹쳐 입었을 때의 장비 색 · 헤어 + 부위별 그림 — 서버 lookFor 와 같은 모양
function lookWith(shop, over = {}) {
  const its = Object.values({ ...shop.equipped, ...over }).map((id) => itemOf(shop, id)).filter(Boolean);
  return Object.assign({ arts: Object.fromEntries(its.filter((it) => it.art).map((it) => [it.slot, it.art])) }, ...its.map((it) => it.look));
}
// 입어 보는 모습의 캐릭터 (방 · 상점 카드 · 전신 보기 공용)
export const wearer = (member, shop, over = wear.preview) => ({ id: member.id, gender: member.gender, look: lookWith(shop, over) });
// 아이템 그림: 32×32 상품 그림 (art), 없으면(헤어) 내 캐릭터 얼굴에 씌운 모습
const itemImage = (member, it, scale) => (it.art ? gearArtURL(it.art, scale) : bustURL({ id: member.id, gender: member.gender, look: it.look }));
// 입어 보는 것 중 지금 장비와 다른 것 / 그중 이미 가진 것 (= 한 번에 착용할 수 있는 것)
const tried = (shop) => Object.values(wear.preview).map((id) => itemOf(shop, id)).filter((it) => it && shop.equipped[it.slot] !== it.id);
const wearable = (shop) => tried(shop).filter((it) => it.owned);
const reqChips = (req) => (req.length ? `<div class="reqs">${req.map((r) => `<span class="req ${r.ok ? 'ok' : ''}">${r.ok ? '✓ ' : ''}${esc(r.label)} ${Math.min(r.have, r.need)}/${r.need}</span>`).join('')}</div>` : '');

// ── 마이룸 [옷장] 탭 ───────────────────────────────────────────────

// 방 바로 아래 '입어 보는 중' 줄 (입어 보는 게 없으면 빈 문자열) — 옷장엔 가진 옷만 있어서 버튼은 되돌리기 · 착용
export function tryStrip(shop) {
  const t = tried(shop), w = wearable(shop);
  if (!t.length) return '';
  const slots = Object.fromEntries(shop.slots);
  return `<div class="try-strip">
      <div class="grow" style="min-width:0"><div class="small muted">입어 보는 중 · ${t.length}개</div>
        <div class="ellipsis small"><b>${t.map((it) => `${esc(slots[it.slot])} ${esc(it.name)}`).join(' · ')}</b></div></div>
      <button class="btn sm" data-wear-off>되돌리기</button>${w.length ? `<button class="btn sm primary" data-wear-all>${w.length}개 착용</button>` : ''}
    </div>`;
}
// 되돌리기 · 한 번에 착용. on = { repaint(), changed(새 상점 정보) }
export function bindTryStrip(root, shop, on) {
  const off = root.querySelector('[data-wear-off]'), all = root.querySelector('[data-wear-all]');
  if (off) off.onclick = () => { resetWear(); on.repaint(); };
  if (all) all.onclick = () => act(async () => {
    const items = wearable(shop);
    const next = await api('POST', '/api/shop/equip', { itemIds: items.map((it) => it.id) });
    for (const it of items) delete wear.preview[it.slot];
    toast(items.length > 1 ? `${items.length}개 한 번에 착용!` : `${fullName(items[0])} 착용!`); on.changed(next);
  });
}

const segBar = (cats, cur) => `<div class="seg shop-cats" style="grid-template-columns:repeat(${cats.length},1fr)">${cats.map(([id, label]) => `<button data-cat="${id}" class="${cur === id ? 'on' : ''}" aria-pressed="${cur === id}">${esc(label)}</button>`).join('')}</div>`;

// 가진 옷 — 부위별로, 누르면 방에서 입어 보기
export function wardrobePanel(member, shop) {
  if (!shop.slots.some(([slot]) => slot === wear.category)) wear.category = shop.slots[0][0];
  const mine = shop.items.filter((it) => it.slot === wear.category && it.owned);
  return `${segBar(shop.slots, wear.category)}
    <div class="ward-grid">${mine.map((it) => `
      <button class="ward-cell ${it.equipped ? 'on' : ''} ${wear.preview[it.slot] === it.id && !it.equipped ? 'try' : ''}" data-preview="${it.id}" aria-pressed="${wear.preview[it.slot] === it.id}">
        <img class="${it.art ? '' : 'face'}" src="${itemImage(member, it, 2)}" alt="" /><span>${esc(fullName(it))}</span>${it.equipped ? '<i class="px">ON</i>' : ''}
      </button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><span class="muted small grow">옷을 눌러 방에서 입어 보고, 착용을 눌러 바꿔 입어요. 새 옷은 상점에서.</span><button class="btn sm" data-figure>전신 보기</button></div>`;
}
const figureModal = (member, shop) => openModal(`<h3>${tried(shop).length ? '입어 보는 모습' : '지금 착용'}</h3>
    <div class="fig-full"><img src="${figureURL(wearer(member, shop))}" alt="전신" /></div>
    <button class="btn block" id="x" style="margin-top:12px">닫기</button>`, (el) => (el.querySelector('#x').onclick = closeModal));
// 누르면 그 부위 입어 보기 (같은 걸 다시 누르거나 지금 입은 걸 누르면 그 부위만 원래대로)
function toggleWear(shop, id) {
  const it = itemOf(shop, id);
  if (wear.preview[it.slot] === id || shop.equipped[it.slot] === id) delete wear.preview[it.slot]; else wear.preview[it.slot] = id;
}
const onKey = (el, fn) => { el.onkeydown = (e) => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(); } }; };
export function bindWardrobe(root, member, shop, on) {
  for (const [slot, id] of Object.entries(wear.preview)) if (!itemOf(shop, id)) delete wear.preview[slot]; // 목록에서 사라진 아이템
  root.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { wear.category = b.dataset.cat; on.repaint(); }));
  root.querySelectorAll('[data-preview]').forEach((el) => (el.onclick = () => { toggleWear(shop, el.dataset.preview); on.repaint(); }));
  root.querySelector('[data-figure]')?.addEventListener('click', () => figureModal(member, shop));
}

// ── 상점 화면 (#/shop) ─────────────────────────────────────────────

// 상점은 두 칸으로 나눠 보인다: [옷 · 장비] (글러브 · 상의 · 트렁크 · 복싱화 · 헤어) / [마이룸 꾸미기] (배경 · 장식장 · 샌드백 — 서버 lib/room/items.js)
const GROUPS = [['wear', '옷 · 장비'], ['room', '마이룸 꾸미기']];
let group = 'wear';     // 보고 있는 칸
let shopCat = null;     // [옷 · 장비] 에서 보고 있는 부위
let roomKind = 'theme'; // [마이룸 꾸미기] 에서 보고 있는 종류
let decorTry = {};      // 방에 미리 바꿔 보는 것 { 종류: 상품 id }
let shopSpots = {};     // 미리보기 방에서 옮긴 가구 자리 { 상품 id: { x, floor } } — 놓인 가구는 바로 저장, 아직 안 놓은 것은 사거나 놓을 때 저장

addPage('shop', renderShop, { needsId: false });

// #/shop = 옷 · 장비, #/shop/room = 마이룸 꾸미기 (마이룸 꾸미기 탭의 상점 버튼)
async function renderShop(id) {
  if (state.role === 'coach') return go('#/');
  const fresh = state.tab !== 'shop'; // 다른 화면에서 들어왔으면 입어 보기 · 걸어 보기 없이 맨 위부터
  state.tab = 'shop';
  const seq = state.seq;
  let shop, room;
  try { [shop, room] = await Promise.all([api('GET', '/api/shop'), api('GET', '/api/room')]); }
  catch (e) { toast(e.message, true); return go('#/room'); }
  if (seq !== state.seq) return; // 그 사이 다른 화면으로 이동함
  if (fresh) { resetWear(); decorTry = {}; shopSpots = {}; group = 'wear'; }
  if (GROUPS.some(([g]) => g === id)) group = id;
  const ctx = { shop, room, member: room.member };
  $app.innerHTML = `
    <div class="topbar"><span style="width:60px"></span><div class="muted small">상점</div>
      <span class="coin room-coin" aria-label="코인">COIN <b id="shopCoin">${shop.coins}</b></span></div>
    <div class="page no-tabs shop-page" id="shopPage"></div>
    <div class="backbar"><button class="btn block" id="back">← 마이룸</button></div>`;
  document.getElementById('back').onclick = () => go('#/room');
  paintShop(ctx);
  if (fresh) window.scrollTo(0, 0);
}

function paintShop(ctx) {
  const { shop, room } = ctx;
  if (!shop.slots.some(([id]) => id === shopCat)) shopCat = shop.slots[0][0];
  for (const [slot, id] of Object.entries(wear.preview)) if (!itemOf(shop, id)) delete wear.preview[slot];
  const r = shop.coinRules;
  if (!room.kinds.some(([k]) => k === roomKind)) roomKind = room.kinds[0][0];
  const list = group === 'room'
    ? room.items.filter((it) => it.kind === roomKind).map((it) => decorCard(ctx, it)).join('')
    : (shop.items.filter((it) => !it.basic && it.slot === shopCat).map((it) => itemCard(ctx, it)).join('') || '<div class="card empty">이 부위는 아직 파는 상품이 없어요.</div>');
  document.getElementById('shopPage').innerHTML = `
    <div class="seg two shop-group" role="tablist">${GROUPS.map(([g, l]) => `<button role="tab" data-group="${g}" aria-selected="${group === g}" class="${group === g ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${heroView(ctx)}
    ${group === 'wear' ? segBar(shop.slots, shopCat) : `<div class="seg shop-cats" style="grid-template-columns:repeat(${room.kinds.length},1fr)">${room.kinds.map(([k, l]) => `<button data-kind="${k}" class="${roomKind === k ? 'on' : ''}" aria-pressed="${roomKind === k}">${esc(l)}</button>`).join('')}</div>`}
    ${list}
    <div class="muted small" style="margin:10px 2px">코인은 경기(승 ${r.win} · 무 ${r.draw} · 패 ${r.lose}, KO/TKO 승 +${r.finish})와 출석(+${r.attend})으로 모여요. ${group === 'wear' ? '옷을 누르면 위에서 입어 보고, 산 옷은 마이룸 옷장에서 바꿔 입어요.' : '상품을 누르면 위 방에서 바꿔 보고, 산 것은 마이룸 꾸미기에서 바꿔요.'} 꾸미기 전용이라 능력치에는 영향이 없어요.</div>`;
  document.getElementById('shopCoin').textContent = shop.coins;
  if (group === 'room') mountPreview(ctx);
  bindShop(ctx);
}

// 위쪽 카드: 옷이면 입어 보는 전신 + 부위별 장비, 마이룸 꾸미기면 내 방(roomHero). 버튼 줄은 늘 있어서 높이가 그대로
function heroView(ctx) {
  const { shop, room } = ctx;
  if (group === 'room') return roomHero(ctx);
  const t = tried(shop), w = wearable(shop);
  const wearing = shop.slots.map(([slot, label]) => {
    const id = wear.preview[slot] || shop.equipped[slot];
    return `<div class="${wear.preview[slot] && wear.preview[slot] !== shop.equipped[slot] ? 'chg' : ''}"><span class="px">${esc(label)}</span>${esc(itemOf(shop, id).name)}</div>`;
  }).join('');
  const one = t.length === 1 && !t[0].owned ? t[0] : null; // 안 산 옷 하나만 입어 보는 중이면 여기서 바로 구매
  const main = w.length ? `<button class="btn sm primary grow" data-wear-all>${w.length}개 한 번에 착용</button>`
    : one && one.unlocked && shop.coins >= one.price ? `<button class="btn sm primary grow" data-buy="${one.id}">${one.price} COIN 구매</button>`
    : `<button class="btn sm grow" disabled>${t.length ? '산 것만 착용할 수 있어요' : '상품을 눌러 입어 보세요'}</button>`;
  return `<div class="card shop-hero ${t.length ? 'trying' : ''}">
      <div class="shop-hero-top">
        <div class="fig-box" role="button" tabindex="0" data-figure aria-label="전신 크게 보기"><img src="${figureURL(wearer(ctx.member, shop))}" alt="입어 보는 모습" /></div>
        <div class="grow" style="min-width:0">
          <div class="small muted">${t.length ? `입어 보는 중 · ${t.length}개` : '지금 착용'}</div>
          <div class="shop-wearing">${wearing}</div>
        </div>
      </div>
      <div class="shop-hero-act"><button class="btn sm" data-wear-off ${t.length ? '' : 'disabled'}>되돌리기</button>${main}</div>
    </div>`;
}

function itemCard(ctx, it) {
  const { shop } = ctx;
  const slot = Object.fromEntries(shop.slots)[it.slot];
  const short = shop.coins < it.price;
  const action = it.owned
    ? (it.equipped ? '<span class="badge solid">착용 중</span>' : `<button class="btn sm" data-equip="${it.id}">착용</button>`)
    : !it.unlocked ? '<button class="btn sm" disabled>잠김</button>'
    : `<button class="btn sm primary" data-buy="${it.id}" ${short ? 'disabled' : ''}>${short ? '코인 부족' : '구매'}</button>`;
  return `
    <div class="card shop-item ${wear.preview[it.slot] === it.id ? 'on' : ''} ${it.god ? 'god' : ''}" data-preview="${it.id}" role="button" tabindex="0" aria-pressed="${wear.preview[it.slot] === it.id}">
      <div class="shop-thumb"><img src="${itemImage(ctx.member, it, 2)}" alt="" /></div>
      <div class="grow" style="min-width:0">
        ${it.brand ? `<div class="brand px">${esc(it.brand)}</div>` : ''}
        <div class="iname">${esc(it.name)} <span class="muted small">· ${esc(slot)}</span></div>
        ${it.desc ? `<div class="muted small">${esc(it.desc)}</div>` : ''}
        ${it.god ? '<div class="reqs"><span class="req god">신 등급 전용</span></div>' : ''}
        ${reqChips(it.require)}
      </div>
      <div class="shop-buy"><div class="price px">${it.owned ? '보유' : `${it.price} COIN`}</div>${action}</div>
    </div>`;
}

// ── [마이룸 꾸미기]: 위 카드 = 내 방 그대로 (바꿔 보는 것만 바뀜, 샌드백도 쳐 볼 수 있음)
const triedDecor = (room) => Object.entries(decorTry).map(([kind, id]) => room.items.find((it) => it.id === id && it.kind === kind)).filter((it) => it && !it.using);
const kindName = (room, kind) => Object.fromEntries(room.kinds)[kind];
function roomHero(ctx) {
  const { shop, room } = ctx, t = triedDecor(room);
  const one = t.length === 1 ? t[0] : null, mine = t.filter((it) => it.owned);
  const main = mine.length ? `<button class="btn sm primary grow" data-decor-use>${mine.length > 1 ? `${mine.length}개 ` : ''}적용</button>`
    : one && one.unlocked && shop.coins >= one.price ? `<button class="btn sm primary grow" data-decorbuy="${one.id}">${one.price} COIN 구매</button>`
    : `<button class="btn sm grow" disabled>${one ? (one.unlocked ? '코인 부족' : '아직 조건을 못 채웠어요') : t.length ? '하나씩 사요' : '상품을 눌러 방에서 바꿔 보세요'}</button>`;
  return `<div class="card shop-hero room-hero ${t.length ? 'trying' : ''}">
      <div class="room-stage" id="shopStage"><canvas id="shopRoomCv" class="room-cv" width="${RW}" height="${RH}" aria-label="내 방 미리보기"></canvas>
        ${furnitureHits()}
        <button class="room-hit bag" style="left:${(LAYOUT.bag.hit.x / RW) * 100}%;top:${(LAYOUT.bag.hit.y / RH) * 100}%;width:${(LAYOUT.bag.hit.w / RW) * 100}%;height:${(LAYOUT.bag.hit.h / RH) * 100}%" data-shop-bag aria-label="샌드백 치기"></button></div>
      <div class="small muted" style="margin-top:10px">${t.length ? `바꿔 보는 중 · ${t.map((it) => `${esc(kindName(room, it.kind))} ${esc(it.name)}`).join(' · ')}` : '지금 내 방'}</div>
      <div class="shop-hero-act"><button class="btn sm" data-decor-off ${t.length ? '' : 'disabled'}>되돌리기</button>${main}</div>
    </div>`;
}
const previewDecor = (ctx) => decorArtsOf(ctx.room.decor, ctx.room.items, decorTry, shopSpots); // 가구는 바꿔 보는 것을 더해서, 옮긴 자리로
// 미리보기 방에 보이는 가구 [{ id, name, art, pos }]: 놓인 것 + 바꿔 보는 것
function shownFurniture(ctx) {
  const placed = ctx.room.decor.furniture || [], t = decorTry.furniture && ctx.room.items.find((it) => it.id === decorTry.furniture);
  return [...placed, ...(t && !placed.some((d) => d.id === t.id) ? [{ id: t.id, name: t.name, art: t.art }] : [])]
    .map((d) => (shopSpots[d.id] ? { ...d, pos: shopSpots[d.id] } : d));
}
function refreshPreview(ctx) {
  ctx.scene.set({ decor: previewDecor(ctx) });
  placeHits(document.getElementById('shopStage'), shownFurniture(ctx), true);
}
// 놓인 가구를 옮기면 바로 저장 (act 는 다른 요청 중이면 건너뛰어서 따로) — 실패하면 원래 자리로
async function saveShopSpot(ctx, id) {
  const spot = shopSpots[id];
  if (!spot || !ctx.room.decor.furniture.some((d) => d.id === id)) return; // 아직 안 놓은 가구는 사거나 놓을 때 (keepSpot)
  try { ctx.room = await api('PUT', '/api/room/spots', { spots: { [id]: spot } }); }
  catch (e) { toast(e.message, true); }
  finally { if (shopSpots[id] === spot) delete shopSpots[id]; refreshPreview(ctx); }
}
// 사거나 놓은 가구에 미리보기에서 옮긴 자리가 있으면 그 자리로 저장 → 새 방 정보
async function keepSpot(id, next) {
  if (!shopSpots[id]) return next;
  const saved = await api('PUT', '/api/room/spots', { spots: { [id]: shopSpots[id] } });
  delete shopSpots[id];
  return saved;
}
function mountPreview(ctx) {
  const { room, shop } = ctx;
  const by = new Map(room.trophies.map((tr) => [tr.id, tr]));
  ctx.scene = mountRoom(document.getElementById('shopRoomCv'), { who: wearer(ctx.member, shop, {}), decor: previewDecor(ctx), shelf: room.shelf.map((id) => (id && by.get(id)) || null), combo: room.combo });
  // 가구: 톡 = 동작, 길게 눌러 끌어서 옮기기 (바꿔 보는 가구도 옮겨 볼 수 있음)
  const stage = document.getElementById('shopStage');
  placeHits(stage, shownFurniture(ctx), true);
  bindHits(stage, {
    scene: () => ctx.scene, movable: true, list: () => shownFurniture(ctx),
    move: (d, pos) => { shopSpots[d.id] = pos; refreshPreview(ctx); },
    drop: (d) => saveShopSpot(ctx, d.id),
  });
}

const decorThumb = (it) => { const cv = decorCanvas(it.kind, it.art); return `<img src="${thumbURL(cv, 1)}" width="${cv.width}" height="${cv.height}" alt="" />`; };
function decorCard(ctx, it) {
  const { shop } = ctx;
  const short = shop.coins < it.price;
  const action = it.owned
    ? (it.using ? `<span class="badge solid">${it.kind === 'furniture' ? '놓여 있음' : '쓰는 중'}</span>` : `<button class="btn sm" data-decor-apply="${it.id}">${it.kind === 'furniture' ? '놓기' : '적용'}</button>`)
    : !it.unlocked ? '<button class="btn sm" disabled>잠김</button>'
    : `<button class="btn sm primary" data-decorbuy="${it.id}" ${short ? 'disabled' : ''}>${short ? '코인 부족' : '구매'}</button>`;
  const on = decorTry[it.kind] === it.id || (!decorTry[it.kind] && it.using);
  return `<div class="card shop-item decor-item ${on ? 'on' : ''} ${it.god ? 'god' : ''}" data-decortry="${it.id}" role="button" tabindex="0" aria-pressed="${on}">
      <div class="shop-thumb decor-thumb ${it.kind}">${decorThumb(it)}</div>
      <div class="grow" style="min-width:0">
        <div class="iname">${esc(it.name)}</div>
        ${it.desc ? `<div class="muted small">${esc(it.desc)}</div>` : ''}
        ${it.god ? '<div class="reqs"><span class="req god">신 등급 전용</span></div>' : ''}
        ${reqChips(it.require)}
      </div>
      <div class="shop-buy"><div class="price px">${it.owned ? '보유' : `${it.price} COIN`}</div>${action}</div>
    </div>`;
}

function bindShop(ctx) {
  const root = document.getElementById('shopPage'), { shop } = ctx;
  const repaint = () => paintShop(ctx);
  const shopChanged = (next) => { ctx.shop = next; ctx.room.coins = next.coins; repaint(); };
  const roomChanged = (next) => { ctx.room = next; ctx.shop.coins = next.coins; repaint(); };
  root.querySelectorAll('[data-group]').forEach((b) => (b.onclick = () => { group = b.dataset.group; repaint(); }));
  root.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { shopCat = b.dataset.cat; repaint(); }));
  // 옷: 입어 보기 · 되돌리기 · 착용 · 구매
  root.querySelectorAll('[data-preview]').forEach((el) => {
    const fn = () => { toggleWear(shop, el.dataset.preview); repaint(); };
    el.onclick = fn; onKey(el, fn);
  });
  root.querySelector('[data-figure]')?.addEventListener('click', () => figureModal(ctx.member, shop));
  root.querySelector('[data-wear-off]')?.addEventListener('click', () => { resetWear(); repaint(); });
  root.querySelector('[data-wear-all]')?.addEventListener('click', () => act(async () => {
    const items = wearable(shop);
    const next = await api('POST', '/api/shop/equip', { itemIds: items.map((it) => it.id) });
    for (const it of items) delete wear.preview[it.slot]; // 안 산 것은 계속 입어 보는 중으로 남김
    toast(items.length > 1 ? `${items.length}개 한 번에 착용!` : `${fullName(items[0])} 착용!`); shopChanged(next);
  }));
  root.querySelectorAll('[data-equip]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); act(async () => {
    const it = itemOf(shop, b.dataset.equip);
    const next = await api('POST', '/api/shop/equip', { itemIds: [it.id] });
    delete wear.preview[it.slot]; toast(`${fullName(it)} 착용!`); shopChanged(next);
  }); }));
  root.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); act(async () => {
    const it = itemOf(shop, b.dataset.buy);
    if (!confirm(`${fullName(it)}을(를) ${it.price}코인에 살까요?`)) return;
    const next = await api('POST', '/api/shop/buy', { itemId: it.id });
    delete wear.preview[it.slot]; vibrate(40); toast(`${fullName(it)} 구매! 바로 착용했어요.`); shopChanged(next);
  }); }));
  // 마이룸 꾸미기: 방에서 바꿔 보기 · 되돌리기 · 적용 · 구매 (사면 바로 방에 적용)
  root.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => { roomKind = b.dataset.kind; repaint(); }));
  root.querySelectorAll('[data-decortry]').forEach((el) => {
    const fn = () => { const it = ctx.room.items.find((x) => x.id === el.dataset.decortry); if (decorTry[it.kind] === it.id || it.using) delete decorTry[it.kind]; else decorTry[it.kind] = it.id; repaint(); };
    el.onclick = fn; onKey(el, fn);
  });
  root.querySelector('[data-shop-bag]')?.addEventListener('click', () => ctx.scene?.punch());
  root.querySelector('[data-decor-off]')?.addEventListener('click', () => { decorTry = {}; repaint(); });
  const use = (ids) => act(async () => { let next; for (const id of ids) next = await keepSpot(id, await api('POST', '/api/room/use', { itemId: id })); for (const k of Object.keys(decorTry)) if (ids.includes(decorTry[k])) delete decorTry[k]; roomChanged(next); toast('마이룸을 바꿨어요.'); });
  root.querySelector('[data-decor-use]')?.addEventListener('click', () => use(triedDecor(ctx.room).filter((it) => it.owned).map((it) => it.id)));
  root.querySelectorAll('[data-decor-apply]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); use([b.dataset.decorApply]); }));
  root.querySelectorAll('[data-decorbuy]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); act(async () => {
    const it = ctx.room.items.find((x) => x.id === b.dataset.decorbuy);
    if (!confirm(`${it.name}을(를) ${it.price}코인에 살까요?`)) return;
    const next = await keepSpot(it.id, await api('POST', '/api/room/buy', { itemId: it.id }));
    delete decorTry[it.kind]; roomChanged(next); vibrate(40); toast(`${it.name} 구매! 마이룸에 바로 적용했어요.`);
  }); }));
}
