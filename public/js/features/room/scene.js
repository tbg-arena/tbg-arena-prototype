// 마이룸 방 그림: 배경 테마(art.js renderRoom) 위에 장식장(renderCabinet) · 진열장 트로피 · 샌드백 · 경기 캐릭터를 정수 좌표로 겹쳐 그리고 움직인다
//   꾸미기 = { theme, cabinet, bag: 상품 art, furniture: [놓인 가구 art] } (서버 lib/room/items.js) — 어떤 조합이든 LAYOUT 좌표는 같다
//   캐릭터 = 경기 화면과 같은 히트맨 시트(public/img/hitman/sheet.png)를 회원 장비대로 꾸민 것 (hitman.js customize · kitFromLook)
//     서기 6칸으로 숨쉬기 / 샌드백을 누르면 방 주인의 필살기 콤보(없으면 원투) — 펀치마다 주먹이 가장 멀리 뻗는 칸에서 샌드백이 맞아 흔들린다
//     캐릭터를 누르면 섀도우 — SHADOW 순서대로 시트 줄(걷기 스텝 · 잽 · 막기 · 대시)을 제자리에서 이어 탄다
//     가구를 누르면 가구 동작: 덤벨 = 동작 그림(public/img/room/curl.png, tools/room-pose.js 로 만든 102×67 칸 띠)을 랙 옆에서
//       소파 · 침대 = 시트 서기 칸을 변형 (트렁크 아래를 잘라 좌석에 앉힘 · 왼쪽으로 눕힘) — 동작 그림이 오면 그림으로 바꿈
//     시트가 없으면(라이선스 때문에 git 에 없음 — 받은 사람만 넣음) 옛 도트 캐릭터(sprite.js)로 그린다 (경기 화면과 같은 규칙)
//   동작 줄이기 설정이면 숨쉬기 · 흔들림 없이 정지 그림, 샌드백 · 캐릭터를 누르면 뻗은 잽 한 장만 잠깐
import { RW, RH, LAYOUT, renderRoom, renderCabinet, renderTrophy, renderBag, renderFurniture, renderBedCover, furnitureBox, fitSpot, BAG_SWING } from './art.js';
import { drawSprite, lookOf, SIDE, SW, SH, OX, OY } from '../../arena/sprite.js';
import { customize, kitFromLook } from '../../arena/hitman.js';
import { mkCanvas } from '../../arena/util.js';
import { MOVE_FX } from '../../arena/moves.js';

export { RW, RH, LAYOUT, furnitureBox, fitSpot };

// 서버 방 정보의 decor({ 종류: { id, name, art } | [ … ] })에서 방에 그릴 art 만. tryIds = 미리 바꿔 보는 { 종류: 상품 id }
//   보통 종류는 바꿔 끼우고, 목록 종류(가구)는 안 놓인 것이면 더해서 보여 줌 · 가구 art 에는 자리 pos 를 붙임 (spots 가 저장된 자리보다 먼저)
export const decorArtsOf = (decor, items, tryIds = {}, spots = {}) => Object.fromEntries(Object.entries(decor).map(([kind, d]) => {
  const t = tryIds[kind] && items.find((it) => it.id === tryIds[kind]);
  const at = (x) => { const pos = spots[x.id] || x.pos; return pos ? { ...x.art, pos } : x.art; }; // spots = 화면에서 옮기는 중인 자리 { 상품 id: pos }
  if (Array.isArray(d)) return [kind, [...d.map(at), ...(t && !d.some((x) => x.id === t.id) ? [at(t)] : [])]];
  return [kind, t?.art || d.art];
}));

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
const coverCanvas = (art) => cached(`fc|${JSON.stringify(art)}`, () => { const r = renderBedCover(artOr(art)), c = toCanvas(r); c.x = r.x; c.y = r.y; return c; });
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
// 잽 줄 4칸 중 1 · 3칸은 스미어(잔상)라 방처럼 크게 보면 팔이 고무처럼 늘어나 보임 → 마이룸은 가드(0) → 끝까지 뻗음(2) → 가드(0)만
//   빠르게 뻗고 · 맞은 순간 잠깐 멈추고 · 빠르게 거둠 (경기 화면은 작고 빨라서 원래 4칸 그대로)
const CONTACT = 2, PUNCH_FRAMES = [[0, 50], [CONTACT, 120], [0, 50]];
const HIT = { img: null, ax: HW / 2, ay: HH, reach: 0 };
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
    // 맞는 칸에서 글러브 끝까지 거리 (발 기준) → 캐릭터를 샌드백에 주먹이 닿는 자리에 세운다
    let r = -1; for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) if (at(CONTACT * HW + x, HROW.jab1 * HH + y)) r = Math.max(r, x);
    HIT.reach = Math.max(0, r - HIT.ax);
    HIT.img = img; ok(true);
  };
  img.onerror = () => ok(false);
  img.src = '/img/hitman/sheet.png';
});
// 장비대로 꾸민 시트 (같은 장비면 한 번만 — 입어 보기로 바꿀 때마다 새로 만들지 않게 최근 것 몇 개만 기억, 맨손 시트도 따로)
const sheets = new Map();
// 맨손: 글러브를 피부색으로 (그늘은 customize 가 어둡게), 손목 커프는 흰 붕대 — 덤벨 · 로잉처럼 글러브 벗고 하는 운동
const BARE = { gloves: '#ffce93', accent: undefined, cuff: '#faefe6' };
function sheetFor(look, img = HIT.img, bare = false) {
  const kit = { ...kitFromLook(look), ...(bare ? BARE : {}) }, key = img.src + JSON.stringify(kit);
  if (!sheets.has(key)) {
    if (sheets.size >= 8) sheets.delete(sheets.keys().next().value);
    const c = customize(img, kit);
    if (bare) { // 글러브 그늘(피부색을 40% 어둡게 = 갈색)을 히트맨 중간 피부색으로 — 손이 근육 그늘과 같은 색이 되게
      const g = c.getContext('2d'), id = g.getImageData(0, 0, c.width, c.height), d = id.data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i] === 153 && d[i + 1] === 124 && d[i + 2] === 88) { d[i] = 0xdd; d[i + 1] = 0x85; d[i + 2] = 0x5c; }
      g.putImageData(id, 0, 0);
    }
    sheets.set(key, c);
  }
  return sheets.get(key);
}

// ── 가구 동작 (가구 style → 동작). furn = 동작 중 가구 그림 poke 값 (덤벨 하나 빠짐 · 쿠션 꺼짐)
//   src 그림: 칸 수 · 칸당 ms · 되풀이 횟수, 발 기준점은 시트와 같은 방법으로 잰다
//   sheet 'sit' · 'lie' · 'row': 시트 서기 칸(숨쉬기 6칸)을 칸당 ms 로 dur 동안 (row = 앉은 윗몸이 slide 만큼 좌석과 함께 움직임)
// shortcut: 앉기 · 눕기는 서기 칸 변형이라 가드 자세 그대로 — data/prompts/마이룸-동작-프롬프트.md 그림이 오면 src 로 바꿈
const POSES = {
  weights: { src: '/img/room/curl.png', n: 4, ms: 160, reps: 3, furn: 2, bare: true },
  sofa: { sheet: 'sit', ms: 600, dur: 4000, furn: 1 }, // 숙여 앉은 칸 하나를 ms 마다 1점씩 들썩 (숨쉬기)
  bed: { sheet: 'lie', ms: 300, dur: 4500, furn: 0 },
  rower: { sheet: 'row', ms: 140, dur: 4500, bare: true, slide: [8, 8, 6, 3, 0, 0, 2, 5] }, // 당겨 뒤로(8→0) · 천천히 앞으로 — 좌석 · 윗몸이 함께
};
const SIT_CROP = 47; // 서기 칸에서 트렁크 밑단 다음 줄 — 이 위만 그려 다리가 좌석 앞으로 가려진 것처럼
// 앉은 칸 [줄, 칸, 그릴 줄 수, 좌석 seat.y 에서 칸 위끝까지] — 다운 줄 5칸 = 앞으로 숙이고 글러브를 무릎에, 50줄이 엉덩이
const SIT_LEGS = [7, 5, 61, 61];  // 소파: 숙인 칸 통째 (다리를 좌석 앞으로 내림)
const ROW_CATCH = [7, 5, 53, 53]; // 로잉 앞으로 숙여 잡기: 윗몸만 (다리는 눕힌 앞다리를 몸 앞에)
const UPRIGHT = [0, 0, SIT_CROP, SIT_CROP]; // 로잉 끝까지 당김: 서기 0칸 윗몸 (손이 가슴에) + 눕힌 앞다리
const LEG = { x: 53, y: 44, w: 12, h: 17 }; // 서기 0칸 앞다리 (트렁크 밑단~신발) — 로잉 때 눕혀 발판까지 뻗음
const LIE_HEAD = 26;  // 서기 칸에서 앞 글러브가 시작하는 줄 — 눕힐 땐 이 위(머리)만, 몸은 이불
for (const p of Object.values(POSES)) {
  if (p.sheet) continue;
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

// 샌드백 콤보: 필살기 [{ group, move }] (서버 lib/room/model.js comboOf, 없으면 원투) → 시트 줄 구간 [{ row, n, ms, at, end, hit }]
//   공격 = 세부 동작의 연속 동작(MOVE_FX seq)마다 펀치 한 번: 잽은 앞손(잽1) · 크로스는 뒷손(잽2) · 나머지는 손을 번갈아
//   (시트에 훅 · 어퍼 칸이 없어 경기 화면처럼 잽 줄로 친다), 핀 · 디펜스 = 막기, 피벗 · 스텝 = 걷기 반 바퀴
//   펀치는 PUNCH_FRAMES 박자, 동작 사이 40ms. 뻗는 칸(CONTACT)이 시작될 때 샌드백이 맞는다
// 구간 하나: 시트 줄 · 시작 ms · 칸 [[칸 번호, ms] …] (잽 줄은 PUNCH_FRAMES, 나머지는 n 칸을 ms 씩) · 맞는 시각
function segment(row, at, n, ms, hit = false) {
  const frames = row === 'jab1' || row === 'jab2' ? PUNCH_FRAMES : Array.from({ length: n }, (_, i) => [i, ms]);
  return { row, at, end: at + frames.reduce((a, [, d]) => a + d, 0), frames, hit, contactAt: at + PUNCH_FRAMES[0][1] };
}
// 구간 안 t(ms, 구간 시작 기준)의 칸 번호
const frameIn = (g, t) => { for (const [i, d] of g.frames) { if (t < d) return i; t -= d; } return g.frames.at(-1)[0]; };
const GAP = 40, ONE_TWO = [{ group: 'attack', move: 'onetwo' }];
function comboTimeline(combo) {
  const seq = [];
  let at = 0, hand = 1;
  const add = (row, ms, hit = false) => { const g = segment(row, at, row === 'walk' ? 4 : HN[row], ms, hit); seq.push(g); at = g.end + GAP; };
  for (const c of combo?.length ? combo : ONE_TWO) {
    if (c.group === 'defense') add('block', 130);
    else if (c.group === 'step') add('walk', 60);
    else for (const [kind] of MOVE_FX[c.move]?.seq || [['jab']]) {
      if (kind === 'pin') { add('block', 80); continue; }
      if (kind === 'pivot') { add('walk', 60); continue; }
      hand = kind === 'jab' ? 0 : kind === 'cross' ? 1 : 1 - hand;
      add(hand ? 'jab2' : 'jab1', 0, true);
    }
  }
  return { seq, dur: at - GAP };
}

// 섀도우: [시트 줄, 칸당 ms] 를 차례로 한 번씩 (칸 수는 HN). 걷기 칸은 제자리 스텝처럼 보인다
// 순서 · 빠르기는 이 표만 바꾸면 된다 (전체 길이 = 섀도우 중 다른 동작을 막는 시간)
const SHADOW = [['walk', 90], ['jab1', 70], ['jab2', 70], ['block', 160], ['dash', 90], ['walk', 90]];
const SHADOW_SEQ = SHADOW.reduce((a, [row, ms]) => { a.push(segment(row, a.length ? a.at(-1).end : 0, HN[row], ms)); return a; }, []); // 잽 줄은 ms 대신 PUNCH_FRAMES
const SHADOW_MS = SHADOW_SEQ.at(-1).end;
const OLD_KIND = { jab1: 'jab', jab2: 'cross' }; // 옛 캐릭터는 잽 · 스트레이트만 있음

// canvas 에 방을 띄운다. s = { who: { id, gender, look }, decor: decorArtsOf 결과, shelf: [트로피 | null × 6], combo?: 필살기 (없으면 원투) }
// 돌려주는 것: set(바뀐 것만) · punch() · shadow() · poke(가구 style) · destroy()
export function mountRoom(canvas, s) {
  canvas.width = RW; canvas.height = RH;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const sp = mkCanvas(SW, SH), sg = sp.getContext('2d'); // 옛 캐릭터 (시트가 없을 때)
  let look = lookOf(s.who);
  const t0 = performance.now();
  let punchAt = -1, hitAt = -1, shadowAt = -1, pokeAt = -1, timer = 0, dead = false;
  let hits = { seq: [], dur: 0 }; // 지금 치는 콤보 (comboTimeline)
  const hitSeg = (now) => hits.seq.find((g) => now - punchAt >= g.at && now - punchAt < g.end); // 동작 사이(GAP)면 없음
  const POKE_MS = 480; // 가구 들썩 두 번 (120ms 마다 올라감 · 내려옴)
  const poking = (now) => pokeAt >= 0 && now - pokeAt < POKE_MS;
  let posing = null, poseAt = -1, pokeStyle = ''; // 지금 하는 가구 동작 (POSES 하나) · 들썩이는 가구
  const posed = (now) => posing && now - poseAt < posing.dur;
  const busy = (now) => punching(now) || shadowing(now) || posed(now);
  const punching = (now) => punchAt >= 0 && now - punchAt < hits.dur;
  const shadowing = (now) => shadowAt >= 0 && now - shadowAt < SHADOW_MS;
  const shadowSeg = (now) => SHADOW_SEQ.find((g) => now - shadowAt < g.end);

  // 지금 그릴 히트맨 칸 [줄, 칸 번호]
  function frameAt(now) {
    if (shadowing(now)) {
      if (still()) return [HROW.jab1, CONTACT];
      const g = shadowSeg(now);
      return [HROW[g.row], frameIn(g, now - shadowAt - g.at)];
    }
    if (punching(now)) {
      if (still()) return [HROW.jab1, CONTACT];
      const g = hitSeg(now);
      return g ? [HROW[g.row], frameIn(g, now - punchAt - g.at)] : [HROW.idle, 0];
    }
    return [HROW.idle, still() ? 0 : Math.floor((now - t0) / 125) % 6]; // 서기 6칸 = 숨쉬기 (경기 화면과 같은 빠르기)
  }
  // 옛 캐릭터 자세 (시트가 없을 때): 잽 → 스트레이트
  function oldPose(now) {
    if (shadowing(now)) {
      const g = shadowSeg(now), kind = still() ? 'jab' : OLD_KIND[g.row];
      return kind ? { kind, k: still() ? 1 : Math.sin(Math.PI * (now - shadowAt - g.at) / (g.end - g.at)) } : { kind: 'idle', bob: Math.floor((now - shadowAt) / 180) % 2 };
    }
    if (punching(now)) {
      if (still()) return { kind: 'cross', k: 1 };
      const g = hitSeg(now), kind = g && OLD_KIND[g.row];
      return kind ? { kind, k: Math.sin(Math.PI * (now - punchAt - g.at) / (g.end - g.at)) } : { kind: 'idle' };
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
    const furn = furnitureList(), back = furn.filter((a) => (a.pos || LAYOUT.furniture[a.style]).floor < LAYOUT.char.y);
    back.forEach((a) => drawFurniture(a, now));
    const bag = bagCanvas(s.decor.bag, swingAt(now));
    g.drawImage(bag, LAYOUT.bag.x - bag.ax, LAYOUT.bag.y - bag.ay);
    if (posed(now)) { /* 가구 옆에 있음 */ } else if (HIT.img) {
      // 맞는 칸 글러브 끝이 샌드백 몸통에 3점 묻히는 자리 (멈춘 샌드백 기준)
      const still0 = bagCanvas(s.decor.bag, 0), x = LAYOUT.bag.x - still0.ax + still0.left + 3 - HIT.reach;
      const [row, i] = frameAt(now);
      g.drawImage(sheetFor(look), i * HW, row * HH, HW, HH, x - HIT.ax, LAYOUT.char.y - HIT.ay, HW, HH);
    } else {
      drawSprite(sg, look, SIDE.L, { hand: 0, ...oldPose(now) });
      g.drawImage(sp, LAYOUT.char.x - OX, LAYOUT.char.y - OY);
    }
    furn.filter((a) => !back.includes(a)).forEach((a) => drawFurniture(a, now));
  }
  // 놓인 가구 (자리를 아는 style 만, 같은 style 은 하나) — 바닥 줄이 뒤인 것부터 (앞 가구가 뒤 가구를 가림)
  const furnitureList = () => [].concat(s.decor.furniture || []).filter((a, i, all) => LAYOUT.furniture[a?.style] && all.findIndex((b) => b.style === a.style) === i)
    .sort((a, b) => (a.pos || LAYOUT.furniture[a.style]).floor - (b.pos || LAYOUT.furniture[b.style]).floor);
  // 가구 하나 + 그 가구에서 하는 동작 (동작 중이면 샌드백 앞 캐릭터는 안 그림)
  function drawFurniture({ pos, ...art }, now) {
    // 동작 자리(seat · lie · foot · stand · zzz)는 기본 자리 기준 → 옮긴 만큼 같이 옮김
    const D = LAYOUT.furniture[art.style], dx = pos ? pos.x - D.x : 0, dy = pos ? pos.floor - D.floor : 0;
    const F = Object.fromEntries(Object.entries(D).map(([k, v]) => [k, typeof v === 'object' ? { x: v.x + dx, y: v.y + dy } : v]));
    const { x, y } = furnitureBox(art.style, pos), mine = posed(now) && posing === POSES[art.style];
    const bump = poking(now) && pokeStyle === art.style && !still() ? Math.floor((now - pokeAt) / 120) % 2 === 0 : 0;
    const p = posing, k = mine && !still() ? Math.floor((now - poseAt) / p.ms) : 0, slide = mine && p.slide ? p.slide[k % p.slide.length] : 0;
    g.drawImage(furnitureCanvas(art, mine ? (p.slide ? slide : p.furn) : bump), x, y);
    if (!mine) return;
    if (p.sheet) {
      const sh = sheetFor(look, HIT.img, p.bare);
      if (p.sheet === 'lie') { // 칸 (x, y) → 방 (lie.x + y, lie.y - x): 머리는 베개, 얼굴은 위
        g.setTransform(0, -1, 1, 0, F.lie.x, F.lie.y);
        g.drawImage(sh, (k % HN.idle) * HW, 0, HW, LIE_HEAD, 0, 0, HW, LIE_HEAD);
        g.setTransform(1, 0, 0, 1, 0, 0);
        const cv = coverCanvas(art);
        g.drawImage(cv, cv.x + dx, cv.y + dy);
        if (!still()) drawZzz(F.zzz, now - poseAt);
      } else { // 앉기 = 숙인 칸 통째 (다리를 내림), 로잉 = 좌석이 앞이면 숙인 칸 · 뒤면 똑바로 선 칸 + 눕힌 앞다리
        const catching = p.sheet === 'row' && slide >= 5;
        // 로잉 다리: 앞다리를 눕혀 발판까지 — 칸 (x, y) → 방 (e + y, foot.y - x). 발끝은 발판에 고정, 좌석이 앞으로 온 만큼 허벅지를 잘라 냄
        const leg = () => {
          g.setTransform(0, -1, 1, 0, F.foot.x - LEG.h, F.foot.y);
          g.drawImage(sh, LEG.x, LEG.y + slide, LEG.w, LEG.h - slide, 0, slide, LEG.w, LEG.h - slide);
          g.setTransform(1, 0, 0, 1, 0, 0);
        };
        if (p.sheet === 'row' && !catching) leg(); // 당긴 쪽: 다리가 몸 밑에서 뻗어 나옴
        const [row, i, crop, lift] = p.sheet === 'sit' ? SIT_LEGS : catching ? ROW_CATCH : UPRIGHT, bob = p.sheet === 'sit' ? k % 2 : 0;
        g.drawImage(sh, i * HW, row * HH, HW, crop, F.seat.x + slide - HIT.ax, F.seat.y - lift + bob, HW, crop);
        if (catching) leg(); // 민 쪽: 숙인 몸이 다리를 덮지 않게 다리를 앞에
      }
    } else {
      const i = still() ? 2 : Math.floor((now - poseAt) / p.ms) % p.n;
      g.drawImage(sheetFor(look, p.img, p.bare), i * HW, 0, HW, HH, F.stand.x - p.ax, F.stand.y - p.ay, HW, HH);
    }
  }
  // 자는 표시: 작은 z 두 개가 번갈아 떠오르며 사라짐 (사람 그림이 아니라 기호)
  function drawZzz({ x, y }, t) {
    g.fillStyle = '#e1d5be';
    for (const [lag, big] of [[0, 1], [700, 0]]) {
      const u = ((t + lag) % 1400) / 1400, s = big ? 4 : 3, zx = x + Math.round(u * 6) + (big ? 0 : 5), zy = y - Math.round(u * 10) - (big ? 0 : 4);
      if (u > 0.85) continue; // 꼭대기에서 잠깐 사라졌다가 다시
      g.fillRect(zx, zy, s, 1); g.fillRect(zx + s - 2, zy + 1, 1, 1); if (s > 3) g.fillRect(zx + 1, zy + 2, 1, 1); g.fillRect(zx, zy + s - 1, s, 1);
    }
  }
  function loop() {
    if (dead || !canvas.isConnected) return;
    draw();
    const now = performance.now();
    timer = setTimeout(loop, (punchAt >= 0 && now - punchAt < hits.dur + 600) || shadowing(now) || poking(now) || posed(now) ? 35 : 125);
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
    // 샌드백 치기: 필살기 콤보(없으면 원투) 한 번 (치는 중엔 다시 눌러도 쌓이지 않음). 맞는 순간마다 onHit(번호, 펀치 수)
    // 동작 줄이기 설정이면 뻗은 잽 한 장 · 한 번만 맞음
    punch(onHit) {
      const now = performance.now();
      if (busy(now)) return false;
      punchAt = now;
      hits = still() ? { seq: [], dur: 620 } : comboTimeline(s.combo);
      const times = still() ? [0] : hits.seq.filter((g) => g.hit).map((g) => (HIT.img ? g.contactAt : (g.at + g.end) / 2));
      times.forEach((ms, i) => setTimeout(() => { if (dead) return; hitAt = performance.now(); onHit?.(i, times.length); }, ms));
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
    // 가구 누름: 동작(그림 · 시트)이 준비돼 있으면 가구에서 그 동작, 아니면 가구만 들썩
    // shortcut: 캐릭터가 가구 옆으로 순간이동 — 걸어가는 칸(시트 걷기를 뒤집어 그리기)은 소파 · 침대 그림까지 오면
    poke(style) {
      const now = performance.now(), p = POSES[style];
      if (busy(now)) return false;
      if (p && (p.sheet ? HIT.img : p.img)) { posing = p; poseAt = now; } else { pokeAt = now; pokeStyle = style; }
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
