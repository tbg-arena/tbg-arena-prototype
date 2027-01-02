// TBG ARENA - 프론트엔드 진입점 (vanilla JS SPA, 브라우저 기본 ES 모듈)
// 기능 파일을 불러오면 각자 화면·탭을 등록한다. 새 기능을 만들면 여기에 import 한 줄 추가.
// (탭 순서는 import 순서가 아니라 각 탭의 order 값으로 정해진다)
import { route } from './core/router.js';
import './core/tabs.js';

// 로그인
import './features/auth/login.js';
// 내 선수: 홈 탭 · 랭킹 탭 · 선수 분석 화면
import './features/fighter/home.js';
import './features/fighter/rank.js';
import './features/fighter/profile.js';
// 콜아웃: 회원 콜아웃 탭 (도전장 · 수락/거절)
import './features/callouts/member.js';
// 가입 신청: 코치 승인 탭 (회원 신청 화면은 auth/login.js 가 부름)
import './features/signups/coach.js';
// 회원 관리: 코치 회원·기술 탭 (체육관 위치 · 출석 상태 · 출석 기록, 기술 관리 포함)
import './features/members/coach.js';
// 출석: 회원 '출석' 화면 (#/attend, 홈 출석 카드에서 들어감) — 체육관 안에서 위치 확인 후 출석
import './features/attendance/member.js';
// 배운 것 넣기: 코치 '배운 것' 탭 (오늘 출석한 회원에게 각자 주차의 기술을 넣음)
import './features/lessons/coach.js';
// 첫 진도 설정: 처음 로그인한 회원이 지금까지 배운 주차를 직접 고르는 화면 (#/setup)
import './features/lessons/setup.js';
// 커리큘럼: 회원 진도 길 · 기술 트리 화면 (#/curriculum, 기록 탭 '커리큘럼' 칸에서 들어감) — 주차를 누르면 동작 · 코치 영상 · 지도 포인트
import './features/lessons/curriculum-page.js';
// 닉네임: 처음 정하는 화면 (#/nickname) · 상점의 변경권
import './features/nickname/nickname.js';
// 콤비네이션: 회원 '내 콤비' 화면 (#/combos, 홈에서 들어감) — 배운 기술로 된 콤비가 열리고 필살기로 장착
import './features/combos/member.js';
// 경기: 커리어 탭 · 코치 경기 탭 · 경기 중계 화면
import './features/fights/career.js';
import './features/fights/coach.js';
import './features/fights/broadcast.js';
// 직접 조작 경기 (#/play/<콜아웃 id>): 도전을 수락한 회원이 싸우는 화면. 규칙은 arena/bout.mjs (서버와 같은 파일)
import './features/fights/play.js';
// 마이룸: 회원 방 화면 (#/room 내 방 · #/room/<id> 남의 방 구경, 홈에서 들어감) — 트로피 진열장 · 가진 샌드백 걸기 · 옷장(features/shop 패널)
import './features/room/member.js';
// 상점: 옷 · 샌드백 사는 화면 (#/shop, 마이룸 「상점」 버튼 · 위쪽 COIN 버튼으로 들어감)
import './features/shop/member.js';
// 공지: 위쪽 종 아이콘 → 공지 화면 (#/notices), 회원이 들어올 때 팝업 공지 · 코치는 같은 화면에서 쓰기
import './features/notices/notices.js';
// 컨디셔닝: 회원 '기록' 탭 (내가 한 체력운동 · 최고 기록)
import './features/conditioning/member.js';
// 오늘 운동: 회원 기록 화면 (#/workout, 홈 버튼) · 코치 '피드백' 탭
import './features/training/page.js';
import './features/training/coach.js';

route();
