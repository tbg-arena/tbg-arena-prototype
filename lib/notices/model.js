// 공지: 코치가 쓰고, 회원은 목록 · 팝업으로 본다
//   db.notices = [{ id, title, body, popup, pinned, start?, end?, createdAt, updatedAt }]
//     popup: 회원이 앱에 들어올 때 팝업으로 띄움 (회원이 '다시 보지 않기' 를 누르기 전까지)
//     pinned: 목록 맨 위에 고정 · start / end: 게시 기간 (YYYY-MM-DD, 비우면 제한 없음 — 그 기간에만 회원에게 보임)
//   회원별: m.noticeRead = [읽은 공지 id] (종 아이콘 숫자) · m.noticeHide = [다시 보지 않기 한 공지 id] (팝업만 안 띄움)
const { db } = require('../core/db');
const { today } = require('../core/util');
const { addPrivateFields } = require('../fighter/model');

const all = () => db.notices || [];
// 게시 상태: 예약(시작 전) · 게시 중 · 종료(기간 지남)
function statusOf(n, day = today()) {
  if (n.start && n.start > day) return 'scheduled';
  if (n.end && n.end < day) return 'ended';
  return 'live';
}
// 목록 순서: 고정 먼저, 그다음 최근 쓴 것
const ordered = (list) => list.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt - a.createdAt);
// 회원에게 보이는 공지 (게시 중인 것만)
const liveNotices = () => ordered(all().filter((n) => statusOf(n) === 'live'));
const unreadOf = (m) => { const read = new Set(m.noticeRead || []); return liveNotices().filter((n) => !read.has(n.id)).length; };

// 회원 정보에 안 읽은 공지 수 (위쪽 종 아이콘 숫자)
addPrivateFields((m) => ({ noticeUnread: unreadOf(m) }));

module.exports = { all, statusOf, ordered, liveNotices, unreadOf };
