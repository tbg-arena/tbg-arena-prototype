// 선수 카드 · 능력치 막대 (홈, 선수 분석, 코치 회원 관리에서 같이 쓴다)
import { esc, record } from '../../core/ui.js';

export const STAT_LABEL = { power: ['PWR', '파워'], speed: ['SPD', '스피드'], stamina: ['STA', '체력'], iq: ['IQ', 'IQ'], chin: ['DEF', '맷집'] };

// 능력치 아이콘 (한 가지 색 도트): 글러브 · 번개 · 하트 · 전구 · 방패. 이름은 화면에 같이 적거나 title 로
const STAT_PX = {
  power: ['.####....', '#####.##.', '########.', '########.', '########.', '.######..', '..#####..', '..#####..', '.........'],
  speed: ['.....##..', '....##...', '...##....', '..#####..', '....##...', '...##....', '..##.....', '..#......', '.........'],
  stamina: ['.##...##.', '####.####', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....', '.........'],
  iq: ['..#####..', '.#######.', '.#######.', '.#######.', '..#####..', '...###...', '.........', '...###...', '....#....'],
  chin: ['#########', '#########', '####.####', '###...###', '####.####', '.#######.', '.#######.', '..#####..', '....#....'],
};
export const statIcon = (k) => `<svg class="stat-ic" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><path d="${STAT_PX[k].flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join('')}"/></svg>`;

// 등급 표시: 이름 옆 점 그림 하나 (신 등급 = 금 왕관, 생체 출전 = 은 메달). 히트맨 색, 외곽선 없음
// 격자 글자 → 색: l 밝은 금 · d 금 그늘 · r 빨강 · b 파랑 · g 은 · s 은 그늘 · w 흰 반짝이
const PX = { l: '#ffce93', d: '#dd855c', r: '#b51d38', b: '#225c99', g: '#b9d3d6', s: '#87a0ae', w: '#faefe6' };
const pixelIcon = (rows) => `<svg viewBox="0 0 ${rows[0].length} ${rows.length}">${rows.flatMap((row, y) => [...row].map((c, x) => (PX[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${PX[c]}"/>` : ''))).join('')}</svg>`;
const TIER = {
  god: ['신 등급', pixelIcon(['l..l..l', 'll.l.ll', 'lllllll', 'llwrwll', 'ddddddd'])],
  pro: ['생체 출전', pixelIcon(['rr...bb', '.rr.bb.', '..rbb..', '..ggg..', '.gwggg.', '.gggss.', '..sss..'])],
};
export const tierMark = (m) => (TIER[m?.tier] ? `<span class="tier ${m.tier}" role="img" aria-label="${TIER[m.tier][0]}" title="${TIER[m.tier][0]}">${TIER[m.tier][1]}</span>` : '');

// 막대 기준 = 능력치 최대치(99). 초반엔 짧은 게 정상 — 출석할수록 칸이 하나씩 차오르는 게 보이게
const STAT_MAX = 99;
export function statBars(stats) {
  return `<div class="stat-grid">${Object.entries(STAT_LABEL).map(([k, [ic, lb]]) => `
    <div class="statrow"><span class="sl"><i>${ic}</i>${lb}</span><div class="sbar"><i style="width:${Math.min(100, (stats[k] / STAT_MAX) * 100)}%"></i></div><b>${stats[k]}</b></div>`).join('')}</div>`;
}

// 오른 능력치 칩: { power: 1.2, stamina: 0.4 } → [PWR +1.2] [STA +0.4] (0.1 미만은 생략) — 홈 '오늘' 띠 · 기록 탭
export const gainChips = (g = {}) => Object.entries(STAT_LABEL).filter(([k]) => (g[k] || 0) >= 0.1)
  .map(([k, [, lb]]) => `<span class="gain">${statIcon(k)}${lb} <b class="px">+${g[k]}</b></span>`).join('');

// 상대 평가 (콜아웃 목록 · 선수 분석 공용): 상대 전투력 / 내 전투력으로 판정
export function verdict(o, me) {
  // 1.15배 넘으면 강적, 0.9배 미만이면 해볼 만함, 그 사이 호각
  const r = o.power / Math.max(1, me.power), diff = o.power - me.power;
  const [label, cls] = r > 1.15 ? ['강적', 'danger'] : r < 0.9 ? ['해볼 만함', 'edge'] : ['호각', 'even'];
  return { label, cls, diff };
}

// 홈의 내 선수 줄: 이름 · 전적 · 전투력 · 능력치 (모습은 위 체육관 장면에 있음)
export function fighterCard(m) {
  const badges = [m.streak >= 2 ? `<span class="badge red">${m.streak}연승 중</span>` : '', m.laps ? `<span class="badge red">31주 완주${m.laps > 1 ? ` ×${m.laps}` : ''}</span>` : '',
    ...(m.titles || []).map((t) => `<span class="badge solid">${esc(t)} 마스터</span>`)].join('');
  return `
    <div class="card profile">
      <div class="p-head">
        <div class="grow" style="min-width:0">
          <div class="name">${esc(m.name)}${tierMark(m)}</div>
          <div class="small muted">${record(m)}</div>
        </div>
        <div class="cp"><span>전투력</span><b>${m.power}</b></div>
      </div>
      ${badges ? `<div class="titles">${badges}</div>` : ''}
      <div class="p-stats">${Object.entries(STAT_LABEL).map(([k, [, lb]]) => `<div><span>${statIcon(k)}${lb}</span><b class="px">${m.stats[k]}</b></div>`).join('')}</div>
    </div>`;
}
