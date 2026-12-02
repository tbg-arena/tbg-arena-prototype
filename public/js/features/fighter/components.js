// 선수 카드 · 능력치 막대 (홈, 선수 분석, 코치 회원 관리에서 같이 쓴다)
import { esc, sprite, record } from '../../core/ui.js';
import { baseURL } from '../../arena/figure.js';

export const STAT_LABEL = { power: ['PWR', '파워'], speed: ['SPD', '스피드'], stamina: ['STA', '체력'], iq: ['IQ', 'IQ'], chin: ['DEF', '맷집'] };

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
  .map(([k, [ic, lb]]) => `<span class="gain px" title="${lb}">${ic} +${g[k]}</span>`).join('');

export function fighterCard(m, opts = {}) {
  return `
    <div class="card profile">
      <div class="p-head">
        <div class="sprite-box base"><img src="${baseURL(m)}" alt="" /></div>
        <div class="grow" style="min-width:0">
          ${m.streak >= 2 ? `<div class="small" style="margin-bottom:8px"><span class="badge red">${m.streak} WIN STREAK</span></div>` : ''}
          <div class="name ellipsis">${esc(m.name)}${tierMark(m)}</div>
          <div class="small">${record(m)} <span class="muted">· KO/TKO ${m.kos}</span></div>
        </div>
        <div class="cp"><span>POWER</span><b>${m.power}</b></div>
      </div>
      <div class="p-body">
      ${m.titles?.length || m.laps ? `<div class="titles">${m.laps ? `<span class="badge red">31주 완주${m.laps > 1 ? ` ×${m.laps}` : ''}</span>` : ''}${(m.titles || []).map((t) => `<span class="badge solid">${esc(t)} 마스터</span>`).join('')}</div>` : ''}
      ${statBars(m.stats)}
      <div class="row small muted" style="margin-top:12px"><span class="grow">랭킹 포인트 <b class="px" style="color:var(--text)">${m.points}</b></span><span>팬 <b class="px" style="color:var(--text)">${m.fans}</b></span></div>
      </div>
    </div>`;
}
