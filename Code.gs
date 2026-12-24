// 주간보고 - 저장 서버
// 시트 「주간보고_저장소」 안에 칸(key)마다 탭을 하나씩 만든다: todo, draft, archive
const CHUNK = 40000;
const KEYS = ['todo', 'draft', 'archive', 'hk'];
// 칸마다 쓰는 비밀번호 이름(스크립트 속성). 없으면 PASSWORD
const PW_OF = { hk: 'PASSWORD_HK' };

function book_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SHEET_ID'), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create('주간보고_저장소'); props.setProperty('SHEET_ID', ss.getId()); }
  return ss;
}
function sheet_(key) {
  if (KEYS.indexOf(key) < 0) throw new Error('bad key');
  const ss = book_();
  return ss.getSheetByName(key) || ss.insertSheet(key);
}
function load_(key) {
  const sh = sheet_(key), last = sh.getLastRow();
  if (last < 2) return { ok: true, data: '', version: 0, savedAt: '' };
  const meta = sh.getRange(1, 1, 1, 2).getValues()[0];
  const parts = sh.getRange(2, 1, last - 1, 1).getValues().map(r => String(r[0]));
  return { ok: true, data: parts.join(''), version: Number(meta[0]) || 0, savedAt: String(meta[1] || '') };
}
function save_(key, data, baseVersion, force) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = sheet_(key), cur = Number(sh.getRange(1, 1).getValue()) || 0;
    if (!force && cur !== Number(baseVersion)) return { ok: false, conflict: true, version: cur };
    const parts = [];
    for (let i = 0; i < data.length; i += CHUNK) parts.push([data.slice(i, i + CHUNK)]);
    sh.clearContents();
    const next = cur + 1, now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    sh.getRange(1, 2).setNumberFormat('@');
    sh.getRange(1, 1, 1, 2).setValues([[next, now]]);
    if (parts.length) sh.getRange(2, 1, parts.length, 1).setValues(parts);
    return { ok: true, version: next, savedAt: now };
  } finally { lock.releaseLock(); }
}
function doPost(e) {
  let out;
  try {
    const q = JSON.parse(e.postData.contents || '{}');
    const pw = PropertiesService.getScriptProperties().getProperty(PW_OF[q.key] || 'PASSWORD');
    if (!pw || String(q.pw || '') !== pw) {
      out = { ok: false, auth: true, error: pw ? '비밀번호가 틀립니다' : '비밀번호가 아직 설정되지 않았습니다' };
      return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
    }
    if (q.action === 'load') out = load_(q.key);
    else if (q.action === 'save') out = save_(q.key, String(q.data || ''), q.baseVersion, !!q.force);
    else out = { ok: false, error: 'unknown action' };
  } catch (err) { out = { ok: false, error: String(err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
// 처음 한 번 편집기에서 실행해 권한 허용 + 시트 만들기
function setup() { return book_().getUrl(); }
