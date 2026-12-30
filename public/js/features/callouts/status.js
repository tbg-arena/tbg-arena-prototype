// 콜아웃 상태 배지
export const STATUS = {
  pending_opponent: ['상대 수락 대기', 'badge blue'],
  playing: ['경기 준비', 'badge blue'], // 수락한 회원이 직접 싸우기 전 (15분이 지나면 자동 경기)
  rejected: ['코치 반려', 'badge'], // 예전 데이터 표시용 (코치 승인 단계는 없어짐)
  declined: ['상대 거절', 'badge'],
  cancelled: ['취소됨', 'badge'],
  done: ['경기 완료', 'badge green'],
  live: ['중계 보기', 'badge gold'], // 경기는 치러졌지만 아직 중계를 안 봄
};

export const statusBadge = (c) => { const [t, cls] = STATUS[c.live ? 'live' : c.status]; return `<span class="${cls}">${t}</span>`; };
