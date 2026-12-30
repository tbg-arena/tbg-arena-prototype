// 로그인 제한: 환경변수 LOGIN_ONLY 에 실명을 쉼표로 적으면 그 회원만 들어올 수 있고, 나머지는 로그인 · 가입 신청 모두 COMING SOON. 비어 있으면 모두 (코치는 늘 가능)
// 이름은 개인정보라 코드에 적지 않는다 (공개 저장소). shortcut: 이름으로만 구분, 같은 이름의 회원이 생기면 회원 id 로 바꾸기
const names = (process.env.LOGIN_ONLY || '').normalize('NFC').split(',').map((s) => s.trim()).filter(Boolean);
const limited = names.length > 0;
const canEnter = (m) => !limited || (!!m && names.includes(String(m.name).normalize('NFC').trim()));
module.exports = { limited, canEnter, CLOSED: 'COMING SOON' };
