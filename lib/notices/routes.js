// 공지 API
//   회원: 게시 중인 공지 목록 (읽음 · 팝업 여부) · 읽음 표시 · 다시 보지 않기
//   코치: 모든 공지 (예약 · 종료 포함) · 쓰기 · 고치기 · 지우기
const { route } = require('../core/router');
const { db, save } = require('../core/db');
const { send, fail } = require('../core/http');
const { uid, now } = require('../core/util');
const { all, statusOf, ordered, liveNotices } = require('./model');

const view = (n) => ({ id: n.id, title: n.title, body: n.body, popup: !!n.popup, pinned: !!n.pinned, start: n.start || '', end: n.end || '', createdAt: n.createdAt, updatedAt: n.updatedAt || n.createdAt });

// 회원: 게시 중인 공지 + 읽었는지 · 팝업으로 띄울지 / 코치: 전부 + 게시 상태
route('GET', '/api/notices', 'any', async (req, res, { me }) => {
  if (!me) return send(res, 200, { notices: ordered(all()).map((n) => ({ ...view(n), status: statusOf(n) })) });
  const read = new Set(me.noticeRead || []), hide = new Set(me.noticeHide || []);
  send(res, 200, { notices: liveNotices().map((n) => ({ ...view(n), read: read.has(n.id), showPopup: !!n.popup && !hide.has(n.id) })) });
});

// 회원: 읽음 표시 { ids: [...] } (목록에서 펼치거나 팝업으로 본 것)
route('POST', '/api/notices/read', 'member', async (req, res, { me, body }) => {
  const live = new Set(liveNotices().map((n) => n.id));
  const ids = (Array.isArray(body.ids) ? body.ids : []).filter((id) => live.has(id));
  const before = me.noticeRead || [];
  // 지워진 공지 id 는 정리 (목록이 끝없이 길어지지 않게)
  const exists = new Set(all().map((n) => n.id));
  const next = [...new Set([...before.filter((id) => exists.has(id)), ...ids])];
  if (next.length !== before.length || next.some((id, i) => id !== before[i])) { me.noticeRead = next; save(); }
  send(res, 200, { ok: true });
});

// 회원: 다시 보지 않기 (이 공지는 팝업으로 안 띄움, 목록에선 그대로 보임) — 읽음으로도 표시
route('POST', '/api/notices/:id/hide', 'member', async (req, res, { me, params }) => {
  if (!all().some((n) => n.id === params.id)) return fail(res, 404, '없는 공지예요.');
  me.noticeHide = [...new Set([...(me.noticeHide || []), params.id])];
  me.noticeRead = [...new Set([...(me.noticeRead || []), params.id])];
  save(); send(res, 200, { ok: true });
});

// ── 코치: 쓰기 · 고치기 · 지우기
const text = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');
const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : '');
function noticeInput(body) {
  const title = text(body.title, 60), content = text(body.body, 2000);
  if (!title) return { error: '제목을 입력해 주세요.' };
  if (!content) return { error: '내용을 입력해 주세요.' };
  const start = day(body.start), end = day(body.end);
  if (start && end && end < start) return { error: '게시 기간의 끝 날짜가 시작 날짜보다 빨라요.' };
  return { notice: { title, body: content, popup: !!body.popup, pinned: !!body.pinned, start, end } };
}

route('POST', '/api/coach/notices', 'coach', async (req, res, { body }) => {
  const { notice, error } = noticeInput(body);
  if (error) return fail(res, 400, error);
  if (all().length >= 200) return fail(res, 400, '공지는 200개까지 둘 수 있어요. 오래된 공지를 지워 주세요.');
  const n = { id: uid(), ...notice, createdAt: now() };
  db.notices = [...all(), n];
  save(); send(res, 201, { notice: { ...view(n), status: statusOf(n) } });
});

route('PUT', '/api/coach/notices/:id', 'coach', async (req, res, { params, body }) => {
  const n = all().find((x) => x.id === params.id);
  if (!n) return fail(res, 404, '없는 공지예요.');
  const { notice, error } = noticeInput(body);
  if (error) return fail(res, 400, error);
  Object.assign(n, notice, { updatedAt: now() });
  save(); send(res, 200, { notice: { ...view(n), status: statusOf(n) } });
});

route('DELETE', '/api/coach/notices/:id', 'coach', async (req, res, { params }) => {
  if (!all().some((n) => n.id === params.id)) return fail(res, 404, '없는 공지예요.');
  db.notices = all().filter((n) => n.id !== params.id);
  // 회원의 읽음 · 다시 보지 않기 목록에서도 정리
  for (const m of db.members) {
    if (m.noticeRead?.includes(params.id)) m.noticeRead = m.noticeRead.filter((id) => id !== params.id);
    if (m.noticeHide?.includes(params.id)) m.noticeHide = m.noticeHide.filter((id) => id !== params.id);
  }
  save(); send(res, 200, { ok: true });
});
