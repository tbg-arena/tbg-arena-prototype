// 마이룸 방 그림: 배경 테마(art.js renderRoom) 위에 장식장(renderCabinet) · 진열장 트로피 · 샌드백 · 경기 캐릭터를 정수 좌표로 겹쳐 그리고 움직인다
//   꾸미기 = { theme, cabinet, bag, furniture } 각각 상품 art 설정 (서버 lib/room/items.js) — 어떤 조합이든 LAYOUT 좌표는 같다
//   캐릭터 = 경기 화면과 같은 히트맨 시트(public/img/hitman/sheet.png)를 회원 장비대로 꾸민 것 (hitman.js customize · kitFromLook)
//     서기 6칸으로 숨쉬기 / 샌드백을 누르면 잽 두 줄(잽1 · 잽2)을 한 번씩, 주먹이 가장 멀리 뻗는 칸에서 샌드백이 맞아 흔들린다
//     캐릭터를 누르면 섀도우 — SHADOW 순서대로 시트 줄(걷기 스텝 · 잽 · 막기 · 대시)을 제자리에서 이어 탄다
//     가구를 누르면 가구 동작 그림(public/img/room/<동작>.png, tools/room-pose.js 로 만든 102×67 칸 띠)을 가구 옆 자리에서 — 지금은 덤벨 컬만, 그림 없는 가구는 들썩
//     시트가 없으면(라이선스 때문에 git 에 없음 — 받은 사람만 넣음) 옛 도트 캐릭터(sprite.js)로 그린다 (경기 화면과 같은 규칙)
//   동작 줄이기 설정이면 숨쉬기 · 흔들림 없이 정지 그림, 샌드백 · 캐릭터를 누르면 뻗은 잽 한 장만 잠깐
import { RW, RH, LAYOUT, renderRoom, renderCabinet, renderTrophy, renderBag, renderFurniture, BAG_SWING } from './art.js';
import { drawSprite, lookOf, SIDE, SW, SH, OX, OY } from '../../arena/sprite.js';
import { customize, kitFromLook } from '../../arena/hitman.js';
import { mkCanvas } from '../../arena/util.js';

export { RW, RH, LAYOUT };

const toCanvas = ({ w, h, data }) => {
  const c = mkCanvas(w, h);
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  return c;
};
const cache = new Map();
const cached = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const artOr = (art) => (art && Object.keys(art).length ? art : undefined); // 빈 설정이면 그림 함수의 기본값
// 배경 테마 (벽 · 바닥 · 매트 · 포스터) · 장식장 (틀 + 빈 칸, 방 좌표 x · y 에 놓음)
export const themeCanvas = (art) => cached(`th|${JSON.stringify(art)}`, () => toCanvas({ w: RW, h: RH, data: renderRoom(artOr(art)) }));
export const cabinetCanvas = (art) => cached(`cb|${JSON.stringify(art)}`, () => { const r = renderCabinet(artOr(art)), c = toCanvas(r); c.x = r.x; c.y = r.y; return c; });
// 그림에서 맨 왼쪽 칠한 열 (샌드백 몸통 왼쪽 끝 — 체인은 몸통보다 좁다)
function leftEdge(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let x = 0; x < c.width; x++) for (let y = 0; y < c.height; y++) if (d[(y * c.width + x) * 4 + 3]) return x;
  return 0;
}
// 트로피 · 샌드백 그림 (같은 설정이면 한 번만 그림) — 목록 썸네일도 이걸 쓴다
export const trophyCanvas = (t) => cached(`t|${t.kind}|${t.tier}|${t.real ? 1 : 0}`, () => toCanvas(renderTrophy({ kind: t.kind, tier: t.tier, real: !!t.real })));
export const bagCanvas = (art, swing = 0) => cached(`b|${swing}|${JSON.stringify(art)}`, () => {
  const r = renderBag(artOr(art), swing), c = toCanvas(r);
  c.ax = r.ax; c.ay = r.ay; c.left = leftEdge(c);
  return c;
});
export const furnitureCanvas = (art, poke = 0) => cached(`f|${poke}|${JSON.stringify(art)}`, () => toCanvas(renderFurniture(artOr(art), poke)));
// 목록 썸네일: 그림을 scale 배로 키운 data URL
export function thumbURL(cv, scale = 2) {
  const out = mkCanvas(cv.width * scale, cv.height * scale), g = out.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(cv, 0, 0, out.width, out.height);
  return out.toDataURL();
}

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ── 히트맨 시트 (102×67 칸, 줄마다 동작: 0 서기 6칸 · 1 잽1 4칸 · 2 잽2 4칸 · 3 대시 3칸 · 4 걷기 8칸 · 5 막기 2칸 …, 오른쪽을 봄 — arena.js 와 같은 시트)
const HW = 102, HH = 67;
const HROW = { idle: 0, jab1: 1, jab2: 2, dash: 3, walk: 4, block: 5 };
const HN = { idle: 6, jab1: 4, jab2: 4, dash: 3, walk: 8, block: 2 }; // 줄마다 칸 수
const HIT = { img: null, ax: HW / 2, ay: HH, reach: 0, contact: 1 };
const hitReady = typeof Image === 'undefined' ? Promise.resolve(false) : new Promise((ok) => {
  const img = new Image();
  img.onload = () => {
    const c = mkCanvas(img.width, img.height), g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const a = g.getImageData(0, 0, img.width, img.height).data, at = (x, y) => a[(y * img.width + x) * 4 + 3];
    // 발 기준점: 서기 첫 칸에서 그림이 있는 맨 아래 줄, 그 근처 칸들의 가로 가운데 (arena.js 와 같은 방법)
    let by = 0; for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) if (at(x, y)) by = y;
    let sx = 0, n = 0; for (let y = by - 3; y <= by; y++) for (let x = 0; x < HW; x++) if (at(x, y)) { sx += x; n++; }
    HIT.ax = n ? Math.round(sx / n) : HW / 2; HIT.ay = by + 1;
    // 잽이 가장 멀리 뻗는 칸과 그 거리 (발 기준) → 캐릭터를 샌드백에 주먹이 닿는 자리에 세운다
    for (let i = 0; i < 4; i++) {
      let r = -1; for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) if (at(i * HW + x, HROW.jab1 * HH + y)) r = Math.max(r, x);
      if (r - HIT.ax > HIT.reach) { HIT.reach = r - HIT.ax; HIT.contact = i; }
    }
    HIT.img = img; ok(true);
  };
  img.onerror = () => ok(false);
  img.src = '/img/hitman/sheet.png';
});
// 장비대로 꾸민 시트 (같은 장비면 한 번만 — 입어 보기로 바꿀 때마다 새로 만들지 않게 최근 것 몇 개만 기억)
const sheets = new Map();
function sheetFor(look, img = HIT.img) {
  const kit = kitFromLook(look), key = img.src + JSON.stringify(kit);
  if (!sheets.has(key)) {
    if (sheets.size >= 8) sheets.delete(sheets.keys().next().value);
    sheets.set(key, customize(img, kit));
  }
  return sheets.get(key);
}

// ── 가구 동작 그림 (가구 style → 그림 · 칸 수 · 칸당 ms · 되풀이 횟수). 그림 발 기준점은 시트와 같은 방법으로 잰다
const POSES = { weights: { src: '/img/room/curl.png', n: 4, ms: 160, reps: 3 } };
for (const p of Object.values(POSES)) {
  p.dur = p.n * p.ms * p.reps;
  if (typeof Image === 'undefined') continue;
  const img = new Image();
  img.onload = () => {
    const g = mkCanvas(img.width, img.height).getContext('2d');
    g.drawImage(img, 0, 0);
    const a = g.getImageData(0, 0, HW, HH).data, at = (x, y) => a[(y * HW + x) * 4 + 3];
    let by = 0; for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) if (at(x, y)) by = y;
    let sx = 0, n = 0; for (let y = by - 3; y <= by; y++) for (let x = 0; x < HW; x++) if (at(x, y)) { sx += x; n++; }
    p.ax = n ? Math.round(sx / n) : HW / 2; p.ay = by + 1; p.img = img;
  };
  img.src = p.src;
}

// 잽1(0~280ms) → 잽2(320~600ms), 칸마다 70ms. 뻗는 칸(contact)에서 샌드백이 맞는다
const PUNCH = [[0, 'jab1'], [320, 'jab2']], FRAME_MS = 70, PUNCH_MS = 620;
const hitTimes = () => PUNCH.map(([at]) => at + HIT.contact * FRAME_MS);

// 섀도우: [시트 줄, 칸당 ms] 를 차례로 한 번씩 (칸 수는 HN). 걷기 칸은 제자리 스텝처럼 보인다
// 순서 · 빠르기는 이 표만 바꾸면 된다 (전체 길이 = 섀도우 중 다른 동작을 막는 시간)
const SHADOW = [['walk', 90], ['jab1', 70], ['jab2', 70], ['block', 160], ['dash', 90], ['walk', 90]];
const SHADOW_SEQ = SHADOW.reduce((a, [row, ms]) => { const at = a.length ? a.at(-1).end : 0; a.push({ row, ms, at, end: at + HN[row] * ms }); return a; }, []);
const SHADOW_MS = SHADOW_SEQ.at(-1).end;
const OLD_KIND = { jab1: 'jab', jab2: 'cross' }; // 옛 캐릭터는 잽 · 스트레이트만 있음

// canvas 에 방을 띄운다. s = { who: { id, gender, look }, decor: { theme, cabinet, bag, furniture } (각 art), shelf: [트로피 | null × 6] }
// 돌려주는 것: set(바뀐 것만) · punch() · shadow() · poke() · destroy()
export function mountRoom(canvas, s) {
  canvas.width = RW; canvas.height = RH;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const sp = mkCanvas(SW, SH), sg = sp.getContext('2d'); // 옛 캐릭터 (시트가 없을 때)
  let look = lookOf(s.who);
  const t0 = performance.now();
  let punchAt = -1, hitAt = -1, shadowAt = -1, pokeAt = -1, timer = 0, dead = false;
  const POKE_MS = 480; // 가구 들썩 두 번 (120ms 마다 올라감 · 내려옴)
  const poking = (now) => pokeAt >= 0 && now - pokeAt < POKE_MS;
  let posing = null, poseAt = -1; // 지금 하는 가구 동작 (POSES 하나)
  const posed = (now) => posing && now - poseAt < posing.dur;
  const busy = (now) => punching(now) || shadowing(now) || posed(now);
  const punching = (now) => punchAt >= 0 && now - punchAt < PUNCH_MS;
  const shadowing = (now) => shadowAt >= 0 && now - shadowAt < SHADOW_MS;
  const shadowSeg = (now) => SHADOW_SEQ.find((g) => now - shadowAt < g.end);

  // 지금 그릴 히트맨 칸 [줄, 칸 번호]
  function frameAt(now) {
    if (shadowing(now)) {
      if (still()) return [HROW.jab1, HIT.contact];
      const g = shadowSeg(now);
      return [HROW[g.row], Math.floor((now - shadowAt - g.at) / g.ms)];
    }
    const t = now - punchAt;
    if (punchAt >= 0 && t < PUNCH_MS) {
      if (still()) return [HROW.jab1, HIT.contact];
      for (const [at, row] of PUNCH.slice().reverse()) if (t >= at) { const i = Math.floor((t - at) / FRAME_MS); return i < 4 ? [HROW[row], i] : [HROW.idle, 0]; }
    }
    return [HROW.idle, still() ? 0 : Math.floor((now - t0) / 125) % 6]; // 서기 6칸 = 숨쉬기 (경기 화면과 같은 빠르기)
  }
  // 옛 캐릭터 자세 (시트가 없을 때): 잽 → 스트레이트
  function oldPose(now) {
    if (shadowing(now)) {
      const g = shadowSeg(now), kind = still() ? 'jab' : OLD_KIND[g.row];
      return kind ? { kind, k: still() ? 1 : Math.sin(Math.PI * (now - shadowAt - g.at) / (g.end - g.at)) } : { kind: 'idle', bob: Math.floor((now - shadowAt) / 180) % 2 };
    }
    const t = now - punchAt;
    if (punchAt >= 0 && t < PUNCH_MS) {
      if (still()) return { kind: 'cross', k: 1 };
      for (const [a, b, kind] of [[0, 260, 'jab'], [300, 560, 'cross']]) if (t >= a && t < b) return { kind, k: Math.sin(Math.PI * (t - a) / (b - a)) };
      return { kind: 'idle' };
    }
    return { kind: 'idle', bob: still() ? 0 : Math.floor((now - t0) / 520) % 2 };
  }
  function swingAt(now) {
    if (hitAt < 0 || still()) return 0;
    const i = Math.floor((now - hitAt) / 70);
    return i < BAG_SWING.length ? BAG_SWING[i] : 0;
  }
  function draw(now = performance.now()) {
    g.clearRect(0, 0, RW, RH);
    g.drawImage(themeCanvas(s.decor.theme), 0, 0);
    const cab = cabinetCanvas(s.decor.cabinet);
    g.drawImage(cab, cab.x, cab.y);
    s.shelf.forEach((t, i) => {
      const slot = LAYOUT.shelf[i];
      if (!t || !slot) return;
      const c = trophyCanvas(t);
      g.drawImage(c, Math.round(slot.x + (slot.w - c.width) / 2), slot.y + slot.h - c.height); // 칸 아래 가운데에 세움
    });
    const fu = furnitureCanvas(s.decor.furniture, posed(now) ? 2 : poking(now) && !still() ? Math.floor((now - pokeAt) / 120) % 2 === 0 : 0);
    g.drawImage(fu, LAYOUT.furniture.x, LAYOUT.furniture.floor - fu.height);
    if (posed(now)) { // 가구 옆에서 동작 — 샌드백 앞 캐릭터는 안 그림
      const p = posing, i = still() ? 2 : Math.floor((now - poseAt) / p.ms) % p.n, { x, y } = LAYOUT.furniture.stand;
      g.drawImage(sheetFor(look, p.img), i * HW, 0, HW, HH, x - p.ax, y - p.ay, HW, HH);
    }
    const bag = bagCanvas(s.decor.bag, swingAt(now));
    g.drawImage(bag, LAYOUT.bag.x - bag.ax, LAYOUT.bag.y - bag.ay);
    if (posed(now)) { /* 가구 옆에 있음 */ } else if (HIT.img) {
      // 뻗은 잽 끝이 샌드백 몸통에 8점 겹치는 자리 (멈춘 샌드백 기준 — reach 에 잔상이 들어 있어 2점이면 멀어 보임)
      const still0 = bagCanvas(s.decor.bag, 0), x = LAYOUT.bag.x - still0.ax + still0.left + 8 - HIT.reach;
      const [row, i] = frameAt(now);
      g.drawImage(sheetFor(look), i * HW, row * HH, HW, HH, x - HIT.ax, LAYOUT.char.y - HIT.ay, HW, HH);
    } else {
      drawSprite(sg, look, SIDE.L, { hand: 0, ...oldPose(now) });
      g.drawImage(sp, LAYOUT.char.x - OX, LAYOUT.char.y - OY);
    }
  }
  function loop() {
    if (dead || !canvas.isConnected) return;
    draw();
    const now = performance.now();
    timer = setTimeout(loop, (punchAt >= 0 && now - punchAt < 1200) || shadowing(now) || poking(now) || posed(now) ? 35 : 125);
  }
  draw();
  timer = setTimeout(loop, 125);
  hitReady.then(() => { if (!dead) draw(); }); // 시트를 다 불러오면 히트맨으로 바꿔 그림

  return {
    set(next) {
      if (next.who) look = lookOf(next.who);
      Object.assign(s, next);
      draw();
    },
    // 샌드백 치기 (치는 중엔 다시 눌러도 쌓이지 않음). 맞는 순간을 알려 주는 onHit(번호)
    punch(onHit) {
      const now = performance.now();
      if (busy(now)) return false;
      punchAt = now;
      const times = HIT.img ? hitTimes() : [130, 430];
      times.slice(0, still() ? 1 : 2).forEach((ms, i) => setTimeout(() => { if (dead) return; hitAt = performance.now(); onHit?.(i); }, still() ? 0 : ms));
      clearTimeout(timer); loop();
      return true;
    },
    // 캐릭터 섀도우 (치는 중 · 섀도우 중엔 무시)
    shadow() {
      const now = performance.now();
      if (busy(now)) return false;
      shadowAt = now;
      clearTimeout(timer); loop();
      return true;
    },
    // 가구 누름: 동작 그림이 있으면 가구 옆에서 그 동작, 없으면 가구만 들썩
    // shortcut: 캐릭터가 가구 옆으로 순간이동 — 걸어가는 칸(시트 걷기를 뒤집어 그리기)은 소파 · 침대 그림까지 오면
    poke() {
      const now = performance.now(), p = POSES[s.decor.furniture?.style];
      if (busy(now)) return false;
      if (p?.img) { posing = p; poseAt = now; } else pokeAt = now;
      clearTimeout(timer); loop();
      return true;
    },
    destroy() { dead = true; clearTimeout(timer); },
  };
}

// 꾸미기 상품 썸네일 (목록 칸): 배경 = 테마 특징이 보이는 뒷벽 부분, 장식장 · 샌드백 = 그림 그대로
export const THEME_THUMB = { x: 86, y: 12, w: 84, h: 76 }; // 창 · 네온 · 스카이라인 · 문장이 보이는 뒷벽 오른쪽 (디자이너 제안)
export function decorCanvas(kind, art) {
  if (kind === 'cabinet') return cabinetCanvas(art);
  if (kind === 'bag') return bagCanvas(art, 0);
  if (kind === 'furniture') return furnitureCanvas(art);
  return cached(`tt|${JSON.stringify(art)}`, () => {
    const { x, y, w, h } = THEME_THUMB, c = mkCanvas(w, h);
    c.getContext('2d').drawImage(themeCanvas(art), x, y, w, h, 0, 0, w, h);
    return c;
  });
}
