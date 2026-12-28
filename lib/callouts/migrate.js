// 콜아웃 예전 데이터 정리: 코치 승인 단계를 없애고 상대 수락으로 바꿈 (2026-12) → 승인 대기였던 콜아웃은 상대 수락 대기로
const { addMigration } = require('../core/migrations');

addMigration((db) => {
  let changed = false;
  for (const c of db.callouts) if (c.status === 'pending_coach') { c.status = 'pending_opponent'; changed = true; }
  return changed;
});
