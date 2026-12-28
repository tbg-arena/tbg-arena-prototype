// 구글 시트로 회원 보내기 (수강권 관리용). 받는 쪽 코드 · 설정 방법: tools/google-sheet.gs
// 보낸 회원은 m.sheet = true. SHEET_URL · SHEET_SECRET 이 없으면 시트 기능은 꺼짐
const { db, save } = require('../core/db');

const sheetOn = () => !!(process.env.SHEET_URL && process.env.SHEET_SECRET);
const unsent = () => db.members.filter((m) => !m.sheet);

// → 성공 여부. 시트가 안 돼도 승인은 되어야 하므로 던지지 않는다
async function sendToSheet(members) {
  try {
    const res = await fetch(process.env.SHEET_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret: process.env.SHEET_SECRET,
        members: members.map((m) => ({ name: m.name, phone: m.phone, startDate: m.startDate || '' })),
      }),
      signal: AbortSignal.timeout(6000), // Vercel 함수 제한(10초) 안에 끝나도록
    });
    const data = await res.json(); // 배포 권한이 틀리면 구글 로그인 HTML 이 와서 여기서 실패
    if (!data.ok) throw new Error(data.error || '시트가 거부함');
  } catch (e) { console.error('구글 시트 전송 실패:', e.message); return false; }
  for (const m of members) m.sheet = true;
  save();
  return true;
}

module.exports = { sheetOn, unsent, sendToSheet };
