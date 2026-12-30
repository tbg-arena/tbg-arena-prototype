// 튜토리얼의 조작 훈련: 진짜 경기 규칙(arena/bout.mjs)과 진짜 조작(arena/bout-view.js)으로 하나씩 해 본다
// 훈련 중에는 박자마다 상대의 체력 · 공격 · 방어를 과제에 맞게 되돌린다 (기록은 아무 데도 안 남음)
import { Arena } from './arena/arena.js';
import { bustURL } from './arena/figure.js';
import { boutMarkup, boutView } from './arena/bout-view.js';
import { wardrobeLook, BASE } from './page-kit.js';

const ME = 'me', FOE = 'foe';
const skill = (move, name, cat, dmg, big = 0) => ({ id: move, move, name, cat, mastery: 50, dmg, big, low: cat === 'body' });
const PUNCHES = [skill('jab', '잽', 'jab', 0.8), skill('straight', '스트레이트', 'jab', 0.8), skill('hook', '훅', 'hook', 1.15, 0.04), skill('uppercut', '어퍼컷', 'uppercut', 1.25, 0.03), skill('bodyhook', '바디 훅', 'body', 0.8)];
const FIN = PUNCHES.slice(0, 4);
const card = (id, v, attacks, finisher = null) => ({ id, stats: { power: v, speed: v, stamina: v, iq: v, chin: v }, style: '인파이팅', guard: '밸런스', focus: ['헤드', '바디'], attacks, evade: { id: 'slip', name: '슬립', move: 'slip', mastery: 50 }, finisher, finMult: 1.2 });

const mine = (e) => e.act?.att === ME, landed = (e) => mine(e) && ['hit', 'big', 'guard'].includes(e.type);
const punch = (move) => (e) => landed(e) && !e.act.finisher && e.act.move === move;
// say 시키는 말 · done 해냈을 때 · goal 몇 번 · hit 센다 · hint 손가락 그림 · on 노란 테두리 · foe 상대가 치는 펀치 · late 맞았을 때
export const DRILLS = [
  { title: '위쪽 막대 보기', on: '.pf-side.l', say: '왼쪽이 너야. 굵은 줄이 체력, 밑에 노란 줄이 숨. 체력이 바닥나면 쓰러지고, 숨이 차면 느려져.' },
  { title: '잽', hint: 'tap-l', on: '.pf-guide span:nth-child(1)', goal: 3, hit: punch('jab'), say: '화면 왼쪽을 톡. 앞손으로 가볍게 세 번만.', done: '그거야. 제일 빠르고 숨도 덜 차. 뭐 할지 모르겠으면 잽부터.' },
  { title: '스트레이트', hint: 'tap-r', on: '.pf-guide span:nth-child(5)', goal: 3, hit: punch('straight'), say: '이번엔 오른쪽을 톡. 뒷손으로 쭉 뻗어.', done: '왼쪽 톡, 오른쪽 톡. 이어서 치면 그게 원투야.' },
  { title: '훅', hint: 'side', on: '.pf-guide span:nth-child(2)', goal: 2, hit: punch('hook'), say: '옆으로 휙 밀어 봐. 오른쪽으로 밀면 왼손, 왼쪽으로 밀면 오른손이야.', done: '묵직하지? 대신 잽보다 느려. 상대 틈 보일 때 써.' },
  { title: '어퍼컷', hint: 'up', on: '.pf-guide span:nth-child(3)', goal: 2, hit: punch('uppercut'), say: '아래에서 위로 똑바로 올려 쳐. 화면 왼쪽은 왼손, 오른쪽은 오른손.', done: '제일 아픈 대신 제일 느리고 숨도 많이 차. 막 쓰면 네가 먼저 지쳐.' },
  { title: '바디', hint: 'hold', on: '.pf-guide span:nth-child(4)', goal: 2, hit: punch('bodyhook'), say: '꾹 누르고 있어 봐. 원이 다 차면 옆구리에 꽂혀. 손은 누른 쪽 손.', done: '배 맞으면 숨이 차거든. 가드 올리고 버티는 애한테 특히 잘 들어가.' },
  { title: '섞어 치기', goal: 4, mix: true, say: '같은 것만 치면 다 읽혀. 매번 다른 걸로 네 번 이어서 맞혀 봐.', done: '이제 좀 복서 같네. 잽, 훅, 바디. 위아래로 흔들어.', late: '방금 거랑 똑같은 거 쳤어. 처음부터 다시.' },
  { title: '숨 고르기', on: '#gas-l', breathe: true, goal: 1, say: '봐, 노란 줄이 바닥이야. 이러면 느려지고 약해져. 손 떼고 가만히 있어 봐.', done: '찼지? 계속 두들기지 말고 치고 쉬고, 치고 쉬고.' },
  { title: '가드', on: '.pf-guard', foe: 'jab', goal: 3, hit: (e) => e.type === 'guard' && !mine(e), say: '이제 내가 칠 거야. 가드를 꾹 누르고 세 번 막아.', done: '막아도 조금은 아파. 올리고만 있으면 숨도 천천히 차고.', late: '누르고 있어야지. 떼면 바로 내려가.' },
  { title: '피하기', on: '.pf-dodge', foe: 'hook', slow: 6, goal: 3, hit: (e) => e.type === 'miss' && !mine(e), say: '머리 위에 노란 느낌표가 뜨면 피하기를 눌러. 왼쪽은 젖히기, 오른쪽은 숙이기.', done: '눈 좋네. 막는 것보다 이게 나아. 하나도 안 아프거든.', late: '늦었어. 느낌표가 뜨면 바로 눌러.' },
  { title: '받아치기', on: '.pf-dodge', foe: 'hook', slow: 6, goal: 2, hit: (e) => mine(e) && e.act.counter && e.type !== 'miss', say: '피하고 나서 바로 아무 펀치나 쳐. 테두리가 노래질 때야.', done: '이게 진짜야. 두 배로 아파. 센 상대는 이걸로 잡아.', late: '피했으면 바로 쳐. 한 박자만 늦어도 날아가.' },
  { title: '다운됐을 때', foe: 'hook', down: true, goal: 1, hit: (e) => e.type === 'up' && e.by === ME, say: '이번엔 그냥 맞아 봐. 쓰러지면 아무 데나 막 두드려서 일어나.', done: '열 세기 전에만 일어나면 돼. 한 라운드에 세 번 쓰러지면 끝이고.' },
  { title: '필살기', on: '.pf-fin', fin: true, goal: 1, hit: (e) => mine(e) && e.act.finisher, say: '막판이거나 누가 지치면 불이 켜져. 지금 켰어, 눌러.', done: '한 경기에 딱 한 번이야. 앱에서 네가 배운 기술로 직접 짤 수 있어.' },
  { title: '한 라운드 뛰기', spar: true, say: '다 배웠네. 진짜로 한 라운드 뛰자. 봐주는 거 없다?' },
];

// box = 넣을 자리, on = { progress(셈, 목표), done(말), say(말) }
export function mountFight(box, meta, on) {
  const look = (ids) => wardrobeLook(meta)([...BASE, ...ids]);
  const A = { id: ME, name: '', gender: 'M', look: look(['hair-default', 'gloves-basic-white']) }, B = { id: FOE, name: '', gender: 'M', look: look(['hair-buzz', 'gloves-basic-black']) };
  const face = (p, name) => ({ name, face: `<div class="avatar"><img src="${bustURL(p)}" alt="" /></div>` });
  let view = null, arena = null, drill = null, n = 0, read = 0, finished = false, lastCat = '', slowed = null, sparring = false;

  function start(spar) {
    view?.stop(); arena?.destroy();
    box.innerHTML = boutMarkup(face(A, '나'), face(B, spar ? '스파링 상대' : '훈련 상대'));
    const root = box.querySelector('.pf');
    arena = new Arena(root.querySelector('#pfRing'), A, B);
    sparring = spar; read = 0;
    const setup = { seed: Date.now() >>> 0, human: ME, a: card(FOE, spar ? 32 : 40, spar ? PUNCHES : []), b: card(ME, 45, PUNCHES, FIN) };
    view = boutView(root, arena, setup, { canDo: new Set(['jab', 'hook', 'uppercut', 'body']), onTick: spar ? null : tick, onBreak: () => { view.stop(); result(); }, onFinish: result });
  }
  function result() {
    const { s, me, foe } = view, dodged = s.log.filter((e) => e.type === 'miss' && e.act.att === FOE).length, pct = me.thrown ? Math.round((me.hit / me.thrown) * 100) : 0;
    const tip = me.thrown < 12 ? '더 많이 뻗어. 안 치면 못 이겨.' : dodged < 2 ? '맞고만 있지 말고 느낌표가 뜰 때 피해 봐.' : pct < 45 ? '막 휘두르지 말고 섞어서 쳐.' : '이 정도면 바로 도전해도 되겠다.';
    finished = true; on.done(`${me.thrown}번 던져서 ${me.hit}번 맞혔고, 넌 ${foe.hit}번 맞았어. ${tip}`);
  }
  function complete() { finished = true; on.done(drill.done); }
  function tick(s) {
    const { me, foe } = view;
    if (!drill) return;
    s.t = 0; foe.gas = 100; foe.plan = null; foe.guardUp = false; foe.roundDowns = me.roundDowns = 0; // 시계는 안 가고, 상대는 막거나 피하지 않음
    if (s.phase === 'down') { if (s.down.id === ME) s.down.t = Math.min(s.down.t, 108); else s.down.up = 4; } // 훈련에서는 열을 다 세지 않음
    else { me.hp = drill.down && !finished ? 1 : 100; foe.hp = drill.fin ? 30 : 100; }
    me.finisher = drill.fin ? FIN : null; // 필살기 훈련이 아닐 때는 체력이 낮아도 안 켜지게
    if (drill.fin && !finished) me.finUsed = false;
    if (!drill.breathe) me.gas = 100;
    foe.attacks = drill.foe && !(drill.down && finished) ? PUNCHES.filter((p) => p.move === drill.foe) : [];
    if (foe.attacks.length) foe.next = Math.min(foe.next, s.tick + 34);
    if (foe.act && foe.act !== slowed) { slowed = foe.act; foe.act.wind += drill.slow || 3; } // 처음 배우는 거라 조금 천천히 뻗음
    if (drill.breathe && !finished) { on.progress(Math.min(100, Math.round(me.gas / 0.7)), 100, '%'); if (me.gas >= 70) complete(); }
    for (; read < s.log.length; read++) {
      const e = s.log[read];
      if (finished) continue;
      if (drill.mix && landed(e)) { if (e.act.cat + e.act.move === lastCat) { n = 1; on.say(drill.late); } else n++; lastCat = e.act.cat + e.act.move; } else if (drill.hit?.(e)) n++; else if (drill.late && !mine(e) && ['hit', 'big'].includes(e.type)) { on.say(drill.late); continue; } else continue;
      on.progress(n, drill.goal);
      if (n >= drill.goal) complete();
    }
  }
  return {
    run(i) {
      drill = DRILLS[i]; n = 0; lastCat = ''; finished = !drill.goal && !drill.spar; slowed = null;
      if (!view || view.stopped || sparring !== !!drill.spar) start(!!drill.spar);
      const { s, me, foe } = view, root = box.querySelector('.pf');
      if (s.phase === 'down') { s.phase = 'fight'; s.down = null; me.hp = foe.hp = 100; view.raise(); }
      read = s.log.length; me.gas = drill.breathe ? 8 : 100; me.finUsed = false; foe.next = s.tick + 30; foe.act = null;
      root.querySelectorAll('.lit').forEach((x) => x.classList.remove('lit')); if (drill.on) root.querySelectorAll(drill.on).forEach((x) => x.classList.add('lit'));
      root.querySelector('.finger')?.remove(); root.classList.toggle('drill', !drill.spar); root.classList.toggle('nofin', !drill.fin && !drill.spar);
      if (drill.hint) root.querySelector('#pfTouch').insertAdjacentHTML('beforeend', `<i class="finger ${drill.hint}" aria-hidden="true"></i>`);
      if (drill.goal && !drill.breathe) on.progress(0, drill.goal);
    },
    stop() { view?.stop(); arena?.destroy(); view = arena = null; box.innerHTML = ''; },
    hold(off) { if (view && !view.stopped) off ? view.pause() : view.resume(); },
    get finished() { return finished; },
  };
}
