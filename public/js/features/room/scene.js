// 마이룸 방 그림: 배경 테마(art.js renderRoom) 위에 장식장(renderCabinet) · 진열장 트로피 · 샌드백 · 경기 캐릭터를 정수 좌표로 겹쳐 그리고 움직인다
//   꾸미기 = { theme, cabinet, bag: 상품 art, furniture: [놓인 가구 art], neon: [벽에 건 네온사인 art] } (서버 lib/room/items.js) — 어떤 조합이든 LAYOUT 좌표는 같다
//   네온사인은 은은하게 켜져 있다가 가끔 지직 깜빡이고, 누르면 깜빡 (동작 줄이기면 늘 켜짐)
//   캐릭터 = 경기 화면과 같은 히트맨 시트(public/img/hitman/sheet.png)를 회원 장비대로 꾸민 것 (hitman.js customize · kitFromLook)
//     서기 6칸으로 숨쉬기 / 샌드백을 누르면 방 주인의 필살기 콤보(없으면 원투) — 펀치마다 주먹이 가장 멀리 뻗는 칸에서 샌드백이 맞아 흔들린다
//     캐릭터를 누르면 섀도우 — SHADOW 순서대로 시트 줄(걷기 스텝 · 잽 · 막기 · 대시)을 제자리에서 이어 탄다
//     가구를 누르면 가구 동작: 덤벨 · 소파 · 로잉머신 = 시트와 덤벨 그림(public/img/room/curl.png)을 부위별로 떼어 관절에 맞춘 자세 (puppet.js)
//       / 침대 = 시트 서기 칸의 머리를 왼쪽으로 눕힘
//     시트가 없으면(라이선스 때문에 git 에 없음 — 받은 사람만 넣음) 옛 도트 캐릭터(sprite.js)로 그린다 (경기 화면과 같은 규칙)
//   동작 줄이기 설정이면 숨쉬기 · 흔들림 없이 정지 그림, 샌드백 · 캐릭터를 누르면 뻗은 잽 한 장만 잠깐
import { RW, RH, LAYOUT, floorPath, renderRoom, renderCabinet, renderStand, cabinetOnRight, renderTrophy, renderBag, renderFurniture, renderNeon, NEON_BOX, BAG_SWING,
  FURNITURE_STYLES, CABINET_ORIGIN, CABINET_TOP, BAG_X, BAG_TOP, actSpot, paintOrder, spotBox, footOf, fitSpot, isFree, nearestSpot, arrange } from './art.js';
import { drawSprite, lookOf, SIDE, SW, SH, OX, OY } from '../../arena/sprite.js';
import { customize, kitFromLook } from '../../arena/hitman.js';
import { poseCanvas } from '../../arena/pose-img.js';
import { mkCanvas } from '../../arena/util.js';
import { MOVE_FX } from '../../arena/moves.js';
import { SIT, SIT_FRONT, sitFrontPose, ROW, ROW_STROKE, CURL, CURL_REP, ARM, HEAD, bodyBase, straightArm, sitPose, rowPose, curlPose } from './puppet.js';

export { RW, RH, LAYOUT, FURNITURE_STYLES, CABINET_ORIGIN, BAG_X, spotBox, footOf, paintOrder, fitSpot, isFree, nearestSpot };

// 서버 방 정보의 decor({ 종류: { id, name, art, pos } | [ … ] })에서 방에 그릴 것만
//   tryIds = 미리 바꿔 보는 { 종류: 상품 id } (가구는 더해서 보여 줌) · spots = 화면에서 옮긴 자리 { 가구 id | 'bag' | 'cabinet': pos } (저장된 자리보다 먼저)
//   → { theme, cabinet, bag: art, furniture · neon: [{ ...art, id, name, pos }], spots: { bag, cabinet } } — 자리는 모두 정해진 값 (art.js arrange)
export function decorArtsOf(decor, items, tryIds = {}, spots = {}) {
  const tried = (kind) => tryIds[kind] && items.find((it) => it.id === tryIds[kind]);
  const withTry = (kind) => { const extra = tried(kind), have = decor[kind] || []; return [...have, ...(extra && !have.some((x) => x.id === extra.id) ? [extra] : [])]; }; // 바꿔 보는 것은 더해서
  const all = withTry('furniture'), neons = withTry('neon');
  const list = all.filter((x, i) => FURNITURE_STYLES.includes(x.art?.style) && all.findIndex((y) => y.art?.style === x.art.style) === i);
  const at = arrange({ bag: spots.bag || decor.bag.pos, cabinet: spots.cabinet || decor.cabinet.pos, list: list.map((x) => ({ style: x.art.style, pos: spots[x.id] || x.pos })),
    neons: neons.map((x) => spots[x.id] || x.pos || null) });
  return {
    ...Object.fromEntries(['theme', 'cabinet', 'bag'].map((k) => [k, tried(k)?.art || decor[k].art])),
    furniture: list.map((x, i) => ({ ...x.art, id: x.id, name: x.name, pos: at.list[i] })),
    neon: neons.map((x, i) => ({ ...x.art, id: x.id, name: x.name, pos: at.neons[i] })),
    spots: { bag: at.bag, cabinet: at.cabinet },
  };
}

const toCanvas = ({ w, h, data }) => {
  const c = mkCanvas(w, h);
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
  return c;
};
const cache = new Map();
const cached = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const artOr = (art) => (art && Object.keys(art).length ? art : undefined); // 빈 설정이면 그림 함수의 기본값
// 배경 테마 (벽 · 바닥 · 매트 · 포스터) · 장식장 (틀 + 빈 칸, 방 좌표 x · y 에 놓음)
export const themeCanvas = (art, onRight = false) => cached(`th|${onRight}|${JSON.stringify(art)}`, () => toCanvas({ w: RW, h: RH, data: renderRoom(artOr(art), onRight) }));
const standCanvas = () => cached('stand', () => { const r = renderStand(), c = toCanvas(r); c.ox = r.ox; c.top = r.top; return c; });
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
// 네온사인 (lit: 1 켜짐 · NEON_DIM 깜빡이는 중 · 0 꺼짐)
const NEON_DIM = 0.35;
export const neonCanvas = (art, lit = 1) => cached(`n|${lit}|${JSON.stringify(art)}`, () => toCanvas(renderNeon(artOr(art), lit)));
export const furnitureCanvas = (art, poke = 0, dir = 0, layer = 'all') => cached(`f|${layer}|${dir}|${poke}|${JSON.stringify(art)}`, () => toCanvas(renderFurniture(artOr(art), poke, dir, layer)));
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
    // 뻗은 글러브 끝까지 거리 (발 기준, 팔은 puppet.js straightArm) → 캐릭터를 샌드백에 주먹이 닿는 자리에 세운다
    HIT.reach = ARM.tip - HIT.ax;
    HIT.img = img; ok(true);
  };
  img.onerror = () => ok(false);
  img.src = '/img/hitman/sheet.png';
});
// 장비대로 꾸민 시트 (같은 장비면 한 번만 — 입어 보기로 바꿀 때마다 새로 만들지 않게 최근 것 몇 개만 기억, 맨손 시트도 따로)
const sheets = new Map();
// 맨손: 글러브를 피부색으로 (그늘은 customize 가 어둡게), 손목 커프는 흰 붕대 — 덤벨 · 로잉처럼 글러브 벗고 하는 운동
const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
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
    if (img === HIT.img) { // 뻗은 펀치 칸 두 줄의 고무 팔
      const g = c.getContext('2d'), id = g.getImageData(0, 0, c.width, c.height);
      for (const row of [HROW.jab1, HROW.jab2]) straightArm({ w: c.width, data: id.data }, CONTACT, row, { glove: rgbOf(kit.gloves), accent: kit.accent && rgbOf(kit.accent), cuff: rgbOf(kit.cuff || '#b9d3d6') });
      g.putImageData(id, 0, 0);
    }
    sheets.set(key, c);
  }
  return sheets.get(key);
}

// ── 가구 동작 (가구 style → 동작). furn = 동작 중 가구 그림 poke 값 (덤벨 하나 빠짐 · 쿠션 꺼짐)
//   sheet 'curl'(CURL_REP 한 번) · 'sit'(숨쉬기 2칸) · 'row'(ROW_STROKE 한 바퀴) = puppet.js, 'lie' = 시트 서기 칸 머리 — 칸당 ms 로 dur 동안
// shortcut: 눕기는 서기 칸 머리만 씀 — data/prompts/마이룸-동작-프롬프트.md 그림이 오면 src 로 바꿈
// 길이는 모두 3~4초
const POSES = {
  weights: { sheet: 'curl', ms: 90, dur: 90 * CURL_REP.length * 3, furn: 2 }, // 세 번 들기
  sofa: { sheet: 'sit', ms: 900, dur: 3600, furn: 1 },
  bed: { sheet: 'lie', ms: 300, dur: 3600, furn: 2 },
  rower: { sheet: 'row', ms: 110, dur: 110 * ROW_STROKE.length * 3 }, // 세 번 당김
};
const LIE_HEAD = 26;  // 서기 칸에서 앞 글러브가 시작하는 줄 — 눕힐 땐 이 위(머리)만, 몸은 이불
// 팔 없이 선 몸 한 장 (시트 + 덤벨 그림으로 한 번만 만듦, puppet.js bodyBase)
let bodyImg = null;
if (typeof Image !== 'undefined') hitReady.then((ok) => {
  if (!ok) return;
  const img = new Image();
  img.onload = () => {
    const px = (i) => { const c = mkCanvas(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); return pixels(c); };
    bodyImg = toCanvas(bodyBase(px(HIT.img), px(img))); bodyImg.src = 'body'; // src = sheetFor 의 이름표
  };
  img.src = '/img/room/curl.png';
});

// 관절 자세 그림 (장비 · 칸마다 한 번만 만듦). 재료: 맨손으로 꾸민 시트 + 덤벨 동작 그림
const puppets = new Map(), pixels = (c) => ({ w: c.width, h: c.height, data: c.getContext('2d').getImageData(0, 0, c.width, c.height).data });
function puppetFrame(look, kind, k, tilt = 0) {
  const sheet = sheetFor(look, HIT.img, true), body = sheetFor(look, bodyImg, true), kit = kitFromLook(look);
  let set = puppets.get(sheet);
  if (!set) {
    if (puppets.size >= 4) puppets.delete(puppets.keys().next().value);
    const sleeve = kit.top && kit.topKind === 'tee' ? rgbOf(kit.top) : null;
    puppets.set(sheet, set = { parts: [pixels(sheet), pixels(body), sleeve] });
  }
  const [make, frames] = { sit: [sitPose, [0, 1]], row: [rowPose, ROW_STROKE], curl: [curlPose, CURL_REP] }[kind], i = k % frames.length;
  return (set[`${kind}${i}|${tilt}`] ||= toCanvas(make(...set.parts, frames[i], tilt)));
}

// 정면 소파: 프로필에 쓰는 정면 그림(장비 · 헤어를 입힌 것)을 줄여 앉힘 (puppet.js sitFrontPose). 숨쉬기 2칸
const fronts = new Map();
function frontFrame(look, k) {
  const F = look.gender === 'F', kit = kitFromLook(look), key = `${F}|${JSON.stringify(look.gear)}`;
  if (!fronts.has(key)) {
    if (fronts.size >= 4) fronts.delete(fronts.keys().next().value);
    const px = pixels(poseCanvas(kit, F, look.gear.arts, look.gear.hairArt));
    fronts.set(key, [0, 1].map((breath) => toCanvas(sitFrontPose(px, F, kit, breath))));
  }
  return fronts.get(key)[k % 2];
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

// 방에 놓인 것들의 그리는 순서 (바닥 칸 기준, 뒤 · 왼쪽부터). items = [{ style, pos }] → 순서대로
export const roomOrder = (items) => paintOrder(items.map(({ style, pos }) => { const f = footOf(style, pos); return [f.u, f.y, 0, f.w, f.h, 1]; })).map((i) => items[i]);

// canvas 에 방을 띄운다. s = { who: { id, gender, look }, decor: decorArtsOf 결과, shelf: [트로피 | null × 6], combo?: 필살기 (없으면 원투) }
//   decor 의 자리(pos · spots)대로 놓고 뒤에 있는 것부터 그린다 (roomOrder). edit = { sel: { style, pos } | null, bad } 이면 바닥에 격자 + 고른 것의 바닥 칸
// 돌려주는 것: set(바뀐 것만) · punch() · shadow() · poke(가구 style) · destroy()
export function mountRoom(canvas, s) {
  // 방은 240×200 으로 그리고, 화면에는 정수배로 키워 올린 뒤 브라우저가 부드럽게 줄인다 (바로 1.6배로 늘리면 점 크기가 들쭉날쭉해 움직일 때 깨져 보임)
  const buf = mkCanvas(RW, RH), g = buf.getContext('2d'), view = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  function present() {
    const n = Math.max(2, Math.min(8, Math.ceil((canvas.clientWidth || RW) * (window.devicePixelRatio || 1) / RW)));
    if (canvas.width !== RW * n) { canvas.width = RW * n; canvas.height = RH * n; }
    view.imageSmoothingEnabled = false;
    view.drawImage(buf, 0, 0, RW * n, RH * n);
  }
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
  const busy = (now) => punching(now) || shadowing(now); // 가구 동작은 막지 않음: 다른 것을 누르면 바로 넘어감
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
  function draw(now = performance.now()) { paint(now); present(); }
  function paint(now) {
    g.clearRect(0, 0, RW, RH);
    g.drawImage(themeCanvas(s.decor.theme, cabinetOnRight(s.decor.spots.cabinet.x)), 0, 0);
    if (s.edit) drawGrid();
    const cab = cabinetCanvas(s.decor.cabinet), cx = s.decor.spots.cabinet.x, ox = cx - CABINET_ORIGIN.x, oy = CABINET_TOP - CABINET_ORIGIN.y;
    (s.decor.neon || []).forEach((n, i) => drawNeon(n, i, now)); // 벽에 건 네온 (장식장과는 안 겹침)
    if (s.decor.theme?.style === 'roof') { const st = standCanvas(); g.drawImage(st, cx - st.ox, st.top); } // 옥상은 걸 벽이 없음
    g.drawImage(cab, cx, CABINET_TOP);
    s.shelf.forEach((t, i) => {
      const slot = LAYOUT.shelf[i];
      if (!t || !slot) return;
      const c = trophyCanvas(t);
      g.drawImage(c, Math.round(slot.x + ox + (slot.w - c.width) / 2), slot.y + oy + slot.h - c.height); // 칸 아래 가운데에 세움
    });
    roomOrder([{ style: 'bag', pos: s.decor.spots.bag }, ...s.decor.furniture]).forEach((x) => (x.style === 'bag' ? drawBag(now) : drawFurniture(x, now)));
  }
  // 네온 깜빡임: 네온마다 몇 초에 한 번 지직(꺼짐 · 켜짐 · 흐림), 누른 네온은 바로 깜빡. 칸(NEON_BOX) 가운데에 그림
  const FLICKER = [0, 1, NEON_DIM, 1, 0, NEON_DIM, 1], FLICK_MS = 70, flickAt = new Map();
  function neonLit(n, i, now) {
    if (still()) return 1;
    const tap = flickAt.get(n.id), step = (t) => FLICKER[Math.floor(t / FLICK_MS)] ?? 1;
    if (tap >= 0 && now - tap < FLICKER.length * FLICK_MS) return step(now - tap);
    const t = neonT(i, now);
    return t < FLICKER.length * FLICK_MS ? step(t) : 1;
  }
  const neonPeriod = (i) => 5200 + i * 1900, neonT = (i, now) => (now - t0 + i * 2300) % neonPeriod(i); // 네온마다 다른 때에
  // 깜빡이는 중이거나 곧 깜빡임 → 그림을 자주 (깜빡임 칸을 놓치지 않게)
  const neonBusy = (now) => !still() && (s.decor.neon || []).some((n, i) => {
    const len = FLICKER.length * FLICK_MS, tap = flickAt.get(n.id), t = neonT(i, now);
    return (tap >= 0 && now - tap < len + 70) || t < len + 70 || t > neonPeriod(i) - 130;
  });
  function drawNeon(n, i, now) {
    const c = neonCanvas(n, neonLit(n, i, now));
    g.drawImage(c, n.pos.x + Math.floor((NEON_BOX.w - c.width) / 2), n.pos.floor + Math.floor((NEON_BOX.h - c.height) / 2));
  }
  // 배치 모드: 바닥 격자 + 고른 것이 차지하는 바닥 (빨강 = 못 놓는 자리)
  function drawGrid() {
    g.save();
    g.beginPath(); floorPath.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip();
    g.fillStyle = 'rgba(250,239,230,.13)';
    for (let y = 120; y < RH; y += 12) g.fillRect(0, y, RW, 1);
    for (let y = 112; y < RH; y++) for (let u = 41; u < RW + 130; u += 20) g.fillRect(Math.round(u - (y - 112) * 1.5), y, 1, 1); // 깊이 방향 = 벽 밑선 각도
    const { sel, bad } = s.edit;
    if (sel && sel.style !== 'cabinet' && sel.style !== 'neon') { const f = footOf(sel.style, sel.pos); g.fillStyle = bad ? 'rgba(181,29,56,.75)' : 'rgba(250,239,230,.4)'; for (let y = f.y; y < f.y + f.h; y++) g.fillRect(Math.round(f.u - (y - 111) * 1.5), y, f.w, 1); }
    g.restore();
  }
  // 샌드백(천장에서 내려온 체인) + 그 앞 캐릭터
  function drawBag(now) {
    const { x: bx, floor } = s.decor.spots.bag, ax = bx + BAG_X, top = floor - BAG_TOP;
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(ax - 11, floor - 5, 22, 3); g.fillRect(ax - 8, floor - 6, 16, 5);
    for (let y = 0; y < top; y++) { g.fillStyle = '#252929'; g.fillRect(ax - 1, y, 3, 1); g.fillStyle = y % 2 ? '#72766f' : '#a3a193'; g.fillRect(y % 3 ? ax : ax - 1, y, 1, 1); }
    const bag = bagCanvas(s.decor.bag, swingAt(now));
    g.drawImage(bag, ax - bag.ax, top - bag.ay);
    if (posed(now)) return; // 가구 옆에 있음
    if (HIT.img) {
      // 맞는 칸 글러브 끝이 샌드백 몸통에 3점 묻히는 자리 (멈춘 샌드백 기준)
      const still0 = bagCanvas(s.decor.bag, 0), x = ax - still0.ax + still0.left + 3 - HIT.reach, [row, i] = frameAt(now);
      g.drawImage(sheetFor(look), i * HW, row * HH, HW, HH, x - HIT.ax, floor - HIT.ay, HW, HH);
    } else {
      drawSprite(sg, look, SIDE.L, { hand: 0, ...oldPose(now) });
      g.drawImage(sp, ax - 39 - OX, floor - OY);
    }
  }
  // 가구 하나 + 그 가구에서 하는 동작. 캐릭터보다 앞에 있는 부분(앞 팔걸이 …)은 캐릭터 위에 그린다
  function drawFurniture({ pos, id, name, ...art }, now) {
    const box = spotBox(art.style, pos), p = posing, at = posed(now) && p === POSES[art.style] ? actSpot(art.style, pos, s.decor.furniture) : null;
    if (!at) {
      const bump = poking(now) && pokeStyle === art.style && !still() ? Math.floor((now - pokeAt) / 120) % 2 : 0;
      g.drawImage(furnitureCanvas(art, bump, pos.dir), box.x, box.y);
      return;
    }
    const k = still() ? 0 : Math.floor((now - poseAt) / p.ms), use = p.sheet === 'row' ? -1 - ROW_STROKE[k % ROW_STROKE.length][0] : p.furn, drawLayer = (layer) => g.drawImage(furnitureCanvas(art, use, pos.dir, layer), box.x, box.y);
    const layered = p.sheet === 'sit' || p.sheet === 'row' || p.sheet === 'lie' && pos.dir % 2; // 앉는 가구 · 세로 침대(머리판이 앞에 옴)는 캐릭터 앞 · 뒤로 나눠 그림
    drawLayer(layered ? 'back' : 'all');
    g.save(); g.translate(at.x, at.y);
    if (p.sheet === 'sit' && !pos.dir) g.drawImage(frontFrame(look, k), 2 - SIT_FRONT.ox, -1 - SIT_FRONT.oy); // 정면 소파는 앞을 보고 앉음
    else { if (at.flip) g.scale(-1, 1); drawPose(p, k, at.tilt); }
    g.restore();
    if (layered) drawLayer('front');
    if (p.sheet === 'lie' && !still()) drawZzz({ x: at.x + 2, y: at.y - 14 }, now - poseAt);
  }
  // 몸이 닿는 점(좌석 · 베개 · 발)을 0,0 으로 두고 그린다
  function drawPose(p, k, tilt) {
    if (p.sheet === 'lie' && tilt) { // 세로 침대: 옆으로 누운 머리 — 정수리가 머리판 쪽 (머리판이 앞이면 거꾸로), 숨쉬기는 한 점
      const [x, y, w, h] = HEAD.r;
      g.translate(0, (tilt > 0 ? 2 : -11) + Math.floor(k / 3) % 2); g.scale(tilt, tilt);
      g.drawImage(sheetFor(look, bodyImg, true), x, y, w, h, x - HEAD.px, -h, w, h);
      return;
    }
    if (p.sheet === 'lie') { // 서기 칸을 왼쪽으로 눕힘: 칸 (x, y) → (y - 20, 51 - x) — 머리는 베개, 얼굴은 위. 몸은 솟은 이불(가구 그림)
      g.save(); g.transform(0, -1, 1, 0, -20, 51);
      g.drawImage(sheetFor(look), (k % HN.idle) * HW, 0, HW, LIE_HEAD, 0, 0, HW, LIE_HEAD);
      g.restore();
      return;
    }
    const at = { sit: SIT, row: ROW, curl: CURL }[p.sheet];
    g.drawImage(puppetFrame(look, p.sheet, k, tilt), -at.ox, -at.oy);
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
    timer = setTimeout(loop, (punchAt >= 0 && now - punchAt < hits.dur + 600) || shadowing(now) || poking(now) || posed(now) || neonBusy(now) ? 35 : 125);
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
      posing = null; punchAt = now;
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
      posing = null; shadowAt = now;
      clearTimeout(timer); loop();
      return true;
    },
    // 가구 누름: 동작(그림 · 시트)이 준비돼 있으면 가구에서 그 동작, 아니면 가구만 들썩
    // shortcut: 캐릭터가 가구 옆으로 순간이동 — 걸어가는 칸(시트 걷기를 뒤집어 그리기)은 소파 · 침대 그림까지 오면
    poke(style) {
      const now = performance.now(), p = s.decor.furniture.some((x) => x.style === style) && POSES[style];
      if (busy(now) || (p && p === posing && posed(now))) return false; // 하던 동작을 또 누르면 처음부터 다시 하지 않음
      if (p && bodyImg) { posing = p; poseAt = now; } else { posing = null; pokeAt = now; pokeStyle = style; }
      clearTimeout(timer); loop();
      return true;
    },
    // 네온 누름: 그 네온만 지직 깜빡 (id = 네온 상품 id)
    flick(id) {
      if (still() || !(s.decor.neon || []).some((n) => n.id === id)) return false;
      flickAt.set(id, performance.now());
      clearTimeout(timer); loop();
      return true;
    },
    destroy() { dead = true; clearTimeout(timer); },
  };
}

// 꾸미기 상품 썸네일 (목록 칸): 배경 = 테마 특징이 보이는 뒷벽 부분, 장식장 · 샌드백 = 그림 그대로
export const THEME_THUMB = { x: 137, y: 13, w: 84, h: 76 }; // 네온 · 사진 · 해 · 라커가 보이는 뒷벽 오른쪽
export function decorCanvas(kind, art) {
  if (kind === 'cabinet') return cabinetCanvas(art);
  if (kind === 'neon') return neonCanvas(art, 1);
  if (kind === 'bag') return bagCanvas(art, 0);
  if (kind === 'furniture') return furnitureCanvas(art);
  return cached(`tt|${JSON.stringify(art)}`, () => {
    const { x, y, w, h } = THEME_THUMB, c = mkCanvas(w, h);
    c.getContext('2d').drawImage(themeCanvas(art), x, y, w, h, 0, 0, w, h);
    return c;
  });
}
