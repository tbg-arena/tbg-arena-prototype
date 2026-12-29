// 마이룸: 방 상태 (꾸미기 · 진열장) · 화면에 보낼 방 정보
//   m.room = { theme, cabinet, bag: 꾸미기 상품 id (종류마다 하나), furniture · neon: [놓인 상품 id] (MULTI — 없으면 기본 목록, [] = 다 치움)
//            spots?: { 가구 id | 'bag' | 'cabinet': { x, floor, dir 방향 0~3 } } 회원이 옮긴 자리 (없으면 화면의 기본 자리 — 놓을 수 있는 바닥 규칙은 화면 art.js fitSpot), shelf?: [트로피 id | null × SHELF] } — shelf 가 없으면 자동 진열
//   m.roomOwned = [산 꾸미기 상품 id] — 옷(m.owned)과 따로 둔다 (상점 옷 목록 · 착용 규칙과 섞이지 않게)
const { addPrivateFields, viewFor, tierOf, memberLook } = require('../fighter/model');
const { nameFor } = require('../nickname/model');
const { coinsFor } = require('../shop/model');
const { REQUIRE_LABEL } = require('../shop/items');
const { KINDS, MULTI, MAX_PLACED, ITEMS, DEFAULT_DECOR } = require('./items');
const { trophiesOf } = require('./trophies');
const { skillsOf } = require('../skills/model');
const { CATEGORIES, FIN_LEN, validMove, guessMove } = require('../fights/engine');

const SHELF = 6; // 진열장 칸 (2단 × 3칸)
const LABEL = { ...REQUIRE_LABEL, trophies: '대회 트로피' };

const itemById = (id) => ITEMS.find((it) => it.id === id);
const fits = (it, m) => !it.godOnly || !!m.god; // 신 등급 전용은 신 등급 회원만 보고 살 수 있음
// 가진 꾸미기: 기본 + 산 것 + (신 등급이면) 신 등급 전용 무료 상품
const owned = (m) => new Set([...ITEMS.filter((it) => it.basic || (it.godOnly && !it.price && m.god)).map((it) => it.id), ...(m.roomOwned || [])]);
// 종류마다 지금 쓰는 상품 (없거나 · 못 쓰는 것이면 기본). MULTI 종류는 놓인 상품 목록
function decorOf(m) {
  const mine = owned(m), ok = (it, kind) => it && it.kind === kind && mine.has(it.id) && fits(it, m);
  return Object.fromEntries(KINDS.map(([kind]) => {
    if (MULTI.has(kind)) return [kind, [].concat(m.room?.[kind] ?? DEFAULT_DECOR[kind]).map(itemById).filter((it) => ok(it, kind))]; // 옛 저장(id 하나)도 목록으로
    const it = itemById(m.room?.[kind]);
    return [kind, ok(it, kind) ? it : itemById(DEFAULT_DECOR[kind])];
  }));
}
// 상품을 방에 씀: 보통 종류는 바꿔 끼움, MULTI 는 놓기 · 치우기 (toggle = 이미 놓였으면 치움)
// → false = 더 놓을 자리가 없음 (MAX_PLACED — 네온은 3개까지), 아무것도 안 바꿈
function placeDecor(m, it, toggle) {
  if (!MULTI.has(it.kind)) { m.room = { ...m.room, [it.kind]: it.id }; return true; }
  const ids = decorOf(m)[it.kind].map((x) => x.id), on = ids.includes(it.id);
  if (!on && ids.length >= (MAX_PLACED[it.kind] ?? Infinity)) return false;
  m.room = { ...m.room, [it.kind]: on && toggle ? ids.filter((id) => id !== it.id) : on ? ids : [...ids, it.id] };
  return true;
}

// 자동 진열: 최근 대회부터 (trophiesOf 가 최근 날짜 순으로 준다)
function autoShelf(list) {
  const out = list.slice(0, SHELF);
  return [...out, ...Array(SHELF - out.length).fill(null)];
}
// 진열장: 회원이 고른 대로 (고른 트로피가 사라졌으면 빈 칸)
function shelfOf(m, list) {
  if (!Array.isArray(m.room?.shelf)) return autoShelf(list);
  const byId = new Map(list.map((t) => [t.id, t]));
  return Array.from({ length: SHELF }, (_, i) => byId.get(m.room.shelf[i]) || null);
}

// 구매 조건 확인용 기록 (보는 회원 기준 — 상점과 같은 규칙) + 대회 트로피 개수
function progressOf(m, view) {
  const r = view?.rec.get(m.id) || m;
  return { points: r.points, fans: r.fans, wins: r.wins, kos: r.kos, attendCount: m.attendCount || 0, trophies: (m.trophies || []).length };
}
const requireOf = (it, have) => Object.entries(it.require || {})
  .map(([key, need]) => ({ key, label: LABEL[key] || key, need, have: have[key] || 0, ok: (have[key] || 0) >= need }));

// 샌드백을 누르면 치는 콤보 = 방 주인의 필살기 (경기 엔진과 같은 규칙: 지워진 기술은 빼고, 너무 짧으면 없음 → 화면이 원투)
//   화면에 필요한 것만: 기술 그룹(attack · defense · step) · 세부 동작(경기 화면 동작 이름)
function comboOf(m) {
  const skills = skillsOf(m.id);
  const list = (Array.isArray(m.finisher) ? m.finisher : []).map((id) => skills.find((s) => s.id === id)).filter((s) => s && CATEGORIES[s.category]);
  if (list.length < FIN_LEN.min) return null;
  return list.map((s) => ({ name: s.name, group: CATEGORIES[s.category].group, move: validMove(s.category, s.move) ? s.move : guessMove(s.category, s.name) }));
}

// 저장된 자리. dir 이 없으면 방을 넓히기 전(176×144, 바닥 92~136)에 저장한 것 → 지금 방(240×200, 바닥 122~188) 비율로 옮김
function spotOf(m, key) {
  const p = m.room?.spots?.[key];
  if (!p) return null;
  return Number.isInteger(p.dir) ? p : { x: Math.round(p.x * 240 / 176), floor: Math.round(122 + (p.floor - 92) * 1.5), dir: 0 };
}

// 방 화면 정보. owner = 방 주인, me = 보는 회원 (코치면 null)
function roomView(owner, me) {
  const trophies = trophiesOf(owner);
  const decor = decorOf(owner);
  const out = {
    mine: !!me && me.id === owner.id,
    member: { id: owner.id, name: nameFor(owner, me), gender: owner.gender || 'M', tier: tierOf(owner), look: memberLook(owner) },
    decor: Object.fromEntries(Object.entries(decor).map(([kind, it]) => {
      const pick = (x) => ({ id: x.id, name: x.name, art: x.art });
      return [kind, Array.isArray(it) ? it.map((x) => ({ ...pick(x), pos: spotOf(owner, x.id) })) : { ...pick(it), pos: spotOf(owner, kind) }];
    })),
    shelf: shelfOf(owner, trophies).map((t) => t?.id || null),
    autoShelf: !Array.isArray(owner.room?.shelf),
    trophies,
    shelfSize: SHELF,
    combo: comboOf(owner),
  };
  if (!out.mine) return out;
  const view = viewFor(me); // 코인 · 구매 조건은 보는 회원 기준 (안 본 경기는 빼고)
  const have = progressOf(me, view), mine = owned(me);
  return {
    ...out,
    coins: coinsFor(me, view),
    kinds: KINDS,
    items: ITEMS.filter((it) => fits(it, me)).map((it) => {
      const req = requireOf(it, have);
      return { id: it.id, kind: it.kind, name: it.name, desc: it.desc || '', price: it.price, basic: !!it.basic, god: !!it.godOnly, art: it.art,
        owned: mine.has(it.id), using: [].concat(decor[it.kind]).some((x) => x.id === it.id), require: req, unlocked: req.every((x) => x.ok) };
    }),
  };
}

// 코치 회원 목록 · 내 정보에 대회 트로피 원본 (코치 화면에서 수정 · 삭제할 때 씀)
addPrivateFields((m) => ({ trophies: m.trophies || [] }));

// 자리 저장값 검사: 방 그림(240×200) 안의 정수 + 방향 0~3 (바닥 · 겹침 규칙은 화면이 맞춰 보냄)
const inRange = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const spotOk = (p) => !!p && inRange(p.x, 240) && inRange(p.floor, 200) && inRange(p.dir, 3);

module.exports = { spotOk, SHELF, MAX_PLACED, itemById, fits, owned, placeDecor, progressOf, requireOf, roomView, trophiesOf };
