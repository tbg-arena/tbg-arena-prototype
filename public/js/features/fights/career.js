// 회원 커리어 탭: 전적 · 피니시 칭호 · 경기 기록 (내 훈련 카드는 '기록' 탭으로 옮김 — conditioning/member.js)
import { state } from '../../core/state.js';
import { esc, pixIcon } from '../../core/ui.js';
import { api } from '../../core/api.js';
import { memberTab } from '../../core/tabs.js';
import { fightRow, resultMark } from './components.js';
import { bandView, mountBand } from '../fighter/bands.js';

memberTab({
  id: 'career', order: 40, label: '커리어',
  icon: pixIcon(['............', '############', '##.#########', '##.#......##', '.#.#######..', '.#.#....##..', '##.#########', '##.#.....###', '############', '............']),
  dot: ({ me }) => me.unseenFights.length, // 아직 안 본 경기 수
  load: async () => ({ fights: await api('GET', '/api/fights') }),
  view: ({ me, fights }) => careerView(me, fights),
  bind: ({ me }) => { mountBand('career', [me.member]); },
});

function careerView(me, fights) {
  const m = me.member;
  const fin = Object.entries(m.finishes).sort((a, b) => b[1] - a[1]);
  const goal = state.meta.finishTitleAt;
  const played = m.wins + m.losses + m.draws;
  const rate = played ? Math.round((m.wins / played) * 100) + '%' : '-';
  // 최근 5경기 흐름 (아직 중계를 안 본 경기는 결과를 숨김)
  const form = fights.filter((f) => !f.hidden && f.result).slice(0, 5).map((f) => resultMark(f.result, m.id)).join('');
  return `
    ${bandView()}
    <div class="career-top"><div class="grow"><h1>${m.wins}<i>승</i>${m.losses}<i>패</i>${m.draws ? `${m.draws}<i>무</i>` : ''}</h1>
      <div class="muted small">KO ${m.kos}번 · 승률 ${rate} · 팬 ${m.fans}명</div></div>${form ? `<div class="form-row" aria-label="최근 경기">${form}</div>` : ''}</div>
    <div class="section-title">피니시 칭호 <span class="muted">같은 기술 ${goal}번</span></div>
    ${fin.length ? `<div class="card">${fin.map(([k, c]) => `
      <div class="row" style="margin:6px 0"><span class="grow"><b>${esc(k)}</b>${c >= goal ? ` <span class="badge solid">${esc(k)} 마스터</span>` : ''}</span><span class="muted small">${Math.min(c, goal)}/${goal}</span></div>
      ${c < goal ? `<div class="pips">${Array.from({ length: goal }, (_, i) => `<i class="${i < c ? 'on' : ''}"></i>`).join('')}</div>` : ''}`).join('')}</div>`
      : '<div class="card empty">아직 피니시가 없어요. KO나 TKO로 이겨보세요!</div>'}
    <div class="section-title">경기 기록</div>
    ${fights.length ? fights.map((f) => fightRow(f, m.id)).join('') : '<div class="card empty">아직 경기 기록이 없어요. 콜아웃으로 첫 경기를 잡으세요!</div>'}`;
}
