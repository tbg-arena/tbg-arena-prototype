// 로그인 없이 보는 페이지(/intro · /tutorial)가 같이 쓰는 것: 버튼 묶음 · 링 켜고 끄기 · 상점 옷 → 선수 모습
export const $ = (id) => document.getElementById(id);
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const json = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(url)))).catch(() => null);

// 부위별 상품 id → 게임과 같은 look
export const wardrobeLook = (meta) => (ids) => ids.reduce((look, id) => {
  const it = meta?.wardrobe?.find((w) => w.id === id);
  if (it) { Object.assign(look, it.look); if (it.art) look.arts[it.slot] = it.art; }
  return look;
}, { arts: {} });
export const BASE = ['shirt-basic-navy', 'trunks-basic-navy', 'shoes-basic'];

// 버튼 묶음: items = [[값, 이름]], on(값) = 켜짐, pick(값)
export function choices(box, items, on, pick) {
  box.replaceChildren(...items.map(([v, label]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; b.dataset.v = v;
    b.onclick = () => { pick(v); paintChoices(box, on); };
    return b;
  }));
  paintChoices(box, on);
}
export const paintChoices = (box, on) => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(!!on(b.dataset.v))));

// 화면 밖이면 링을 멈춤 (배터리)
export const stop = (a) => { a.running = false; clearTimeout(a.demoTimer); };
export const run = (a, auto) => { if (a.running) return; a.running = true; a.last = performance.now(); requestAnimationFrame((t) => a.loop(t)); if (auto) a.demoTick(); };
export const whenSeen = (el, seen, gone) => new IntersectionObserver((es) => (es.at(-1).isIntersecting ? seen() : gone?.()), { rootMargin: '120px' }).observe(el);

// 문장마다 .s 로 감싸 넣음 (휴대폰에서 문장이 새 줄에서 시작하게, css .s)
export const say = (el, text) => el.replaceChildren(...text.split(/(?<=[.?!]) /).flatMap((s) => { const e = document.createElement('span'); e.className = 's'; e.textContent = s; return [e, ' ']; }));
