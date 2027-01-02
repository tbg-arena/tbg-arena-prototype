// 능력치 오각형 (기록 탭 '능력치'): 지금 능력치 다섯 개. 가장 낮은 능력치는 빨간 점
// 이번 주 오른 양은 오각형 위 칩(gainChips), 무엇을 더 하면 좋은지는 '지금 나에게 필요한 것'(서버 fighter/advice.js)
import { STAT_LABEL, statIcon } from './components.js';

const KEYS = Object.keys(STAT_LABEL); // 위(파워)부터 시계 방향
const MAX = 99; // 막대와 같은 기준 (components.js STAT_MAX)
const W = 300, H = 250, CX = 150, CY = 134, R = 80;
const at = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / KEYS.length; return [CX + r * Math.cos(a), CY + r * Math.sin(a)]; };
const poly = (rs) => rs.map((r, i) => at(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');

export function statRadar(stats) {
  const v = Object.fromEntries(KEYS.map((k) => [k, Math.floor(stats[k] || 0)]));
  const low = KEYS.filter((k) => v[k] < MAX).sort((a, b) => v[a] - v[b])[0] || null;
  // 바깥 선 = 내 가장 높은 능력치를 20 단위로 올린 값 (20 ~ 99). 0~99 그대로면 초반엔 도형이 가운데 점처럼 작아서 모양(균형)이 안 보임
  const top = Math.min(MAX, Math.max(20, Math.ceil(Math.max(...Object.values(v)) / 20) * 20));
  const rings = [0.25, 0.5, 0.75, 1].map((f) => `<polygon points="${poly(KEYS.map(() => R * f))}"/>`).join('');
  const axes = KEYS.map((_, i) => { const [x, y] = at(i, R); return `<line x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('');
  const rs = KEYS.map((k) => R * Math.min(1, v[k] / top));
  const dots = rs.map((r, i) => { const [x, y] = at(i, r); return `<rect class="${KEYS[i] === low ? 'low' : ''}" x="${(x - 3).toFixed(1)}" y="${(y - 3).toFixed(1)}" width="6" height="6"/>`; }).join('');
  // 이름표: 꼭짓점 바깥 (HTML 이라 글자가 또렷하고 아이콘을 그대로 씀)
  const labels = KEYS.map((k, i) => {
    const [x, y] = at(i, R + 28);
    return `<div class="rd-l ${k === low ? 'low' : ''}" style="left:${((x / W) * 100).toFixed(2)}%;top:${((y / H) * 100).toFixed(2)}%">
      <span class="rd-n">${statIcon(k)}${STAT_LABEL[k][1]}</span><b class="px">${v[k]}</b></div>`;
  }).join('');
  return `<div class="radar" role="img" aria-label="능력치: ${KEYS.map((k) => `${STAT_LABEL[k][1]} ${v[k]}`).join(', ')}${low ? `. 가장 낮은 능력치 ${STAT_LABEL[low][1]}` : ''}">
      <span class="rd-scale" aria-hidden="true">바깥 선 ${top}</span>
      <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
        <g class="rd-grid" shape-rendering="crispEdges">${rings}${axes}</g>
        <polygon class="rd-area" points="${poly(rs)}"/>${dots}
      </svg>${labels}
    </div>`;
}
