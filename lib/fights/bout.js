// 직접 조작 경기의 서버 쪽: 선수 카드 만들기 · 버튼 기록 검사 · 다시 돌려서 결과 확정 · 중계 문장으로 바꾸기
// 규칙은 public/js/arena/bout.mjs 하나 (화면과 같은 파일). 화면이 보낸 승패는 받지 않는다
const { CATEGORIES, combatPower, josa, moveOf } = require('./engine');
const rules = import('../../public/js/arena/bout.mjs');

const isEvade = (s) => CATEGORIES[s.category].group !== 'attack';
const skillCard = (s) => { const c = CATEGORIES[s.category]; return { id: s.id, name: s.name, cat: s.category, move: moveOf(s), mastery: s.mastery, dmg: c.dmg || 0, big: c.big || 0, low: c.target === 'body', evade: isEvade(s) }; };
// 화면에 보내는 선수 정보 (경기 시작 때의 능력치 · 기술로 고정)
function cardOf(m, skills, finisher, power, foePower) {
  const known = skills.filter((s) => CATEGORIES[s.category]).map(skillCard), fin = (finisher || []).map((id) => known.find((s) => s.id === id)).filter(Boolean);
  return {
    id: m.id, stats: Object.fromEntries(Object.entries(m.stats).map(([k, v]) => [k, Math.floor(v)])), style: m.strategy.style, guard: m.strategy.guard, focus: m.strategy.focus || [],
    attacks: known.filter((s) => !s.evade), evade: known.filter((s) => s.evade).sort((a, b) => b.mastery - a.mastery)[0] || null,
    finisher: fin.length ? fin : null, finMult: Math.max(1, Math.min(1.6, 1.2 * (1 + (foePower / Math.max(1, power) - 1) * 0.5))), // 센 상대일수록 더 세게 (engine.js 와 같음)
  };
}
const setupOf = (A, B, sa, sb, fin, seed) => {
  const pa = combatPower(A, sa), pb = combatPower(B, sb);
  return { seed, human: B.id, powerA: pa, powerB: pb, a: cardOf(A, sa, fin[A.id], pa, pb), b: cardOf(B, sb, fin[B.id], pb, pa) };
};

// 버튼 기록 모양 검사: [[박자, 버튼들], …] 박자는 늘어나기만, 한 박자에 버튼 6개까지
const MAX_INPUTS = 6000;
const validInputs = (list) => Array.isArray(list) && list.length <= MAX_INPUTS && list.every((x, i) => Array.isArray(x) && x.length === 2 && Number.isInteger(x[0]) && x[0] >= 1 && (!i || x[0] > list[i - 1][0]) && typeof x[1] === 'string' && /^[jshubgrdft]{1,6}$/.test(x[1]));

// 진행 기록 → 중계 이벤트 (자동 경기와 같은 모양 · 같은 말투). 잔펀치는 6초에 하나만 남겨 중계가 늘어지지 않게
function toEvents(log, a, b, result) {
  const N = { [a]: '{A}', [b]: '{B}' }, other = (id) => (id === a ? b : a), out = [];
  let last = -99, lastR = 0;
  for (const e of log) {
    const x = e.act, att = x && N[x.att], def = x && N[other(x.att)], push = (type, text) => { out.push({ r: e.r, t: e.t, type, text, by: e.by, hp: e.hp, pos: 'stand', top: null, act: type === 'finish' || type === 'round' || type === 'info' ? null : x }); last = e.t; lastR = e.r; };
    if (e.type === 'round') push('round', `${e.r}라운드 시작!`);
    else if (e.type === 'bell') push('round', `${e.r}라운드 종료. ${e.by ? `${josa(N[e.by], '이가')} 조금 더 많은 것을 보여준 라운드.` : '팽팽한 라운드였다.'}`);
    else if (e.type === 'down') { // 바로 앞 펀치에 다운을 붙여 한 동작으로 보이게
      const prev = out[out.length - 1];
      out.push({ r: e.r, t: e.t, type: 'down', text: `다운! ${josa(N[other(e.by)], '이가')} 캔버스에 주저앉는다! 심판 카운트!`, by: e.by, hp: e.hp, pos: 'stand', top: null, act: prev?.act?.att === e.by ? prev.act : null });
    } else if (e.type === 'up') push('info', `${josa(N[e.by], '이가')} 가까스로 일어나 파이팅 포즈를 잡는다.`);
    else if (e.type === 'finish') {
      if (result.method !== '판정') out.push({ r: e.r, t: e.t, type: 'finish', text: result.method === 'TKO' ? `${josa(N[other(e.by)], '이가')} 한 라운드에 세 번 쓰러진다! 심판이 경기를 멈춘다!` : `${josa(N[other(e.by)], '이가')} 카운트 안에 일어나지 못한다! 경기 끝!`, by: e.by, hp: e.hp, pos: 'stand', top: null, act: x });
      else { const cards = result.cards.map((c) => c.join('-')).join(', '); push('finish', result.detail === '체력 우세' ? `판정 결과… 채점 동점! 남은 체력이 많은 ${N[e.by]}의 판정승! (${cards})` : `판정 결과… ${result.detail} 판정으로 ${N[e.by]}의 승리! (${cards})`); }
    } else if (x.finisher) push(e.type === 'miss' ? 'miss' : e.type === 'move' ? 'move' : e.type === 'big' ? 'big' : 'strike',
      e.type === 'miss' ? `필살기! ${att}의 ${x.name}, ${josa(def, '이가')} 피해낸다!` : e.type === 'move' ? `필살기! ${att}의 ${x.combo.map((c) => c.name).join('-')}! 화려한 움직임으로 ${josa(def, '을를')} 흔든다!` : `필살기! ${att}의 ${x.combo.map((c) => c.name).join('-')}! ${e.hits}연타가 전부 들어간다!`);
    else {
      const heavy = e.type === 'big' || x.counter;
      if (!heavy && lastR === e.r && e.t - last < 6) continue;
      if (e.type === 'guard') push('strike', `${att}의 ${x.name}, ${josa(def, '이가')} ${x.guard === 'roll' ? '숄더롤로' : '블로킹으로'} 받아낸다.`);
      else if (e.type === 'miss') push('miss', `${att}의 ${x.name}, ${josa(def, '이가')} 피해낸다.`);
      else if (x.counter) push(e.type === 'big' ? 'big' : 'strike', `카운터! ${att}의 ${josa(x.name, '이가')} 받아친다${e.type === 'big' ? '! 크게 흔들린다!' : '.'}`);
      else if (e.type === 'big') push('big', x.cat === 'body' ? `${att}의 ${josa(x.name, '이가')} 깊숙이 박힌다! ${josa(def, '이가')} 몸을 웅크린다!` : `${att}의 ${josa(x.name, '이가')} 제대로 꽂힌다! ${josa(def, '이가')} 크게 흔들린다!`);
      else push('strike', `${att}의 ${josa(x.name, '이가')} 정확히 들어간다.`);
    }
  }
  return out;
}

// 버튼 기록으로 경기를 확정 → 자동 경기(simulateFight)와 같은 모양
async function playBout(setup, inputs, leftAt) {
  const { replay, ROUND_SEC } = await rules, s = replay(setup, inputs, leftAt), [a, b] = [setup.a.id, setup.b.id];
  const landed = Object.fromEntries(s.list.map((f) => [f.id, Object.entries(f.landed).sort((x, y) => y[1] - x[1]).map(([id]) => id)]));
  const punches = Object.fromEntries(s.list.map((f) => [f.id, { thrown: f.thrown, hit: f.hit, downs: f.downs, by: f.by }]));
  return { events: toEvents(s.log, a, b, s.result), result: s.result, landed, maxHp: 100, roundSec: ROUND_SEC, punches };
}

module.exports = { setupOf, validInputs, playBout };
