// 마이룸: 방 상태 (꾸미기 · 진열장) · 화면에 보낼 방 정보
//   m.room = { theme, cabinet, bag, furniture: 꾸미기 상품 id (종류마다 하나), shelf?: [트로피 id | null × SHELF] } — shelf 가 없으면 자동 진열
//   m.roomOwned = [산 꾸미기 상품 id] — 옷(m.owned)과 따로 둔다 (상점 옷 목록 · 착용 규칙과 섞이지 않게)
const { addPrivateFields, viewFor, tierOf, memberLook } = require('../fighter/model');
const { coinsFor } = require('../shop/model');
const { REQUIRE_LABEL } = require('../shop/items');
const { KINDS, ITEMS, DEFAULT_DECOR } = require('./items');
const { trophiesOf } = require('./trophies');

const SHELF = 6; // 진열장 칸 (2단 × 3칸)
const LABEL = { ...REQUIRE_LABEL, trophies: '대회 트로피' };

const itemById = (id) => ITEMS.find((it) => it.id === id);
const fits = (it, m) => !it.godOnly || !!m.god; // 신 등급 전용은 신 등급 회원만 보고 살 수 있음
// 가진 꾸미기: 기본 + 산 것 + (신 등급이면) 신 등급 전용 무료 상품
const owned = (m) => new Set([...ITEMS.filter((it) => it.basic || (it.godOnly && !it.price && m.god)).map((it) => it.id), ...(m.roomOwned || [])]);
// 종류마다 지금 쓰는 상품 (없거나 · 못 쓰는 것이면 기본)
function decorOf(m) {
  const mine = owned(m);
  return Object.fromEntries(KINDS.map(([kind]) => {
    const it = itemById(m.room?.[kind]);
    return [kind, it && it.kind === kind && mine.has(it.id) && fits(it, m) ? it : itemById(DEFAULT_DECOR[kind])];
  }));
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

// 방 화면 정보. owner = 방 주인, me = 보는 회원 (코치면 null)
function roomView(owner, me) {
  const trophies = trophiesOf(owner);
  const decor = decorOf(owner);
  const out = {
    mine: !!me && me.id === owner.id,
    member: { id: owner.id, name: owner.name, gender: owner.gender || 'M', tier: tierOf(owner), look: memberLook(owner) },
    decor: Object.fromEntries(Object.entries(decor).map(([kind, it]) => [kind, { id: it.id, name: it.name, art: it.art }])),
    shelf: shelfOf(owner, trophies).map((t) => t?.id || null),
    autoShelf: !Array.isArray(owner.room?.shelf),
    trophies,
    shelfSize: SHELF,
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
        owned: mine.has(it.id), using: decor[it.kind].id === it.id, require: req, unlocked: req.every((x) => x.ok) };
    }),
  };
}

// 코치 회원 목록 · 내 정보에 대회 트로피 원본 (코치 화면에서 수정 · 삭제할 때 씀)
addPrivateFields((m) => ({ trophies: m.trophies || [] }));

module.exports = { SHELF, itemById, fits, owned, progressOf, requireOf, roomView, trophiesOf };
