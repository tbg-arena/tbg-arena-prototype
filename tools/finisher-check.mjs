// 필살기 균형 점검: node tools/finisher-check.mjs (길이 6타까지만 이득 · 상대 가드에 맞춰 짜면 유리)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { simulateFight } = createRequire(import.meta.url)('../lib/fights/engine');
let seed = 1; // 실행할 때마다 같은 결과
Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const N = 6000, cats = ['jab', 'hook', 'uppercut', 'body', 'defense'];
const fighter = (id, guard, fin) => ({
  id, name: id, stats: { power: 30, speed: 30, stamina: 30, iq: 30, chin: 30 }, strategy: { stance: '오소독스', guard, style: '아웃복싱', focus: ['헤드'] },
  skills: cats.map((c) => ({ id: id + c, name: c, category: c, mastery: 30 })), finisher: fin && fin.map((c) => id + c),
});
const win = (guard, fin) => { let w = 0; for (let i = 0; i < N; i++) if (simulateFight(fighter('가', '밸런스', fin), fighter('나', guard, null)).result.winnerId === '가') w++; return w / N; };
const show = (k, v) => { console.log(k, `${(v * 100).toFixed(0)}%`); return v; };
const mix = (n) => Array.from({ length: n }, (_, i) => ['jab', 'hook', 'uppercut'][i % 3]), of = (c) => Array(5).fill(c);
const none = show('필살기 없음', win('밸런스', null)), six = show('6타', win('밸런스', mix(6))), max = show('20타', win('밸런스', mix(20)));
assert.ok(six > none + 0.05); assert.ok(max < six + 0.05);
const t = Object.fromEntries(['하이가드', '숄더롤', '밸런스'].map((g) => [g, Object.fromEntries(['jab', 'hook', 'uppercut', 'body'].map((c) => [c, show(`${g} 상대 · ${c} 5타`, win(g, of(c)))]))]));
assert.ok(t.하이가드.body > t.하이가드.jab + 0.03); assert.ok(t.숄더롤.hook > t.숄더롤.jab + 0.03); assert.ok(t.숄더롤.hook > t.숄더롤.body + 0.03);
console.log('✓ 필살기 균형 정상');
