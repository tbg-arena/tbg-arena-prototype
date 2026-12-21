// 방 그림 위 가구 누르는 칸 — 마이룸(room/member.js) · 상점 미리보기(shop/member.js)가 같이 씀
//   톡 = 가구 동작 (앉기 · 눕기 · 로잉 · 덤벨)
//   0.4초 길게 누르면 진동과 함께 들어 올림 → 끌어서 옮기기 → 손을 떼면 drop (저장은 각 화면이)
//   들기 전에 손가락이 움직이면 화면 스크롤로 보고 아무것도 안 함 / 방향키: 2점씩 옮기고 멈추면 drop
import { furnitureBox, fitSpot, LAYOUT, RW, RH } from './scene.js';
import { vibrate } from '../../core/ui.js';

const LIFT_MS = 400, SLOP = 8;
const pct = (r) => `left:${(r.x / RW) * 100}%;top:${(r.y / RH) * 100}%;width:${(r.w / RW) * 100}%;height:${(r.h / RH) * 100}%`;

// 가구 종류마다 칸 하나 (놓인 것만 보임 — placeHits)
export const furnitureHits = () => Object.keys(LAYOUT.furniture).map((st) => `<button class="room-hit" data-furniture="${st}" hidden></button>`).join('');

// 칸 자리 · 이름을 지금 보이는 가구에 맞춤. list = [{ id, name, art, pos }] (pos 없으면 기본 자리)
export function placeHits(root, list, movable) {
  const by = new Map(list.map((d) => [d.art?.style, d]));
  root.querySelectorAll('[data-furniture]').forEach((b) => {
    const d = by.get(b.dataset.furniture);
    b.hidden = !d;
    b.style.cssText = pct(furnitureBox(b.dataset.furniture, d?.pos));
    b.setAttribute('aria-label', d ? (movable ? `${d.name} (길게 눌러 끌거나 방향키로 옮기기)` : d.name) : '가구');
  });
}

// o = { scene(): 방, movable, list(): 지금 보이는 가구, move(d, { x, floor }): 화면에서 옮김, drop(d): 다 옮김 }
export function bindHits(root, o) {
  root.querySelectorAll('[data-furniture]').forEach((b) => {
    const st = b.dataset.furniture, cur = () => o.list().find((d) => d.art?.style === st);
    const posOf = () => cur()?.pos || LAYOUT.furniture[st];
    let lifted = false, timer = 0, droppedAt = 0, keyTimer = 0;
    const end = () => {
      clearTimeout(timer);
      b.onpointermove = null;
      if (!lifted) return;
      lifted = false; droppedAt = performance.now();
      b.classList.remove('lifted');
      const d = cur();
      if (d) o.drop(d);
    };
    b.onclick = () => {
      if (performance.now() - droppedAt < 500) return; // 옮기고 뗀 직후의 click 은 동작 아님
      if (o.scene()?.poke(st)) vibrate(8);
    };
    b.oncontextmenu = (e) => { if (o.movable) e.preventDefault(); }; // 길게 누를 때 폰 메뉴가 뜨지 않게
    b.onpointerdown = (e) => {
      if (!o.movable) return;
      const k = RW / b.parentElement.clientWidth, x0 = e.clientX, y0 = e.clientY, id = e.pointerId; // 화면 px → 방 그림 점
      let from = null;
      b.onpointermove = (m) => {
        if (!lifted) { if (Math.hypot(m.clientX - x0, m.clientY - y0) > SLOP) { clearTimeout(timer); b.onpointermove = null; } return; }
        const d = cur(), p = d && fitSpot(st, { x: from.x + (m.clientX - x0) * k, floor: from.floor + (m.clientY - y0) * k });
        if (p?.ok) o.move(d, { x: p.x, floor: p.floor }); // 놓을 수 없는 자리면 마지막 자리에 멈춤
      };
      timer = setTimeout(() => {
        lifted = true; from = posOf();
        try { b.setPointerCapture(id); } catch { /* 손가락이 이미 떨어짐 */ }
        b.classList.add('lifted');
        vibrate(15);
      }, LIFT_MS);
      b.onpointerup = b.onpointercancel = end;
    };
    // 들어 올린 뒤엔 화면이 스크롤되지 않게 (누르는 중엔 touch-action 을 바꿀 수 없어서 touchmove 를 막음)
    b.addEventListener('touchmove', (e) => { if (lifted) e.preventDefault(); }, { passive: false });
    b.onkeydown = (e) => {
      const step = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
      if (!o.movable || !step) return;
      e.preventDefault();
      const d = cur(), p0 = posOf(), p = d && fitSpot(st, { x: p0.x + step[0], floor: p0.floor + step[1] });
      if (!p?.ok) return;
      o.move(d, { x: p.x, floor: p.floor });
      clearTimeout(keyTimer); keyTimer = setTimeout(() => { const n = cur(); if (n) o.drop(n); }, 500); // 멈추면 drop
    };
  });
}
