// 닉네임: 회원끼리는 닉네임만 보이고, 실명(m.name)은 코치에게만 보낸다 (다른 기능에서도 가져다 쓰는 함수)
const { db } = require('../core/db');

const NICK = { min: 2, max: 10, price: 300 }; // price: 닉네임 변경권 (코인). 처음 정할 때는 무료

// 아직 안 정한 회원의 임시 이름. 숫자는 전화번호가 아니라 회원 id 로 만든다
const tempNick = (m) => `새 선수 ${String([...m.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 10000, 7)).padStart(4, '0')}`;
const nickOf = (m) => m.nickname || tempNick(m);
// 코치에게 보일 이름: 닉네임 (실명)
const coachName = (m) => (m.nickname ? `${m.nickname} (${m.name})` : m.name);
// 보는 사람 기준 이름. me = 보는 회원 (없으면 코치)
const nameFor = (m, me) => (me ? nickOf(m) : coachName(m));

// 쓸 수 있는 닉네임인지 → { nickname } 또는 { error }
function readNick(value, m) {
  const nickname = String(value ?? '').trim().normalize('NFC');
  if (!/^[가-힣A-Za-z0-9]+$/.test(nickname) || nickname.length < NICK.min || nickname.length > NICK.max) return { error: `닉네임은 한글 · 영문 · 숫자 ${NICK.min}~${NICK.max}자로 정해 주세요.` };
  const same = (x) => x.nickname?.toLowerCase() === nickname.toLowerCase();
  if (db.members.some((x) => x !== m && same(x))) return { error: '이미 쓰고 있는 닉네임이에요.' };
  return { nickname };
}

module.exports = { NICK, nickOf, coachName, nameFor, readNick };
