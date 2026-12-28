// 테스트용 샘플 데이터 — 서버가 켜진 상태에서 실행: npm run seed
// 회원 8명 + 첫 로그인 테스트용 신입 1명 + 배운 기술 + 출석(체육관 위치가 있을 때) + 경기 몇 판 + 대기 중 콜아웃
const BASE = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
const PIN = process.env.COACH_PIN || '1234';

async function api(method, url, body, token) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${data.error || ''}`);
  return data;
}

// [이름, 전화번호, 전략, 기술[이름, 분류, 숙련, 메모]]
const MEMBERS = [
  ['김도윤', '010-0000-0001', { stance: '오소독스', guard: '하이가드', style: '인파이팅', focus: ['헤드', '바디'] }, [
    ['잽', 'jab', 55, '기본기 수업'], ['원투', 'jab', 50], ['레프트 훅', 'hook', 38], ['어퍼컷', 'uppercut', 30], ['리버샷', 'body', 28], ['위빙', 'defense', 30],
  ]],
  ['이서준', '010-0000-0002', { stance: '사우스포', guard: '숄더롤', style: '카운터', focus: ['헤드'] }, [
    ['잽', 'jab', 45], ['카운터 훅', 'hook', 42, '카운터 클래스'], ['슬립', 'defense', 44], ['패리', 'defense', 36], ['스트레이트', 'jab', 40],
  ]],
  ['박지호', '010-0000-0003', { stance: '오소독스', guard: '밸런스', style: '인파이팅', focus: ['바디'] }, [
    ['바디 훅', 'body', 48], ['리버샷', 'body', 42], ['숏 어퍼컷', 'uppercut', 40], ['레프트 훅', 'hook', 36], ['더킹', 'defense', 30], ['잽', 'jab', 20],
  ]],
  ['최하은', '010-0000-0004', { stance: '오소독스', guard: '하이가드', style: '아웃복싱', focus: ['헤드'] }, [
    ['잽', 'jab', 50], ['원투', 'jab', 46], ['더블 잽', 'jab', 40], ['백스텝', 'defense', 38], ['레프트 훅', 'hook', 26],
  ]],
  ['정우진', '010-0000-0005', { stance: '오소독스', guard: '밸런스', style: '인파이팅', focus: ['헤드', '바디'] }, [
    ['원투', 'jab', 42], ['레프트 훅', 'hook', 50], ['라이트 어퍼컷', 'uppercut', 44], ['바디 훅', 'body', 40], ['블로킹', 'defense', 40], ['위빙', 'defense', 34],
  ]],
  ['한소율', '010-0000-0006', { stance: '오소독스', guard: '하이가드', style: '인파이팅', focus: ['헤드'] }, [
    ['잽', 'jab', 22, '입문 2주차'], ['원투', 'jab', 18],
  ]],
  ['윤태민', '010-0000-0007', { stance: '사우스포', guard: '숄더롤', style: '카운터', focus: ['헤드', '바디'] }, [
    ['잽', 'jab', 34], ['스트레이트', 'jab', 36], ['카운터 훅', 'hook', 30], ['슬립', 'defense', 32], ['바디 잽', 'body', 24],
  ]],
  ['오세린', '010-0000-0008', { stance: '오소독스', guard: '밸런스', style: '아웃복싱', focus: ['헤드'] }, [
    ['잽', 'jab', 30], ['원투', 'jab', 28], ['훅', 'hook', 20], ['블로킹', 'defense', 22],
  ]],
];

// 미리 치러 둘 경기 [도전자, 상대]
const FIGHTS = [[0, 1], [2, 3], [4, 0], [1, 2], [3, 6], [4, 2], [7, 5], [0, 3]];

// 회원은 가입 신청 → 코치 승인으로만 생긴다
async function join(name, phone, coach) {
  await api('POST', '/api/signup', { name, phone, startDate: '2026-01-05' });
  const { list } = await api('GET', '/api/coach/signups', null, coach);
  const s = list.find((x) => x.phone === phone.replace(/\D/g, ''));
  return (await api('POST', `/api/coach/signups/${s.id}`, { approve: true }, coach)).member;
}

(async () => {
  const coach = (await api('POST', '/api/coach/login', { pin: PIN })).token;
  const existing = await api('GET', '/api/coach/members', null, coach);
  const byPhone = Object.fromEntries(existing.map((m) => [m.phone, m]));

  const ids = [], tokens = [];
  for (const [name, phone, strategy, skills] of MEMBERS) {
    const digits = phone.replace(/\D/g, '');
    let m = byPhone[digits];
    if (m) console.log(`· ${name} 이미 있음 — 건너뜀`);
    else {
      m = await join(name, phone, coach);
      for (const [sn, category, mastery, desc] of skills) {
        await api('POST', `/api/coach/members/${m.id}/skills`, { name: sn, category, mastery, desc }, coach);
      }
      console.log(`✓ ${name} (${phone}) 기술 ${skills.length}개`);
    }
    ids.push(m.id);
    const t = (await api('POST', '/api/login', { phone })).token;
    tokens.push(t);
    await api('PUT', '/api/me/strategy', strategy, t);
    // 샘플 회원은 첫 진도 설정을 마친 상태로 (안 하면 로그인할 때마다 설정 화면부터 뜸)
    if ((await api('GET', '/api/me', null, t)).member.needsSetup) await api('POST', '/api/me/setup', { weeks: [] }, t);
  }

  // 첫 로그인 테스트용: 등록만 된 신입 (기술 · 진도 없음) → 로그인하면 진도 · 능력치 설정 화면
  // 다시 테스트하려면 코치 화면에서 이 회원을 지우고 seed 를 다시 실행
  if (!byPhone['01000000009']) {
    await join('신입테스트', '010-0000-0009', coach);
    console.log('✓ 신입테스트 (010-0000-0009) 첫 로그인 테스트용');
  }
  const fights = await api('GET', '/api/fights', null, coach);
  if (fights.some((f) => ids.includes(f.a) && ids.includes(f.b))) return console.log('\n이미 샘플 경기가 있어 경기/콜아웃 생성은 건너뜁니다.');

  // 출석 (한소율은 출석 안 함 — 출석 체크 테스트용). 회원이 체육관 좌표에서 찍은 것처럼
  // 체육관 위치가 없으면 건너뜀 (seed 가 실제 체육관 위치를 덮어쓰지 않게)
  const { gym } = await api('GET', '/api/coach/gym', null, coach);
  if (!gym) console.log('· 체육관 위치가 없어 출석은 건너뜀 (코치 화면에서 위치 등록 후 다시 실행)');
  else for (let i = 0; i < ids.length; i++) {
    if (i !== 5) await api('POST', '/api/me/attend', { lat: gym.lat, lng: gym.lng, accuracy: 5 }, tokens[i]).catch(() => {}); // 오늘 이미 출석했으면 무시
  }

  // 경기: 콜아웃 → 상대 수락 (수락하면 바로 경기)
  for (const [a, b] of FIGHTS) {
    const c = await api('POST', '/api/callouts', { opponentId: ids[b], message: '한판 붙자' }, tokens[a]);
    const done = await api('POST', `/api/callouts/${c.id}/respond`, { accept: true }, tokens[b]);
    const f = await api('GET', `/api/fights/${done.fightId}`, null, coach);
    const w = f.result.winnerId ? (f.result.winnerId === f.a ? f.aName : f.bName) : '무승부';
    console.log(`🥊 ${f.aName} vs ${f.bName} → ${w} (${f.result.method}${f.result.skill ? ' · ' + f.result.skill : ''})`);
  }

  // 대기 중 콜아웃 (흐름 테스트용)
  await api('POST', '/api/callouts', { opponentId: ids[4], message: '지난번 빚 갚으러 간다' }, tokens[3]); // 상대 수락 대기

  console.log(`
완료!  코치 PIN: ${PIN}
회원 로그인 전화번호: 010-0000-0001 ~ 010-0000-0008
 - 010-0000-0005 정우진 : 받은 콜아웃 1건 (최하은) → 수락 · 거절 테스트
 - 010-0000-0006 한소율 : 오늘 미출석 (출석 체크 테스트)
 - 010-0000-0009 신입테스트 : 첫 로그인 → 진도 · 능력치 설정 화면`);
})().catch((e) => { console.error('실패:', e.message, '\n서버가 켜져 있는지 확인하세요 (npm start).'); process.exit(1); });
