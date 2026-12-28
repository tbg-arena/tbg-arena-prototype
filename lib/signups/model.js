// 가입 신청: 승인 전에는 회원(db.members)과 따로 둔다 → 랭킹 · 수업 · 공지에 섞이지 않음
// 신청 1개 = { id, name, phone, gender, startDate, createdAt }. 승인하면 회원이 되고, 거절하면 지워진다
const { db } = require('../core/db');

const signups = () => (db.signups ||= []);
const signupByPhone = (phone) => signups().find((s) => s.phone === phone);

// 이미 회원인데 번호를 바꿨거나 잘못 넣어 신청으로 넘어온 것 같은 사람 → 코치 승인 카드에 경고로 표시
// TODO(human): 지금은 이름이 똑같을 때만 찾는다. 어디까지 '같은 사람 같다'고 볼지 정하기
const lookAlikes = (s) => db.members.filter((m) => m.name === s.name);

module.exports = { signups, signupByPhone, lookAlikes };
