// 필살기를 짤 때 쳐 보는 링 (앱의 필살기 · 도전장 창, /tutorial): 소리 없이, 화면에 보일 때만 움직인다
import { Arena } from './arena.js';
import { wardrobeLook, BASE, run, stop, whenSeen } from '../page-kit.js';

// me = { gender, look }, meta = /api/meta. skill = { category, move, name }
export function comboRing(canvas, me, meta) {
  const foe = { id: 'foe', gender: 'M', look: wardrobeLook(meta)([...BASE, 'hair-buzz', 'gloves-basic-black']) };
  const ring = new Arena(canvas, { id: 'me', gender: me.gender, look: me.look }, foe);
  ring.silent = true;
  whenSeen(canvas, () => { ring.resize(); run(ring); }, () => { if (canvas.isConnected) stop(ring); else ring.destroy(); });
  const attack = (s) => meta.categories[s.category].group === 'attack';
  const part = (s) => ({ cat: s.category, name: s.name, move: s.move });
  // 빨리 이어 눌러도 앞 동작의 글자 · 효과가 겹치지 않게 비우고 친다
  const play = (type, act) => {
    ring.q = []; ring.fx = []; ring.dim = 0; ring.spot = null; ring.slow = 1; ring.slowT = 0; ring.stop = 0;
    ring.play({ type, act, pos: 'stand', top: null });
  };
  return {
    destroy: () => ring.destroy(), // 창을 닫을 때 (화면에서 빠지면 저절로도 멈추지만, 되풀이 재생을 확실히 끊으려고)
    hit: (s) => (attack(s) ? play('strike', { att: 'me', ...part(s) }) : play('miss', { att: 'foe', cat: 'jab', name: '', move: 'jab', dodge: s.move })),
    combo: (list) => { // 경기의 필살기와 같은 형식 (lib/fights/engine.js finisher)
      const last = list.findLast(attack);
      play(last ? 'big' : 'move', { att: 'me', ...part(last || list[0]), combo: list.map(part), finisher: true, showcase: !last });
    },
  };
}
