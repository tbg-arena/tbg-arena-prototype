// 상점 (#/shop) — 마이룸의 「상점」 버튼 · 위쪽 COIN 버튼으로 들어온다. 옷(글러브 · 상의 · 트렁크 · 복싱화 · 헤어)과 샌드백을 코인으로 산다
//   누르면 위 카드에서 입어 · 걸어 보고, 조건을 채우면 구매 (사면 바로 착용 · 걸림). 꾸미기 전용이라 능력치 영향 없음
//   옷 판매 목록 · 가격 · 조건은 서버 lib/shop/items.js, 샌드백은 lib/room/items.js
// 마이룸 [옷장] 탭(가진 옷 입어 보기 · 착용)도 이 파일의 wardrobePanel · tryStrip 을 쓴다 (features/room/member.js)
import { state } from '../../core/state.js';
import { ask, $app, esc, toast, vibrate, openModal, closeModal } from '../../core/ui.js';
import { api, act } from '../../core/api.js';
import { addPage, go } from '../../core/router.js';
import { nickTicket, bindNickTicket } from '../nickname/nickname.js';
import { gearArtURL } from '../../arena/gear-art.js';
import { figureURL, bustURL } from '../../arena/figure.js';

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
let shopCat = null;     // [옷 · 장비] 에서 보고 있는 부위
let backTo = 'room';     // 돌아갈 곳: 위쪽 COIN 버튼으로 온 탭, 그 밖엔 마이룸

addPage('shop', renderShop, { needsId: false });

// 옷 · 장비만 판다. 방 꾸미기 상품은 마이룸 [꾸미기]에서 놓아 보고 산다
async function renderShop() {
  if (state.role === 'coach') return go('#/');
  const fresh = state.tab !== 'shop'; // 다른 화면에서 들어왔으면 입어 보기 · 걸어 보기 없이 맨 위부터
  if (fresh) backTo = ['home', 'callout', 'conditioning', 'rank', 'career'].includes(state.tab) ? state.tab : 'room';
  state.tab = 'shop';
  const seq = state.seq;
  let shop, room;
  try { [shop, room] = await Promise.all([api('GET', '/api/shop'), api('GET', '/api/room')]); }
  catch (e) { toast(e.message, true); return go('#/room'); }
  if (seq !== state.seq) return; // 그 사이 다른 화면으로 이동함
  if (fresh) resetWear();
  const ctx = { shop, room, member: room.member };
  $app.innerHTML = `
    <div class="topbar"><span style="width:60px"></span><div class="muted small">상점</div>
      <span class="coin room-coin" aria-label="코인"><i class="coin-ic"></i><b id="shopCoin">${shop.coins}</b></span></div>
    <div class="page no-tabs shop-page" id="shopPage"></div>
    <div class="backbar"><button class="btn block" id="back">← ${backTo === 'room' ? '마이룸' : '돌아가기'}</button></div>`;
  document.getElementById('back').onclick = () => go(`#/${backTo}`);
  paintShop(ctx);
  if (fresh) window.scrollTo(0, 0);
}

function paintShop(ctx) {
  const { shop, room } = ctx;
  if (!shop.slots.some(([id]) => id === shopCat)) shopCat = shop.slots[0][0];
  for (const [slot, id] of Object.entries(wear.preview)) if (!itemOf(shop, id)) delete wear.preview[slot];
  const r = shop.coinRules;
  const list = shop.items.filter((it) => !it.basic && it.slot === shopCat).map((it) => itemCard(ctx, it)).join('');
  document.getElementById('shopPage').innerHTML = `
    ${heroView(ctx)}
    ${segBar(shop.slots, shopCat)}
    ${list ? `<div class="shop-grid">${list}</div>` : '<div class="card empty">이 부위는 아직 파는 상품이 없어요.</div>'}
    ${nickTicket(room.member.name, shop.coins)}
    <div class="muted small" style="margin:10px 2px">코인은 경기(승 ${r.win} · 패 ${r.lose}, KO/TKO 승 +${r.finish})와 출석(+${r.attend})으로 모여요. 꾸미기 전용이라 능력치에는 영향이 없어요.</div>`;
  document.getElementById('shopCoin').textContent = shop.coins;
  bindShop(ctx);
}

// 위쪽 카드: 옷이면 입어 보는 전신 + 부위별 장비. 버튼 줄은 늘 있어서 높이가 그대로
function heroView(ctx) {
  const { shop } = ctx;
  const t = tried(shop), w = wearable(shop);
  const wearing = shop.slots.map(([slot, label]) => {
    const id = wear.preview[slot] || shop.equipped[slot];
    return `<div class="${wear.preview[slot] && wear.preview[slot] !== shop.equipped[slot] ? 'chg' : ''}"><span class="px">${esc(label)}</span>${esc(itemOf(shop, id).name)}</div>`;
  }).join('');
  const one = t.length === 1 && !t[0].owned ? t[0] : null; // 안 산 옷 하나만 입어 보는 중이면 여기서 바로 구매
  const main = w.length ? `<button class="btn sm primary grow" data-wear-all>${w.length}개 한 번에 착용</button>`
    : one && one.unlocked && shop.coins >= one.price ? `<button class="btn sm primary grow" data-buy="${one.id}"><i class="coin-ic"></i>${one.price} 사기</button>`
    : `<button class="btn sm grow" disabled>${one ? (one.unlocked ? `${one.price - shop.coins}코인 부족` : esc(one.require.filter((r) => !r.ok).map((r) => `${r.label} ${Math.min(r.have, r.need)}/${r.need}`).join(' · ') || '신 등급 전용')) : t.length ? '산 것만 착용할 수 있어요' : '눌러서 입어 보세요'}</button>`;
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
  const on = wear.preview[it.slot] === it.id;
  // 칸에는 그림 · 이름 · 값만. 사기 · 착용 · 조건은 고르면 위쪽 카드에
  const state = it.equipped ? '착용 중' : it.owned ? '보유' : it.unlocked ? `<i class="coin-ic"></i>${it.price}` : `잠김 · ${it.price}`;
  return `<button class="shop-cell ${on ? 'on' : ''} ${it.owned ? 'own' : ''} ${it.god ? 'god' : ''} ${it.owned || it.unlocked ? '' : 'locked'}" data-preview="${it.id}" aria-pressed="${on}">
      <span class="shop-thumb"><img src="${itemImage(ctx.member, it, 2)}" alt="" /></span><b>${esc(it.name)}</b><em>${state}</em></button>`;
}

function bindShop(ctx) {
  const root = document.getElementById('shopPage'), { shop } = ctx;
  const repaint = () => paintShop(ctx);
  bindNickTicket(() => renderShop());
  const shopChanged = (next) => { ctx.shop = next; ctx.room.coins = next.coins; repaint(); };
  root.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { shopCat = b.dataset.cat; repaint(); }));
  // 옷: 입어 보기 · 되돌리기 · 착용 · 구매
  root.querySelectorAll('[data-preview]').forEach((el) => (el.onclick = () => { toggleWear(shop, el.dataset.preview); repaint(); }));
  root.querySelector('[data-figure]')?.addEventListener('click', () => figureModal(ctx.member, shop));
  root.querySelector('[data-wear-off]')?.addEventListener('click', () => { resetWear(); repaint(); });
  root.querySelector('[data-wear-all]')?.addEventListener('click', () => act(async () => {
    const items = wearable(shop);
    const next = await api('POST', '/api/shop/equip', { itemIds: items.map((it) => it.id) });
    for (const it of items) delete wear.preview[it.slot]; // 안 산 것은 계속 입어 보는 중으로 남김
    toast(items.length > 1 ? `${items.length}개 한 번에 착용!` : `${fullName(items[0])} 착용!`); shopChanged(next);
  }));
  root.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); act(async () => {
    const it = itemOf(shop, b.dataset.buy);
    if (!await ask(`${fullName(it)}을(를) ${it.price}코인에 살까요?`, { ok: '구매' })) return;
    const next = await api('POST', '/api/shop/buy', { itemId: it.id });
    delete wear.preview[it.slot]; vibrate(40); toast(`${fullName(it)} 구매! 바로 착용했어요.`); shopChanged(next);
  }); }));
}
