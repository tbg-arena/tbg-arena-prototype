// TBG ARENA 수강권 시트: 코치가 승인한 회원을 앱에서 받아 한 줄씩 추가한다 (앱 쪽: lib/signups/sheet.js)
//
// 설정 (한 번)
// 1. 새 구글 시트 → 확장 프로그램 → Apps Script → 이 파일 내용을 붙여 넣기
// 2. 아래 SECRET 에 길고 추측할 수 없는 글자를 넣고 저장 (이 값은 깃에 올리지 말 것)
// 3. 배포 → 새 배포 → 웹 앱 · 실행: 나 · 액세스: 모든 사용자 → 주소 복사
// 4. Vercel 환경변수: SHEET_URL = 복사한 주소, SHEET_SECRET = 2번과 같은 글자 → Redeploy
// 코드를 고쳤으면 배포 → 배포 관리 → 수정 → '새 버전'으로 다시 배포해야 반영된다
//
// 재결제하면 코치가 '최근 결제일'과 '개월 수'만 고치면 된다. 만료일 · 남은 일수는 수식.
const SECRET = '';
const TAB = '수강권';
const HEAD = ['이름', '전화번호', '복싱 시작일', '최근 결제일', '개월 수', '만료일', '남은 일수'];

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const body = JSON.parse(e.postData.contents);
    if (!SECRET || body.secret !== SECRET) return reply({ ok: false, error: '비밀키가 다름' });
    lock.waitLock(5000);
    const sheet = getTab();
    const last = sheet.getLastRow();
    const digits = (v) => String(v).replace(/\D/g, '');
    // 이미 있는 번호는 건너뜀 → 같은 회원을 다시 보내도 두 줄이 되지 않고, 코치가 고친 값도 그대로
    const have = new Set(last > 1 ? sheet.getRange(2, 2, last - 1, 1).getValues().map((r) => digits(r[0])) : []);
    const add = body.members.filter((m) => !have.has(digits(m.phone)));
    if (add.length) {
      sheet.getRange(last + 1, 1, add.length, HEAD.length).setValues(add.map((m, i) => {
        const r = last + 1 + i;
        // 앞의 ' = 글자로 저장 (전화번호 맨 앞 0 유지, 이름이 수식으로 실행되는 것 방지)
        return ["'" + m.name, "'" + m.phone, m.startDate, m.startDate, '',
          `=IF(OR(D${r}="",E${r}=""),"",EDATE(D${r},E${r}))`, `=IF(F${r}="","",F${r}-TODAY())`];
      }));
    }
    return reply({ ok: true, added: add.length });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function getTab() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const old = book.getSheetByName(TAB);
  if (old) return old;
  const sheet = book.insertSheet(TAB);
  sheet.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.getRange('C2:D').setNumberFormat('yyyy-mm-dd');
  sheet.getRange('F2:F').setNumberFormat('yyyy-mm-dd');
  sheet.getRange('G2:G').setNumberFormat('0');
  // 남은 일수 7일 이하 (만료 포함) = 빨강
  sheet.setConditionalFormatRules([SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND(ISNUMBER($G2),$G2<=7)').setBackground('#f4c7c3').setRanges([sheet.getRange('A2:G')]).build()]);
  return sheet;
}

const reply = (data) => ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
