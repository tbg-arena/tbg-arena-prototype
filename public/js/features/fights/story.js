// 인스타 스토리 공유: 링 결과 장면 + 내 캐릭터 + 경기 결과를 1080×1920 PNG로 만들어 공유 창(없으면 다운로드)으로 넘긴다
// 겹치는 순서: 관중석 → 결과 글자 → 로프 → 두 선수 → 아래 판 → 내 캐릭터
import { figureURL } from '../../arena/figure.js';
import { mkCanvas } from '../../arena/util.js';

const W = 1080, H = 1920, RIGHT = W - 70;
const PAPER = '#faefe6', RED = '#b51d38', BLUE = '#225c99', GRAY = '#2c3134';
const PIXEL = 'Galmuri11, monospace', SANS = 'Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const S = 12, TOP = 190, MAT = 84; // 링 도트 1칸 크기 · 링 그림 시작 높이 · 매트가 끝나는 줄 (arena.js drawStage)
const PANEL = TOP + (MAT + 3) * S;

const loadImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

// 그림이 있는 칸만 남긴다 (로고 · 캐릭터 둘레 빈칸 제거). area = 그림이 있는 범위 [x, y, w, h]
function area(cv, h = cv.height) {
  const w = cv.width, d = cv.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? [0, 0, w, h] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
function trim(img) {
  const c = mkCanvas(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0);
  const [x, y, w, h] = area(c), o = mkCanvas(w, h);
  o.getContext('2d').drawImage(c, -x, -y);
  return o;
}

// 글자 한 줄 (y = 밑선). max 보다 길면 글자를 줄인다
function text(g, s, x, y, size, { font = SANS, weight = 700, align = 'right', max = 420 } = {}) {
  g.textAlign = align; g.font = `${weight} ${size}px ${font}`;
  const w = g.measureText(s).width;
  if (w > max) g.font = `${weight} ${size * max / w}px ${font}`;
  g.fillStyle = PAPER; g.fillText(s, x, y);
}
const PX = { font: PIXEL };

// d = { arena, L: {id, name, power, gender, look}, R, result, clock: '3R 1:42', cards: '29-28, …' | '', delta, date }
// 저장하는 사람은 경기 화면에서 늘 왼쪽(L)
export async function storyCanvas(d) {
  const { L, R, result: r } = d;
  const [logo, fig] = await Promise.all([loadImg('/logo.png'), loadImg(figureURL(L)),
    ...[`900 40px Pretendard`, `700 40px Pretendard`, `700 40px Galmuri11`].map((f) => document.fonts?.load(f).catch(() => {}))]);
  const c = mkCanvas(W, H), g = c.getContext('2d');
  g.imageSmoothingEnabled = false; g.textBaseline = 'alphabetic';
  const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };

  // 링: 두 선수가 가운데 오도록 가로로 잘라 쓴다. 위쪽 빈 곳은 맨 윗줄을 늘려 채움
  const { back, front } = d.arena.still(r);
  const vw = W / S, [fx, , fw] = area(front, 74); // 74 = 그림자 위까지
  const vx = Math.round(Math.max(0, Math.min(back.width - vw, fx + fw / 2 - vw / 2)));
  g.drawImage(back, vx, 0, vw, 1, 0, 0, W, TOP);
  g.drawImage(back, vx, 0, vw, back.height, 0, TOP, W, back.height * S);
  const word = r.winnerId ? `${r.method}${r.winnerId === L.id ? '승' : '패'}` : '무승부';
  text(g, word, W / 2, 580, 500, { weight: 900, align: 'center', max: 970 });
  [[32, PAPER], [39, RED], [46, PAPER]].forEach(([y, color]) => box(color, 0, TOP + y * S, W, S)); // 뒤쪽 로프 (글자 앞으로)
  g.drawImage(front, vx, 0, vw, front.height, 0, TOP, W, front.height * S);

  // 아래 판 + 내 캐릭터 (산 장비가 보이게 크게)
  box(!r.winnerId ? BLUE : r.winnerId === L.id ? RED : GRAY, 0, PANEL, W, H);
  box(PAPER, 0, PANEL - S, W, S);
  if (fig) { const me = trim(fig); g.drawImage(me, 20, 1080, me.width * 9, me.height * 9); }

  // 맨 위: 로고 · 끝난 시각
  if (logo) { const t = trim(logo); g.imageSmoothingEnabled = true; g.drawImage(t, 70, 110, 170, 170 * t.height / t.width); }
  text(g, 'ARENA', 262, 191, 60, { ...PX, align: 'left' });
  text(g, d.clock, RIGHT, 191, 64, PX);

  // 오른쪽 아래: 이름 · 상대 · 경기 내용 · 랭킹 점수
  text(g, L.name, RIGHT, 1390, 120, { weight: 900 });
  text(g, `PWR ${L.power}`, RIGHT, 1464, 50, PX);
  [`상대 ${R.name}`, r.skill || (r.detail && `${r.detail} 판정`), d.cards && `채점 ${d.cards}`].filter(Boolean).forEach((s, i) => text(g, s, RIGHT, 1544 + i * 54, 42));
  if (d.delta != null) {
    text(g, '랭킹 점수', RIGHT, 1704, 38);
    text(g, `${d.delta > 0 ? '+' : ''}${d.delta}`, RIGHT, 1808, 92, PX);
  }
  text(g, `${d.date} TBG 신사`, RIGHT, 1864, 32);
  return c;
}

export async function shareStory(d) {
  const c = await storyCanvas(d);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
  const file = new File([blob], `tbg-arena-${Date.now()}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); }
    catch (e) { if (e.name === 'AbortError') return; } // 사용자가 닫음 / 그 외 실패는 다운로드로
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
