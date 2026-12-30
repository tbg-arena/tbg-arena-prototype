// 경기 기록 한 줄 · 시간/결과 표기 (커리어 탭, 코치 경기 탭, 중계 화면)
import { esc, ago } from '../../core/ui.js';

export const clock = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
export const methodText = (r) => (r.method === '판정' ? `${r.detail} 판정` : `${r.method} · ${r.round}R ${clock(r.time)}`);

// 승 · 패 · 무 표시: 상자 없이 도트 글자. KO 로 이기면 'KO'
export function resultMark(r, id) {
  const [text, cls, label] = !r.winnerId ? ['무', 'd', '무승부'] : r.winnerId !== id ? ['패', 'l', '패'] : /KO/.test(r.method) ? ['KO', 'k', 'KO 승'] : ['승', 'w', '승'];
  return `<span class="res ${cls}" role="img" aria-label="${label}">${text}</span>`;
}

// myId 가 있으면 그 회원 기준 (vs 상대 · WIN/LOSE), 없으면 코치용 (두 선수 · 이긴 쪽에 '승')
export function fightRow(f, myId) {
  const r = f.result;
  if (myId) {
    const opp = f.a === myId ? f.bName : f.aName;
    if (f.hidden) return `<div class="list-item" data-go="#/fight/${f.id}" style="cursor:pointer">
      <div class="grow" style="min-width:0"><div class="lname ellipsis">${esc(opp)}</div><div class="muted small">결과는 중계를 보면 공개 · ${ago(f.createdAt)}</div></div>
      <span class="badge gold">중계 보기</span></div>`;
    const d = f.delta?.[myId];
    return `<div class="list-item" data-go="#/fight/${f.id}" style="cursor:pointer">
      ${resultMark(r, myId)}
      <div class="grow" style="min-width:0"><div class="lname ellipsis">${esc(opp)}</div><div class="muted small">${methodText(r)}${r.skill ? ` · ${esc(r.skill)}` : ''}</div></div>
      <div style="text-align:right">${d != null ? `<div class="${d >= 0 ? 'delta-up' : 'delta-down'}">${d >= 0 ? '+' : ''}${d}</div>` : ''}<div class="muted small">${ago(f.createdAt)}</div></div></div>`;
  }
  if (f.hidden) return `<div class="list-item" data-go="#/fight/${f.id}" style="cursor:pointer">
    <div class="grow" style="min-width:0"><div style="font-weight:800" class="ellipsis">${esc(f.aName)} vs ${esc(f.bName)}</div><div class="muted small">결과는 중계를 보면 공개 · ${ago(f.createdAt)}</div></div>
    <span class="badge gold">중계 보기</span></div>`;
  return `<div class="list-item" data-go="#/fight/${f.id}" style="cursor:pointer">
    <div class="grow" style="min-width:0">${[[f.a, f.aName], [f.b, f.bName]].map(([id, name]) => `<div style="font-weight:800">${r.winnerId === id ? resultMark(r, id) : '<span class="res"></span>'}${esc(name)}</div>`).join('')}
      <div class="muted small">${methodText(r)} · ${ago(f.createdAt)}</div></div>
    ${r.winnerId ? '' : '<span class="badge">무승부</span>'}</div>`; // 이름이 길어서(닉네임 + 실명) 한 줄에 한 명씩
}
