// 회원 관련 예전 데이터 정리 (core/migrations.js 참고)
const store = require('../core/store');
const { addMigration } = require('../core/migrations');
const { rebuildRecords } = require('../fights/model');
const { MOVES } = require('../fights/engine');
const { uid, now } = require('../core/util');
const { newMember } = require('./model');

// 신 등급 (m.god — 윤경만 코치. 예전 스크립트가 운영 DB에 넣어 둔 표시, 캐릭터 후광도 이걸 봄 fighter/model)
// 능력치 5개 100 + 모든 세부 기술(MOVES 전부) 숙련 100. 없는 기술은 새로 만든다.
// 이름이 아니라 m.god 을 보므로 동명이인이 신 등급이 되지 않는다. 새 신 등급 회원은 DB에서 m.god = true 로.
// GOD_V: 판 번호. 회원의 m.godV 가 이보다 낮을 때 한 번만 적용 → 이후 코치가 낮춰도 다시 덮어쓰지 않음
//   기술(세부 기술)을 새로 추가하면 GOD_V 를 1 올려 배포 → 신 등급 회원에게 새 기술까지 100으로 다시 맞춰짐
//   2: 스텝 분류(워킹·점프·사이드·피벗·L 스텝) · 스웨이 · 체크 훅 · 핀·블라인드 추가
const GOD_V = 2;
const GOD_LEVEL = 100; // 능력치 · 숙련 최대값 (코치 슬라이더 · 숙련 · 화면 막대가 모두 100 기준)
addMigration((db) => {
  let changed = false;
  for (const m of db.members) {
    if (!m.god || (m.godV || 1) >= GOD_V) continue;
    m.godV = GOD_V; changed = true;
    for (const k of Object.keys(m.stats)) m.stats[k] = GOD_LEVEL;
    for (const [category, moves] of Object.entries(MOVES)) for (const [move, name] of moves) {
      const have = db.skills.filter((s) => s.memberId === m.id && s.category === category && s.move === move);
      if (have.length) have.forEach((s) => { s.mastery = GOD_LEVEL; });
      else db.skills.push({ id: uid(), memberId: m.id, name, category, move, mastery: GOD_LEVEL, desc: '', createdAt: now() });
    }
    // 이미 있던 다른 이름의 기술도 (예: 수업으로 받은 '가드') 같이 100
    for (const s of db.skills) if (s.memberId === m.id) s.mastery = GOD_LEVEL;
  }
  return changed;
});

// 훈련/컨디션 시스템 제거 이전 데이터 정리
addMigration((db) => {
  for (const m of db.members) {
    if (m.attendDay === undefined) m.attendDay = m.attended ? m.trainDay : null;
    delete m.trainDay; delete m.trainsLeft; delete m.condition; delete m.condAt; delete m.belt;
  }
  return false;
});

// 삭제된 회원이 나온 경기·콜아웃 정리 (회원 삭제 때 같이 지우기 전에 삭제된 회원 포함)
// 지워진 경기가 있으면(또는 한 번도 안 맞춰봤으면) 전적을 남은 경기로 다시 계산
addMigration(async (db) => {
  const alive = new Set(db.members.map((m) => m.id));
  const orphanFights = db.fights.filter((f) => !alive.has(f.a) || !alive.has(f.b)).map((f) => f.id);
  const callouts = db.callouts.length;
  db.fights = db.fights.filter((f) => alive.has(f.a) && alive.has(f.b));
  db.callouts = db.callouts.filter((c) => alive.has(c.challengerId) && alive.has(c.opponentId));
  const rebuild = orphanFights.length > 0 || !db.recordsV;
  if (rebuild) { rebuildRecords(db); db.recordsV = 1; }
  if (orphanFights.length) await store.dropFights(orphanFights).catch((e) => console.error(e));
  return rebuild || db.callouts.length !== callouts;
});

// 첫 진도 설정(온보딩) 도입 초기화 (2026-12, 1회): 신 등급(m.god)을 뺀 모든 회원을 갓 가입한 상태로
// → 다음에 앱을 열면 모두 첫 진도 설정부터 다시 한다
// 남김: id · 이름 · 전화번호 · 성별 · 가입일 (로그인 세션은 아래 마이그레이션이 지움)
// 지움: 능력치 · 기술 · 수업 기록 · 필살기 · 전략 · 전적 · 경기 · 콜아웃 · 출석 · 코인 · 산 아이템 · 컨디셔닝
// 신 등급과 치른 경기도 지우므로 신 등급 전적은 남은 경기(신 등급끼리)로 다시 계산
// db.resetV 로 한 번만. 다시 초기화하려면 RESET_V 를 1 올려 배포 (되돌릴 수 없으니 배포 전 저장소 백업)
const RESET_V = 1;
addMigration(async (db) => {
  if ((db.resetV || 0) >= RESET_V) return false;
  const god = new Set(db.members.filter((m) => m.god).map((m) => m.id));
  const mine = (x) => god.has(x.memberId);
  db.members = db.members.map((m) => (god.has(m.id) ? m
    : { ...newMember({ name: m.name, phone: m.phone, gender: m.gender }), id: m.id, createdAt: m.createdAt }));
  db.skills = db.skills.filter(mine);
  db.lessons = db.lessons.filter(mine);
  db.conditioning = (db.conditioning || []).filter(mine);
  db.passes = (db.passes || []).filter(mine); // 예전 수강권 (출석 달력 복원용으로만 남아 있던 것)
  const dropped = db.fights.filter((f) => !god.has(f.a) || !god.has(f.b)).map((f) => f.id);
  db.fights = db.fights.filter((f) => god.has(f.a) && god.has(f.b));
  db.callouts = db.callouts.filter((c) => god.has(c.challengerId) && god.has(c.opponentId));
  rebuildRecords(db);
  db.resetV = RESET_V;
  if (dropped.length) await store.dropFights(dropped).catch((e) => console.error(e));
  console.log(`[reset] 회원 ${db.members.length - god.size}명 초기화 (신 등급 ${god.size}명 유지) · 경기 ${dropped.length}개 삭제`);
  return true;
});

// 온보딩 초기화 뒤 회원 로그인 세션 삭제 (1회): 모두 로그인부터 다시 → 로그인하면 첫 진도 설정 (신 등급 · 코치 세션은 그대로)
// 초기화(RESET_V 1)가 세션 삭제 없이 먼저 배포됐을 수 있어 따로 db.sessionResetV 로 한 번만
// (그 사이 온보딩을 마친 회원은 로그아웃만 되고 설정은 그대로)
addMigration((db) => {
  if ((db.sessionResetV || 0) >= 1) return false;
  const god = new Set(db.members.filter((m) => m.god).map((m) => m.id));
  let n = 0;
  for (const [token, s] of Object.entries(db.sessions || {})) {
    if (s.role === 'member' && !god.has(s.memberId)) { delete db.sessions[token]; n++; }
  }
  db.sessionResetV = 1;
  console.log(`[reset] 회원 로그인 세션 ${n}개 삭제`);
  return true;
});
