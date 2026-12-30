// 마이룸 API
//   회원: 내 방 · 다른 회원 방 구경 · 꾸미기(배경 · 장식장 · 샌드백 · 가구 · 네온) 사기 · 바꾸기(가구 · 네온은 놓기 · 치우기) · 진열장 고르기
//   코치: 회원의 대회 트로피 등록 · 수정 · 삭제
const { route } = require('../core/router');
const { save } = require('../core/db');
const { send, fail } = require('../core/http');
const { uid, now } = require('../core/util');
const { memberById } = require('../members/model');
const { viewFor } = require('../fighter/model');
const { coinsFor } = require('../shop/model');
const { placeOf } = require('./trophies');
const { ITEMS, MULTI } = require('./items');
const { spotOk, SHELF, MAX_PLACED, itemById, fits, owned, placeDecor, progressOf, requireOf, roomView, trophiesOf } = require('./model');

// 소개 페이지(/intro)의 방: 꾸미기 상품 그림만 (로그인 전이라 공개 — 신 등급 전용은 빼고)
route('GET', '/api/room-items', null, async (req, res) => {
  send(res, 200, ITEMS.filter((it) => !it.godOnly).map(({ id, kind, name, art }) => ({ id, kind, name, art })));
});

// ── 회원: 방 보기
route('GET', '/api/room', 'member', async (req, res, { me }) => {
  send(res, 200, roomView(me, me));
});
// 다른 회원 방 구경 (코치도 볼 수 있음). 내 id 면 내 방과 같음
route('GET', '/api/room/:id', 'any', async (req, res, { params, me }) => {
  const owner = memberById(params.id);
  if (!owner) return fail(res, 404, '회원을 찾을 수 없습니다.');
  send(res, 200, roomView(owner, me));
});

// ── 회원: 꾸미기 사기 · 바꾸기 { itemId } — 살 때 pos 를 같이 보내면 방에 놓아 본 그 자리에 놓는다 (구매와 한 번에 저장)
route('POST', '/api/room/buy', 'member', async (req, res, { me, body }) => {
  const it = itemById(body.itemId);
  if (!it || !fits(it, me)) return fail(res, 404, '없는 상품이에요.');
  if (owned(me).has(it.id)) return fail(res, 409, '이미 가진 상품이에요.');
  const { pos } = body;
  if (pos != null && (!MULTI.has(it.kind) || !spotOk(pos))) return fail(res, 400, '가구 자리가 방 밖이에요.');
  const view = viewFor(me);
  if (!requireOf(it, progressOf(me, view)).every((x) => x.ok)) return fail(res, 403, '아직 구매 조건을 채우지 못했어요.');
  if (coinsFor(me, view) < it.price) return fail(res, 400, '코인이 부족해요.');
  me.coins = (me.coins || 0) - it.price;
  me.roomOwned = [...(me.roomOwned || []), it.id];
  const placed = placeDecor(me, it, false); // 사면 바로 방에 적용 (가구 · 네온은 놓음 — 벽이 꽉 찼으면 사기만)
  if (placed && pos) me.room.spots = { ...me.room.spots, [it.id]: { x: pos.x, floor: pos.floor, dir: pos.dir } };
  save(); send(res, 200, { ...roomView(me, me), ...(placed ? {} : { full: true }) });
});
route('POST', '/api/room/use', 'member', async (req, res, { me, body }) => {
  const it = itemById(body.itemId);
  if (!it || !fits(it, me) || !owned(me).has(it.id)) return fail(res, 404, '가진 상품만 쓸 수 있어요.');
  if (!placeDecor(me, it, true)) return fail(res, 400, `${it.kind === 'neon' ? '네온사인' : '이 종류'}은 ${MAX_PLACED[it.kind]}개까지 걸 수 있어요. 하나를 떼고 걸어 주세요.`); // 가구 · 네온은 눌러서 놓기 · 치우기
  save(); send(res, 200, roomView(me, me));
});

// ── 회원: 배치 바꾸기 { spots: { 가구 · 네온 id | 'bag' | 'cabinet': { x, floor, dir } } } — 방에 놓인 것만, 보낸 것만 바꿈 (네온의 floor = 벽에서 위쪽 끝 줄)
route('PUT', '/api/room/spots', 'member', async (req, res, { me, body }) => {
  const spots = body.spots;
  if (!spots || typeof spots !== 'object' || Array.isArray(spots)) return fail(res, 400, '가구 자리 정보가 없어요.');
  const { decor } = roomView(me, me), placed = new Set(['bag', 'cabinet', ...decor.furniture.map((d) => d.id), ...decor.neon.map((d) => d.id)]);
  for (const [id, p] of Object.entries(spots)) {
    if (!placed.has(id)) return fail(res, 400, '방에 놓인 가구만 옮길 수 있어요.');
    if (!spotOk(p)) return fail(res, 400, '가구 자리가 방 밖이에요.');
  }
  const clean = Object.fromEntries(Object.entries(spots).map(([id, p]) => [id, { x: p.x, floor: p.floor, dir: p.dir }])); // 다른 값은 저장하지 않음
  me.room = { ...me.room, spots: { ...me.room?.spots, ...clean } };
  save(); send(res, 200, roomView(me, me));
});

// ── 회원: 진열장 고르기 { shelf: [트로피 id | null × 6] } · { auto: true } 면 자동 진열로 되돌림
route('PUT', '/api/room/shelf', 'member', async (req, res, { me, body }) => {
  if (body.auto) {
    const { shelf, ...rest } = me.room || {};
    me.room = rest;
    save(); return send(res, 200, roomView(me, me));
  }
  if (!Array.isArray(body.shelf)) return fail(res, 400, '진열장 정보가 없어요.');
  const ids = new Set(trophiesOf(me).map((t) => t.id));
  const shelf = Array.from({ length: SHELF }, (_, i) => body.shelf[i] ?? null);
  if (shelf.some((id) => id !== null && !ids.has(id))) return fail(res, 400, '받은 트로피만 진열할 수 있어요.');
  if (new Set(shelf.filter(Boolean)).size !== shelf.filter(Boolean).length) return fail(res, 400, '같은 트로피를 두 칸에 놓을 수 없어요.');
  me.room = { ...me.room, shelf };
  save(); send(res, 200, roomView(me, me));
});

// ── 코치: 대회 트로피
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
function trophyInput(body) {
  const name = text(body.name, 40), place = placeOf(body.place);
  if (!name) return { error: '대회 이름을 입력해 주세요.' };
  if (!isDate(body.date)) return { error: '대회 날짜를 골라 주세요.' };
  if (place === null) return { error: '결과를 골라 주세요.' };
  return { trophy: { name, date: body.date, division: text(body.division, 20), place } };
}

route('POST', '/api/coach/members/:id/trophies', 'coach', async (req, res, { params, body }) => {
  const m = memberById(params.id);
  if (!m) return fail(res, 404, '회원을 찾을 수 없습니다.');
  const { trophy, error } = trophyInput(body);
  if (error) return fail(res, 400, error);
  if ((m.trophies || []).length >= 50) return fail(res, 400, '트로피는 50개까지 등록할 수 있어요.');
  m.trophies = [...(m.trophies || []), { id: uid(), ...trophy, at: now() }];
  if (!m.god) m.pro = true; // 대회에 나갔으니 이름 옆 '생체 출전' 메달도 켠다
  save(); send(res, 201, { trophies: m.trophies });
});

route('PUT', '/api/coach/members/:id/trophies/:tid', 'coach', async (req, res, { params, body }) => {
  const m = memberById(params.id);
  const t = m?.trophies?.find((x) => x.id === params.tid);
  if (!t) return fail(res, 404, '트로피를 찾을 수 없습니다.');
  const { trophy, error } = trophyInput(body);
  if (error) return fail(res, 400, error);
  Object.assign(t, trophy);
  save(); send(res, 200, { trophies: m.trophies });
});

route('DELETE', '/api/coach/members/:id/trophies/:tid', 'coach', async (req, res, { params }) => {
  const m = memberById(params.id);
  if (!m?.trophies?.some((x) => x.id === params.tid)) return fail(res, 404, '트로피를 찾을 수 없습니다.');
  m.trophies = m.trophies.filter((x) => x.id !== params.tid);
  if (!m.trophies.length) delete m.trophies;
  save(); send(res, 200, { trophies: m.trophies || [] });
});
