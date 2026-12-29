// 기술 목록 (분류별로 접었다 펴는 카드). 홈, 선수 분석, 코치 회원 관리에서 같이 쓴다.
import { state } from '../../core/state.js';
import { esc, svg } from '../../core/ui.js';

// 분류 아이콘: 탭 아이콘과 같은 선 그림 (펀치가 나가는 방향 · 과녁 · 방패 · 발걸음)
const ICONS = {
  jab: '<path d="M3 12h13M11 7l5 5-5 5M20 4v16"/>', hook: '<path d="M4 20v-6a7 7 0 017-7h9M15 2l5 5-5 5"/>', uppercut: '<path d="M12 21V4M6 10l6-6 6 6"/>',
  body: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>', defense: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>', step: '<path d="M3 19h6v-6h6V7h6"/>',
};
export const catIcon = (k) => svg(ICONS[k] || '<path d="M5 12h14"/>');
export const cat = (k) => state.meta.categories[k] || { label: k };
export const masteryBar = (m) => `<div class="mbar"><i style="width:${m}%"></i></div>`;

// opts.coach: 숙련 −5/+5·삭제 버튼 표시 (버튼 동작은 skills/admin.js)
export function skillGroups(skills, opts = {}) {
  const groups = {};
  for (const s of skills) (groups[s.category] = groups[s.category] || []).push(s);
  const keys = Object.keys(state.meta.categories).filter((k) => groups[k]);
  if (!keys.length) return `<div class="card empty">${opts.empty || '아직 배운 기술이 없어요.<br/>코치에게 배운 기술 등록을 요청하세요!'}</div>`;
  return keys.map((k) => {
    const list = groups[k].sort((a, b) => b.mastery - a.mastery);
    const avg = Math.round(list.reduce((s, x) => s + x.mastery, 0) / list.length);
    return `<details class="card group" ${opts.open ? 'open' : ''}>
      <summary class="row"><div class="type-dot">${catIcon(k)}</div><div class="grow"><b>${cat(k).label}</b> <span class="muted small">${list.length}개</span></div>
        <div class="avg">${avg}</div><span class="muted chev">▸</span></summary>
      <div class="skills">${list.map((s) => `
        <div class="skillrow"><div class="grow"><div class="sname">${esc(s.name)}</div>${masteryBar(s.mastery)}${s.desc ? `<div class="muted small">${esc(s.desc)}</div>` : ''}</div>
          <div class="mval">${s.mastery}</div>
          ${opts.coach ? `<div class="row" style="gap:4px"><button class="btn sm" data-mdown="${s.id}">−5</button><button class="btn sm navy" data-mup="${s.id}">+5</button><button class="btn sm ghost" data-delskill="${s.id}">✕</button></div>` : ''}
        </div>`).join('')}</div>
    </details>`;
  }).join('');
}
