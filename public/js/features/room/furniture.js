// 방 그림 위 누르는 칸 — 마이룸(room/member.js) · 상점 미리보기(shop/member.js)가 같이 씀
//   평소: 톡 = 동작 (샌드백 치기 · 섀도우 · 앉기 · 눕기 …), 가구 · 샌드백을 0.4초 길게 누르면 hold (마이룸은 배치 모드로)
//   배치 모드: 누르면 고르고 바로 끌어서 옮김 · 방향키 4점씩. 못 놓는 자리는 bad 로 알려 줌
// 이름표(key) = 가구 · 네온 상품 id | 'bag'(샌드백 + 캐릭터) | 'cabinet'. 네온은 벽에 걸려 상하좌우로 옮김 (톡 = 깜빡)
import { LAYOUT, RW, RH, FURNITURE_STYLES, spotBox, fitSpot, isFree, CABINET_ORIGIN, BAG_X, roomOrder } from './scene.js';
export const NEON_SLOTS = 3; // 벽에 걸 수 있는 네온 수 (서버 lib/room/items.js MAX_PLACED.neon)

const HOLD_MS = 400, SLOP = 8;
const pct = (r) => `left:${(r.x / RW) * 100}%;top:${(r.y / RH) * 100}%;width:${(r.w / RW) * 100}%;height:${(r.h / RH) * 100}%;z-index:${r.z}`;

export const roomHits = () => `${LAYOUT.shelf.map((_, i) => `<button class="room-hit" data-slot="${i}"></button>`).join('')}
  <button class="room-hit" data-cabinet hidden aria-label="장식장"></button>
  <button class="room-hit" data-bag aria-label="샌드백 치기"></button>
  <button class="room-hit" data-char aria-label="섀도우 복싱"></button>
  ${FURNITURE_STYLES.map((st) => `<button class="room-hit" data-furniture="${st}" hidden></button>`).join('')}
  ${Array.from({ length: NEON_SLOTS }, (_, i) => `<button class="room-hit" data-neon="${i}" hidden></button>`).join('')}`;

// arts = decorArtsOf 결과. 방에 놓인 것 전부 [{ key, style, pos, name }]
export const placedItems = (arts) => [
  { key: 'cabinet', style: 'cabinet', pos: arts.spots.cabinet, name: '장식장' },
  { key: 'bag', style: 'bag', pos: arts.spots.bag, name: '샌드백' },
  ...arts.furniture.map((f) => ({ key: f.id, style: f.style, pos: f.pos, name: f.name })),
  ...(arts.neon || []).map((n) => ({ key: n.id, style: 'neon', pos: n.pos, name: n.name })),
];

// 칸을 지금 자리에 맞춤. edit = { sel: key, bad } | null, slots = 진열 칸을 누를 수 있는지
export function placeHits(root, arts, { edit = null, slots = false } = {}) {
  const { cabinet, bag } = arts.spots, by = new Map(arts.furniture.map((f) => [f.style, f]));
  const order = roomOrder([{ style: 'bag', pos: bag }, ...arts.furniture]).map((x) => x.style), zOf = (style) => 2 + order.indexOf(style); // 그림에서 앞에 있는 것이 먼저 눌림
  const put = (b, r, key) => {
    b.style.cssText = pct(r);
    b.classList.toggle('sel', !!edit && edit.sel === key);
    b.classList.toggle('bad', !!edit && edit.sel === key && !!edit.bad);
  };
  root.classList.toggle('editing', !!edit);
  root.querySelectorAll('[data-slot]').forEach((b, i) => {
    const r = LAYOUT.shelf[i];
    b.hidden = !slots || !!edit;
    put(b, { ...r, x: r.x - CABINET_ORIGIN.x + cabinet.x, y: r.y - CABINET_ORIGIN.y + spotBox('cabinet', cabinet).y, z: 1 });
  });
  const cab = root.querySelector('[data-cabinet]');
  cab.hidden = !edit; put(cab, { ...spotBox('cabinet', cabinet), z: 1 }, 'cabinet');
  put(root.querySelector('[data-bag]'), { x: bag.x + BAG_X - 13, y: bag.floor - 67, w: 26, h: 59, z: zOf('bag') }, 'bag');
  put(root.querySelector('[data-char]'), { x: bag.x + 14, y: bag.floor - 44, w: 44, h: 45, z: zOf('bag') }, 'bag');
  root.querySelectorAll('[data-furniture]').forEach((b) => {
    const f = by.get(b.dataset.furniture);
    b.hidden = !f;
    if (!f) return;
    put(b, { ...spotBox(f.style, f.pos), z: zOf(f.style) }, f.id);
    b.setAttribute('aria-label', edit ? `${f.name} (끌거나 방향키로 옮기기)` : f.name);
  });
  root.querySelectorAll('[data-neon]').forEach((b) => { // 벽 · 장식장과 같은 층 (바닥 가구보다 뒤)
    const n = (arts.neon || [])[Number(b.dataset.neon)];
    b.hidden = !n;
    if (!n) return;
    put(b, { ...spotBox('neon', n.pos), z: 1 }, n.id);
    b.setAttribute('aria-label', edit ? `${n.name} (끌거나 방향키로 옮기기)` : `${n.name} — 누르면 깜빡`);
  });
}

// o = { arts(), edit()?: 배치 중인지, tap(종류, 칸): 평소 누름, hold?(key), select?(key), move?(key, pos, bad), drop?() }
export function bindHits(root, o) {
  root.querySelectorAll('.room-hit').forEach((b) => {
    const kind = Object.keys(b.dataset)[0]; // slot · cabinet · bag · char · furniture · neon
    const neonId = () => (o.arts().neon || [])[Number(b.dataset.neon)]?.id;
    const item = () => placedItems(o.arts()).find((x) => (kind === 'furniture' ? x.style === b.dataset.furniture : kind === 'neon' ? x.key === neonId() : x.key === (kind === 'char' ? 'bag' : kind)));
    const step = (it, pos) => {
      const p = fitSpot(it.style, { ...pos, dir: it.pos.dir });
      o.move(it.key, p, !isFree(it.style, p, placedItems(o.arts()).filter((x) => x.key !== it.key)));
    };
    let held = 0, timer = 0, keyTimer = 0;
    b.onclick = () => { if (!o.edit?.() && performance.now() - held > 500) o.tap(kind, b); };
    b.oncontextmenu = (e) => { if (o.hold) e.preventDefault(); }; // 길게 누를 때 폰 메뉴가 뜨지 않게
    b.onpointerdown = (e) => {
      const it = item(), x0 = e.clientX, y0 = e.clientY;
      if (!it) return;
      const done = () => { clearTimeout(timer); b.onpointermove = b.onpointerup = b.onpointercancel = null; };
      if (!o.edit?.()) {
        if (!o.hold) return;
        b.onpointermove = (m) => { if (Math.hypot(m.clientX - x0, m.clientY - y0) > SLOP) done(); }; // 화면 스크롤
        b.onpointerup = b.onpointercancel = done;
        timer = setTimeout(() => { done(); held = performance.now(); o.hold(it.key); }, HOLD_MS);
        return;
      }
      const k = RW / root.clientWidth, from = it.pos; // 화면 px → 방 그림 점
      let moved = false;
      o.select(it.key);
      b.setPointerCapture(e.pointerId);
      b.onpointermove = (m) => {
        const dx = m.clientX - x0, dy = m.clientY - y0;
        if (!moved && Math.hypot(dx, dy) < 4) return;
        moved = true;
        step(it, { x: from.x + dx * k, floor: from.floor + dy * k });
      };
      b.onpointerup = b.onpointercancel = () => { done(); if (moved) o.drop(); };
    };
    b.onkeydown = (e) => {
      const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key], it = item();
      if (!o.edit?.() || !it) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return o.select(it.key); }
      if (!d) return;
      e.preventDefault(); o.select(it.key);
      step(it, { x: it.pos.x + d[0], floor: it.pos.floor + d[1] });
      clearTimeout(keyTimer); keyTimer = setTimeout(() => o.edit() && o.drop(), 500); // 멈추면 저장
    };
  });
}
