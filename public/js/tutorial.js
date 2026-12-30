// 튜토리얼 페이지 (/tutorial, 로그인 없음 · 저장하는 것 없음). 안내 캐릭터가 두 가지를 알려 준다
//   싸우는 법: 진짜 조작을 하나씩 해 보는 훈련 (tutorial-fight.js 의 DRILLS)
//   앱 쓰는 법: 앱 화면을 넘기며 어디를 누르는지. 그림(public/img/tutorial)은 가상 선수로 찍은 것이라 앱 화면이 바뀌면 다시 찍고 자리도 다시 잰다
import { mountStreet } from './features/auth/street.js';
import { bricks, pen, RED_BRICK } from './arena/pixel-kit.js';
import { DRILLS, mountFight } from './tutorial-fight.js';
import { $, json } from './page-kit.js';

// 말투: 짧은 반말. [제목, 그림, 비추는 자리 [왼쪽, 위, 폭, 높이] (390×700 화면 기준), 말]
const APP = [
  ['들어오기', 'nickname', [24, 344, 342, 54], '링에서 뭐라고 불러 줄까? 남들한텐 이 이름만 보여. 본명은 코치님만 알아.'],
  ['들어오기', 'setup', [16, 283, 358, 88], '몇 주차까지 배웠는지 골라. 헷갈리면 코치님께 물어보고. 나중엔 못 바꿔.'],
  ['들어오기', 'setup2', [16, 273, 358, 144], '빠진 수업 있었지? 눌러서 빼. 여기 남은 기술이 네 선수한테 들어가.'],
  ['들어오기', 'setup3', [16, 396, 358, 272], '지금 네 실력에 맞게 밀어서 맞춰. 부풀려 봤자 코치님이 다 알아.'],
  ['홈', 'home0', [4, 57, 382, 339], '여기가 홈이야. 샌드백, 링, 달력, 문. 이름표 붙은 건 다 눌러져.'],
  ['홈', 'home0', [4, 396, 382, 136], '파워는 세기, 스피드는 손 빠르기. 체력은 숨, IQ는 읽는 눈. 맷집은 버티는 힘이야.'],
  ['홈', 'home1', [16, 416, 358, 118], '뭐 할지 모르겠으면 여기 봐. 맨 위 빨간 버튼부터 누르면 돼.'],
  ['출석', 'attend', [32, 149, 326, 56], '체육관 도착하면 이거부터. 집에서 누르면 안 찍혀. 위치 물어보면 허용해 주고.'],
  ['출석', 'reward', [136, 491, 118, 36], '나올 때마다 20코인. 하루에 한 번이야.'],
  ['운동 적기', 'workout', [16, 157, 358, 300], '오늘 몇 라운드 했어? 플러스 눌러서 한 만큼만. 옆에 적힌 능력치가 올라.'],
  ['운동 적기', 'workout2', [16, 317, 358, 197], '스쿼트, 버피도 했으면 골라. 안 했으면 비워 두고.'],
  ['운동 적기', 'workout', [112, 648, 262, 44], '저장하면 코치님이 보셔. 확인해 주시면 그때 세져. 그날 안에만 적을 수 있어.'],
  ['기록', 'record', [16, 64, 358, 434], '며칠 나왔는지 여기서 봐. 다음 수업도 적혀 있고. 새 기술은 코치님이 넣어 주셔.'],
  ['전략', 'strategy', [18, 304, 354, 389], '도전 걸면 네 선수 혼자 싸워. 어떻게 싸울지 여기서 정해. 별표가 너한테 맞는 거야.'],
  ['필살기', 'combos', [16, 395, 358, 301], '배운 기술로 되는 콤비만 열려. 마음에 드는 거 하나 장착해.'],
  ['필살기', 'finisher', [18, 547, 354, 149], '직접 짜도 돼. 누르면 바로 치면서 쌓여. 너무 길면 뒤쪽은 약해져.'],
  ['도전 걸기', 'callout', [298, 332, 60, 44], '붙고 싶은 상대한테 콜아웃! 같은 상대한텐 하루에 한 번만이야.'],
  ['도전 걸기', 'scout', [16, 71, 358, 425], '이름 누르면 뒷조사도 돼. 센지 만만한지 도장부터 봐.'],
  ['도전 걸기', 'scout2', [16, 79, 358, 543], '코너에서 불러 줄 말이야. 약점이 뭔지, 뭘 조심할지 다 적혀 있어.'],
  ['도전 걸기', 'send', [18, 415, 354, 54], '한마디 남겨. 약 오르게 해도 돼. 선은 지키고.'],
  ['도전 걸기', 'send', [18, 483, 354, 129], '이번 판에 들고 갈 필살기야. 상대한텐 준비했다는 것만 보여. 뭔지는 맞아 봐야 알지.'],
  ['도전 걸기', 'home2', [284, 369, 76, 44], '받아 주면 상대는 직접, 네 선수는 알아서 싸워. 끝나면 여기서 봐.'],
  ['도전 걸기', 'watch', [12, 638, 366, 46], '느리면 배속. 결과가 급하면 결과 보기. 이기든 지든 코인은 줘.'],
  ['도전 받기', 'answer', [18, 371, 354, 44], '이번엔 누가 너한테 걸어왔어. 붙기 전에 뒷조사부터 해.'],
  ['도전 받기', 'answer', [199, 634, 173, 46], '누르면 바로 링이야. 배운 대로 네가 직접 싸워! 15분 넘기면 선수 혼자 싸워.'],
  ['랭킹', 'rank', [4, 201, 382, 101], '이기면 점수 오르고 지면 내려가. KO로 이기면 더 줘.'],
  ['랭킹', 'rank', [16, 557, 358, 68], '네 자리는 여기. 바로 위 사람이랑 몇 점 차인지도 보여.'],
  ['커리어', 'career', [16, 484, 358, 72], '지난 경기는 여기 다 남아. 눌러서 다시 봐. 진 경기일수록 더.'],
  ['코인 쓰기', 'shop', [16, 349, 358, 347], '모은 코인으로 글러브랑 옷 사. 세지진 않아. 멋은 나지.'],
  ['코인 쓰기', 'room', [4, 69, 382, 325], '여긴 네 방이야. 샌드백도 바꾸고 가구도 놔. 사기 전에 먼저 놓아 볼 수 있어.'],
];
const QUESTIONS = [
  ['처음인데 어떻게 들어가요?', '전화번호 넣고 가입 신청해. 코치님이 승인하면 바로 들어올 수 있어.'],
  ['체육관인데 출석이 안 돼요', '브라우저 위치 권한부터 켜. 그래도 안 되면 와이파이 켜고 다시.'],
  ['운동을 잘못 적었어요', '코치님이 확인하기 전이면 그날 안에 고칠 수 있어. 확인한 뒤면 직접 말씀드려.'],
  ['상대가 안 보여요', '닉네임 정한 사람만 나와. 얼른 정하라고 해.'],
  ['닉네임을 바꾸고 싶어요', '상점에 변경권 있어. 코인은 출석하고 경기 뛰면 모여.'],
];
const STEPS = [
  { say: '어, 새 얼굴이네? 들어와. 말로만 하면 안 늘어. 바로 해 보자.', title: '첫 경기까지', next: '싸우는 법 배우기' },
  ...DRILLS.map((d, i) => ({ ...d, ch: 'fight', drill: i })),
  ...APP.map(([title, shot, at, say]) => ({ ch: 'app', title, shot, at, say })),
  { ch: 'app', qa: true, title: '이제 네 차례야', say: '다 봤네. 막히는 거 있으면 물어봐. 없으면 링에서 보자.' },
];
const first = (ch) => STEPS.findIndex((s) => s.ch === ch), len = (ch) => STEPS.filter((s) => s.ch === ch).length;

let at = 0, street = null, fight = null;
// 줄바꿈: 문장이 남은 자리에 안 들어가면 통째로 다음 줄로 (css .talk p span). 혼자 떨어진 ! 는 앞말에 붙임
const lines = (text) => text.replaceAll(' ! ', '\u00a0!\u00a0').split(/(?<=\S[.?!]) /).flatMap((t) => { const e = document.createElement('span'); e.textContent = t; return [e, ' ']; });
let said = '';
const talk = (text) => { if (said === text) return; said = text; $('say').replaceChildren(...lines(text)); const f = $('face'); f.classList.remove('hop'); void f.offsetWidth; f.classList.add('hop'); };
const count = (text, good) => { $('count').textContent = text; $('count').className = good ? 'good' : ''; };
const main = (label, on = true) => { $('next').textContent = label; $('next').className = on ? 'main' : ''; };

const meta = json('/api/meta');
const onDrill = {
  progress: (n, goal, unit = '') => count(unit ? `${n}${unit}` : `${n} / ${goal}`, n > 0),
  say: talk,
  done: (text) => { talk(text); main(STEPS[at].spar ? '앱 쓰는 법' : '다음'); if (STEPS[at].spar) { count(''); $('prev').textContent = '한 판 더'; } else count('좋아!', true); },
};
async function show(i) {
  at = i;
  const s = STEPS[i], last = i === STEPS.length - 1, n = s.ch ? i - first(s.ch) + 1 : 0;
  $('street')?.classList.toggle('gone', i > 0);
  $('tut').classList.toggle('fighting', s.ch === 'fight'); document.body.dataset.view = s.ch === 'app' ? 'app' : 'tutorial';
  $('fight').hidden = s.ch !== 'fight'; $('phone').hidden = !s.shot; $('qa').hidden = !s.qa;
  if (s.ch !== 'fight' && fight) { fight.stop(); fight = null; }
  $('title').textContent = s.ch === 'fight' ? `${n}. ${s.title}` : s.title;
  talk(s.say); count(n && s.ch === 'app' ? `${n} / ${len('app')}` : '');
  $('prev').style.visibility = i ? '' : 'hidden'; $('prev').textContent = '이전';
  main(s.next || (last ? '처음부터' : s.ch === 'fight' && (s.goal || s.spar) ? '넘어가기' : '다음'), !(s.goal || s.spar)); // 훈련을 해내면 빨간 '다음'으로 바뀜
  for (const [id, ch] of [['toFight', 'fight'], ['toApp', 'app']]) $(id).toggleAttribute('aria-current', s.ch === ch);
  $('bar').style.width = s.ch ? `${(n / len(s.ch)) * 100}%` : 0;
  history.replaceState(null, '', s.ch ? `#${s.ch}` : location.pathname);
  if (s.shot) {
    $('shot').src = `/img/tutorial/${s.shot}.webp`; $('shot').alt = `${s.title} 앱 화면`;
    const [x, y, w, h] = s.at; Object.assign($('hi').style, { left: `${x / 3.9}%`, top: `${y / 7}%`, width: `${w / 3.9}%`, height: `${h / 7}%` });
    for (const k of [1, 2]) if (STEPS[i + k]?.shot) new Image().src = `/img/tutorial/${STEPS[i + k].shot}.webp`; // 넘길 때 비지 않게 미리 받음
  }
  $('questions').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  if (s.ch === 'fight') {
    const m = await meta; if (at !== i) return;
    if (!m) return talk('연결이 끊겼나 봐. 새로고침 한 번 해 봐.');
    fight ||= mountFight($('fight'), m, onDrill); fight.run(s.drill);
  }
}
let opening = false;
const enter = async (i) => {
  if (opening) return;
  if (at === 0 && street) { opening = true; await street.openDoor(); opening = false; }
  show(i);
};
$('next').onclick = () => enter((at + 1) % STEPS.length);
$('prev').onclick = () => show(STEPS[at].spar && fight?.finished ? at : Math.max(0, at - 1));
$('toFight').onclick = () => enter(first('fight')); $('toApp').onclick = () => enter(first('app'));
$('questions').replaceChildren(...QUESTIONS.map(([q, a]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = q; b.onclick = () => { $('questions').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); talk(a); }; return b; }));
document.addEventListener('visibilitychange', () => fight?.hold(document.hidden));

const from = location.hash.slice(1), old = { enter: '들어오기', attend: '출석', record: '운동 적기', finisher: '필살기', callout: '도전 걸기' }[from]; // 예전 주소로 와도 그 자리부터
const begin = old ? STEPS.findIndex((s) => s.title === old && s.shot) : ['fight', 'app'].includes(from) ? first(from) : 0;
show(begin);
if (!begin) mountStreet($('street'), $('talk'), () => [{ gender: 'F' }, { gender: 'M' }]).then((s) => { street = s; }); // 첫 장면: 로그인 화면과 같은 체육관 앞
else $('street').remove();

// ── 배경: 문을 열고 들어온 체육관 벽과 마루 (어둡게)
function drawGym() {
  const cv = $('gym'), W = cv.width = Math.ceil(innerWidth / 3), H = cv.height = Math.ceil(innerHeight / 3), g = cv.getContext('2d'), f = pen(g), Y = Math.round(H * 0.72);
  bricks(g, 0, 0, W, Y, RED_BRICK); f(0, Y - 26, W, 26, '#c2833f'); f(0, Y - 27, W, 2, '#f1e4cc'); f(0, Y, W, H - Y, '#8a5a3a');
  for (let y = Y; y < H; y += 7) f(0, y, W, 1, '#6d452c');
  f(0, 0, W, H, 'rgba(30, 17, 12, .38)');
}
drawGym(); addEventListener('resize', drawGym);
