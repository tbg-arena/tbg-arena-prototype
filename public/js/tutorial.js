// 튜토리얼 페이지 (/tutorial): 단계마다 실제 앱 화면을 넘겨 보고, 필살기는 게임의 링에서 쳐 보며 만든다 (로그인 없음, 저장하는 것 없음)
// 화면 그림(public/img/tutorial)은 가상 선수로 찍은 것. 앱 화면이 바뀌면 다시 찍는다
import { comboRing } from './arena/combo-ring.js';
import { $, json, wardrobeLook, BASE, choices, whenSeen, say } from './page-kit.js';

// ── 앱 화면 넘겨 보기: [그림, 버튼 이름, 설명]
const SCREENS = {
  enter: [
    ['nickname', '닉네임', '링에서 쓸 이름이에요. 다른 회원에게는 닉네임만 보이고 본명은 코치만 봅니다.'],
    ['setup', '진도', '지금까지 배운 주차를 골라요. 그 주차의 기술이 내 선수에게 들어갑니다. 한 번만 정할 수 있어요.'],
  ],
  attend: [
    ['attend', '출석하기', '체육관 안에서 눌러야 해요. 휴대폰이 위치를 물으면 허용해 주세요.'],
    ['reward', '출석 완료', '출석할 때마다 20코인을 받아요. 운동을 마치면 기록하러 갑니다.'],
  ],
  callout: [
    ['callout', '상대 고르기', '전투력이 나와 비슷한 회원부터 나와요. 닉네임을 누르면 상대를 분석할 수 있어요.'],
    ['send', '도전장', '이번 경기에 쓸 필살기를 고르고 보내요. 상대에게는 준비했다는 것만 보입니다.'],
    ['home', '경기 보기', '상대가 수락하면 바로 경기가 치러져요. 홈에서 경기 보기를 눌러 지켜보세요.'],
  ],
};
for (const [step, list] of Object.entries(SCREENS)) {
  const box = $(step), img = box.querySelector('.phone img'), text = box.querySelector('.say');
  let on = list[0][0];
  const show = (v) => {
    const [name, label, about] = list.find((x) => x[0] === v);
    on = v; img.src = `/img/tutorial/${name}.webp`; img.alt = `앱의 ${label} 화면`; say(text, about);
  };
  choices(box.querySelector('.choices'), list, (v) => v === on, show);
  show(on);
  whenSeen(box, () => list.forEach(([name]) => { new Image().src = `/img/tutorial/${name}.webp`; })); // 넘길 때 비지 않게 미리 받음
}

// ── 필살기 만들기: 앱과 같은 방식 (누르면 바로 치고 쌓임, 쌓인 것을 누르면 빠짐)
const meta = await json('/api/meta');
if (meta) {
  const MOVES = [['jab', '잽', 'jab'], ['straight', '스트레이트', 'jab'], ['hook', '훅', 'hook'], ['uppercut', '어퍼컷', 'uppercut'], ['liver', '리버샷', 'body'], ['slip', '슬립', 'defense']]
    .map(([move, name, category]) => ({ move, name, category }));
  const MAX = 6;
  const ring = comboRing($('ring'), { gender: 'M', look: wardrobeLook(meta)([...BASE, 'hair-default', 'gloves-basic-white']) }, meta);
  let combo = [];
  const button = (s, onclick, label) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s.name; b.className = meta.categories[s.category].group; b.onclick = onclick; if (label) b.setAttribute('aria-label', label); return b; };
  const paint = () => {
    $('chain').replaceChildren(...combo.map((s, i) => button(s, () => { combo.splice(i, 1); paint(); }, `${i + 1}번째 ${s.name} 빼기`)));
    $('play').disabled = $('clear').disabled = !combo.length;
    $('moveList').querySelectorAll('button').forEach((b) => { b.disabled = combo.length >= MAX; });
  };
  $('moveList').replaceChildren(...MOVES.map((s) => button(s, () => { combo.push(s); paint(); ring.hit(s); })));
  $('clear').onclick = () => { combo = []; paint(); };
  $('play').onclick = () => ring.combo(combo);
  paint();
} else $('finisher').hidden = true; // 서버에 연결 안 되면 빈 링 대신 숨김
