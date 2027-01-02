// 배운 것 넣기 API (코치)
// - 커리큘럼: 주차 보기(누구나) · 추가 · 수정(순서 이동 포함) · 삭제 (코치)
// - 오늘 기록 시트 (코치 회원·기술 탭, 출석한 회원의 '오늘 기록'): 그 회원의 오늘 주차 저장 (운동은 회원이 직접 — training/)
// - '배운 것' 탭: 오늘 출석한 회원에게 각자 주차를 한 번에 넣고, 넣은 것을 되돌린다
require('./migrate');
const { route } = require('../core/router');
const { db, save } = require('../core/db');
const { send, fail } = require('../core/http');
const { uid } = require('../core/util');
const { CATEGORIES, validMove } = require('../fights/engine');
const { refresh } = require('../attendance/model');
const { addPrivateFields } = require('../fighter/model');
const { memberById, setStats } = require('../members/model');
const { coachName } = require('../nickname/model');
const { weeks, lessonsOf, lastWeek, nextWeek, lapsOf, todayWeek, give, undoDay } = require('./model');

// 처음 로그인: 아직 진도 설정을 안 했고 받은 기록도 없는 회원 (기록이 있으면 코치가 이미 넣어 준 것)
const SETUP_STAT_RANGE = 20;  // 첫 설정에서 회원이 능력치를 움직일 수 있는 폭 (주차로 오른 값 기준 ±) — setup.js 의 RANGE 와 같게
const SETUP_MASTERY_MAX = 30; // 첫 설정으로 들어가는 기술 숙련 상한 (그 위는 수업 · 코치가 올림)
const needsSetup = (m) => !m.setupDone && !lessonsOf(m.id).length;
// 코치 회원 목록에 실어서, 오늘 기록 시트가 바로 다음 주차를 채울 수 있게
addPrivateFields((m) => ({ lessonLast: lastWeek(m.id), lessonNext: nextWeek(m.id), lessonToday: todayWeek(m.id), needsSetup: needsSetup(m), selfStats: !!m.selfStats }));

// 회원이 직접 지금까지 배운 주차 · 능력치를 정한다 (한 번만, 이후엔 코치만 바꿈)
// { weeks: [주차 번호, ...], stats: { power: 0~100, ... } } — weeks 빈 배열 = 처음이에요
// 주차를 넣으면 기술 + 그 주차 능력치가 오르고, 마지막에 회원이 화면에서 맞춘 능력치로 덮는다 (화면에 본 값 = 저장되는 값)
route('POST', '/api/me/setup', 'member', async (req, res, { me, body }) => {
  if (!needsSetup(me)) return fail(res, 409, '이미 진도를 설정했어요. 바꾸려면 코치에게 말해 주세요.');
  const n = weeks().length;
  const picked = [...new Set((Array.isArray(body.weeks) ? body.weeks : []).map(Number))]
    .filter((w) => Number.isInteger(w) && w >= 1 && w <= n).sort((a, b) => a - b);
  const last = picked.at(-1) || 0;
  // 설정 전 숙련 (코치가 이미 넣어 준 기술은 이 값 밑으로 내려가지 않게)
  const before = new Map(db.skills.filter((x) => x.memberId === me.id).map((x) => [x.id, x.mastery]));
  for (const w of picked) {
    const rec = give(me, w, null, true);
    // 오래전에 배운 기술일수록 숙련을 조금 더: 마지막 주차 = 10, 한 주 앞설 때마다 +2, 최대 30 (회원 입력이라 크게 올리지 않음)
    // 같은 기술이 여러 주차에 나오면 give 가 +5 씩 더하므로 30으로 자르되, 원래 숙련보다는 낮추지 않는다 (대표 기술 + 추가 기술 모두)
    for (const part of rec ? [rec, ...(rec.extra || [])] : []) {
      const s = part.skillId && db.skills.find((x) => x.id === part.skillId);
      if (s) s.mastery = Math.max(before.get(s.id) ?? 0, Math.min(SETUP_MASTERY_MAX, Math.max(s.mastery, 10 + (last - w) * 2)));
    }
  }
  // 회원이 맞춘 능력치: 주차로 오른 지금 값 ±SETUP_STAT_RANGE 안에서만 (한 번에 100으로 올려 랭킹 1위가 되지 않게)
  if (body.stats) {
    const adj = {};
    for (const [k, cur] of Object.entries(me.stats)) {
      const v = Number(body.stats[k]);
      if (Number.isFinite(v)) adj[k] = Math.max(Math.round(cur) - SETUP_STAT_RANGE, Math.min(Math.round(cur) + SETUP_STAT_RANGE, v));
    }
    setStats(me, adj);
    me.selfStats = true; // 코치 화면에 '능력치 확인' 표시
  }
  me.setupDone = true;
  save(); send(res, 200, { given: picked.length });
});

// ── 커리큘럼
// moves: 이 주차에 배우는 기술 전부 (대표 + 추가) — 회원 커리큘럼 화면이 동작을 하나씩 보여 준다
// video: 코치가 넣은 동작 영상 링크 ('' = 없음)
const asSkill = ([name, category, move]) => ({ name, category, move });
const weekView = (w, i) => ({ week: i + 1, id: w.id, title: w.title, content: w.content, points: w.points, stats: w.stats, skill: w.skill?.[0] || null, skillCat: w.skill?.[1] || null, skillMove: w.skill?.[2] || null, also: (w.also || []).map((x) => x[0]),
  moves: [w.skill, ...(w.also || [])].filter(Boolean).map(asSkill), video: w.video || '' });
const curriculum = () => weeks().map(weekView);

route('GET', '/api/curriculum', 'any', async (req, res) => send(res, 200, curriculum()));

// 회원: 내가 받은 주차 (커리큘럼 화면의 진도). day = null 은 처음 로그인 때 직접 고른 지난 진도
route('GET', '/api/me/lessons', 'member', async (req, res, { me }) => {
  send(res, 200, lessonsOf(me.id).map((l) => ({ weekId: l.weekId, day: l.day })));
});

const STAT_KEYS = ['power', 'speed', 'stamina', 'iq', 'chin'];
const STAT_LIMIT = 5; // 주차 하나로 오를 수 있는 능력치 상한 (오타로 100 같은 값이 들어가지 않게)
const str = (v, n) => String(v ?? '').trim().slice(0, n);

// 동작 영상 링크: 비우면 없음. https 주소만 받는다 (유튜브는 화면 안에서 재생, 그 밖은 새 창 링크)
function readVideo(v) {
  const s = str(v, 300);
  if (!s) return { video: '' };
  try { const u = new URL(s); if (u.protocol === 'https:') return { video: u.href }; } catch {}
  return { error: '영상 링크는 https:// 로 시작하는 주소로 넣어 주세요.' };
}

// 코치가 보낸 주차 내용 검사 → { week } 또는 { error }
// video 를 안 보내면(예전 화면) 그 칸은 건드리지 않는다
function readWeek(body) {
  const title = str(body.title, 30);
  if (!title) return { error: '주차 이름을 입력해 주세요.' };
  const vid = body.video === undefined ? null : readVideo(body.video);
  if (vid?.error) return vid;
  const points = (Array.isArray(body.points) ? body.points : []).map((p) => str(p, 40)).filter(Boolean).slice(0, 6);
  let skill = null;
  if (body.skill) {
    const name = str(body.skill.name, 24), cat = body.skill.category, move = body.skill.move;
    if (!name || !CATEGORIES[cat] || !validMove(cat, move)) return { error: '기술 이름 · 분류 · 세부 기술을 확인해 주세요.' };
    skill = [name, cat, move];
  }
  const stats = {};
  for (const k of STAT_KEYS) {
    const v = Math.round(Number(body.stats?.[k]) * 2) / 2; // 0.5 단위
    if (Number.isFinite(v) && v > 0) stats[k] = Math.min(STAT_LIMIT, v);
  }
  return { week: { title, content: str(body.content, 100), points, skill, stats, ...(vid && { video: vid.video }) } };
}
// at: 넣을 자리 (1 = 맨 앞). 없거나 범위 밖이면 맨 뒤
const placeAt = (list, item, at) => {
  const i = Number.isInteger(at) && at >= 1 && at <= list.length + 1 ? at - 1 : list.length;
  list.splice(i, 0, item);
};

route('POST', '/api/coach/curriculum', 'coach', async (req, res, { body }) => {
  const { week, error } = readWeek(body);
  if (error) return fail(res, 400, error);
  if (weeks().length >= 100) return fail(res, 400, '주차는 100개까지 만들 수 있어요.');
  placeAt(db.curriculum, { id: uid(), ...week }, parseInt(body.at, 10));
  save(); send(res, 201, curriculum());
});

route('PUT', '/api/coach/curriculum/:id', 'coach', async (req, res, { params, body }) => {
  const i = weeks().findIndex((w) => w.id === params.id);
  if (i < 0) return fail(res, 404, '주차를 찾을 수 없어요.');
  const { week, error } = readWeek(body);
  if (error) return fail(res, 400, error);
  const [cur] = db.curriculum.splice(i, 1);
  placeAt(db.curriculum, { ...cur, ...week }, body.at == null ? i + 1 : parseInt(body.at, 10));
  save(); send(res, 200, curriculum());
});

// 지워도 이미 받은 회원의 기술 · 능력치 · 기록은 그대로 (진도 계산에서만 빠진다)
route('DELETE', '/api/coach/curriculum/:id', 'coach', async (req, res, { params }) => {
  if (!weeks().some((w) => w.id === params.id)) return fail(res, 404, '주차를 찾을 수 없어요.');
  db.curriculum = weeks().filter((w) => w.id !== params.id);
  save(); send(res, 200, curriculum());
});

// ── 회원별 진도 (전체 회원: 검색으로 출석 안 찍은 회원도 넣을 수 있게. 100명대라 한 번에 보내도 가볍다)
route('GET', '/api/coach/lessons', 'coach', async (req, res) => {
  send(res, 200, db.members.map((m) => ({
    id: m.id, name: coachName(m), attended: refresh(m).attended,
    last: lastWeek(m.id), next: nextWeek(m.id), laps: lapsOf(m.id), today: todayWeek(m.id),
  })));
});

// 오늘 기록 시트: { week: 숫자 | null(진도 안 나감) }
// 다시 저장하면 오늘 기록을 되돌리고 새로 넣는다 (주차를 고쳐 저장해도 숙련이 두 번 오르지 않게)
route('POST', '/api/coach/members/:id/today', 'coach', async (req, res, { params, body }) => {
  const m = memberById(params.id);
  if (!m) return fail(res, 404, '회원을 찾을 수 없습니다.');
  if (!refresh(m).attended) return fail(res, 409, '오늘 출석한 회원만 기록할 수 있어요.');
  const week = body.week == null ? null : parseInt(body.week, 10);
  if (week !== null && !weeks()[week - 1]) return fail(res, 400, '주차를 다시 골라 주세요.');
  undoDay(m);
  const lesson = week ? give(m, week) : null;
  save(); send(res, 200, { week: lesson?.week || null });
});

const MAX_BATCH = 200;
const idsOf = (list) => (Array.isArray(list) ? list.slice(0, MAX_BATCH) : []);

// { items: [{ memberId, week }] } → 오늘 이미 받은 회원은 건너뜀
route('POST', '/api/coach/lessons', 'coach', async (req, res, { body }) => {
  let given = 0, skipped = 0;
  for (const it of idsOf(body.items)) {
    const m = memberById(it?.memberId), week = parseInt(it?.week, 10);
    if (m && give(m, week)) given++; else skipped++;
  }
  if (!given && !skipped) return fail(res, 400, '넣을 회원을 골라 주세요.');
  if (given) save();
  send(res, 200, { given, skipped });
});

// { memberIds: [...] } → 그 회원들이 오늘 받은 주차를 없던 일로 (운동 기록은 그대로)
route('POST', '/api/coach/lessons/undo', 'coach', async (req, res, { body }) => {
  let undone = 0;
  for (const id of idsOf(body.memberIds)) { const m = memberById(id); if (m && undoDay(m)) undone++; }
  if (undone) save();
  send(res, 200, { undone });
});
