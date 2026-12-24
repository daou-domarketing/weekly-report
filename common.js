// 주간보고 사이트 공통: 저장 창구, 메뉴, 보고서 그리기
const API = 'https://script.google.com/macros/s/AKfycby-5BLubUClRqeVPDh6l2Lh1Kmg7iE-OmqhGVTpnC1U5cJYMpXhbKJXdyH9TT-0yREgTg/exec';
const SECS = [
  ['prev', '전주<br>주요<br>업무<br>(결과)'],
  ['cur', '금주<br>진행<br>업무'],
  ['next', '차주<br>예정<br>업무'],
  ['issue', '이슈'],
  ['etc', '기타<br>(휴가 및 인사관련)'],
];
const PAGES = [
  ['index.html', '최신 보고'],
  ['todo.html', '이번 주 할 일'],
  ['draft.html', '이번 주 보고 만들기'],
  ['archive.html', '지난 보고'],
];

// 저장 서버 주소가 아직 없을 때(내 PC 시험용): 브라우저 저장소 + seed.json
async function apiLocal(q) {
  const k = 'wr_' + q.key;
  if (!localStorage.getItem(k)) {
    try { const s = await (await fetch('../seed.json')).json(); if (s[q.key]) localStorage.setItem(k, JSON.stringify({ data: JSON.stringify(s[q.key]), version: 1, savedAt: '시험용' })); } catch (e) {}
  }
  const cur = JSON.parse(localStorage.getItem(k) || '{"data":"","version":0,"savedAt":""}');
  if (q.action === 'load') return { ok: true, ...cur };
  if (!q.force && cur.version !== Number(q.baseVersion)) return { ok: false, conflict: true };
  const now = new Date().toLocaleString('ko-KR');
  localStorage.setItem(k, JSON.stringify({ data: q.data, version: cur.version + 1, savedAt: now }));
  return { ok: true, version: cur.version + 1, savedAt: now };
}
// 비밀번호: 기기마다 처음 한 번 묻고 이 브라우저에 기억한다
async function api(body, retry) {
  const PW = window.WR_PW || 'do_pw';
  if (window.WR_LOCAL || !API.startsWith('https')) return apiLocal(body);
  localStorage.removeItem(PW); let pw = sessionStorage.getItem(PW);
  if (!pw) { pw = prompt('DO마케팅 페이지 비밀번호'); if (!pw) throw new Error('비밀번호가 필요합니다'); sessionStorage.setItem(PW, pw); }
  const r = await fetch(API, {
    method: 'POST', credentials: 'omit', redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, pw })
  }).then(r => r.json());
  if (r.auth && !retry) { sessionStorage.removeItem(PW); alert(r.error); return api(body, true); }
  if (r.auth) throw new Error(r.error);
  return r;
}

// key 하나를 불러오고 저장하는 상자. data는 JSON 값.
function Store(key, onStatus) {
  const st = { key, version: 0, data: null, timer: null, dirty: false };
  st.load = async () => {
    onStatus && onStatus('불러오는 중…');
    const r = await api({ action: 'load', key });
    if (!r.ok) throw new Error(r.error || '불러오기 실패');
    st.version = r.version;
    st.data = r.data ? JSON.parse(r.data) : null;
    onStatus && onStatus(r.savedAt ? '저장됨 · ' + r.savedAt : '아직 저장된 내용 없음');
    return st.data;
  };
  st.save = async (force) => {
    clearTimeout(st.timer);
    onStatus && onStatus('저장 중…');
    const r = await api({ action: 'save', key, data: JSON.stringify(st.data), baseVersion: st.version, force: !!force });
    if (r.ok) { st.version = r.version; st.dirty = false; onStatus && onStatus('저장됨 · ' + r.savedAt); return true; }
    if (r.conflict) {
      if (confirm('다른 곳에서 먼저 저장했습니다.\n확인: 지금 화면으로 덮어쓰기\n취소: 저장된 내용 다시 불러오기')) return st.save(true);
      location.reload(); return false;
    }
    onStatus && onStatus('저장 실패: ' + (r.error || '')); return false;
  };
  st.later = () => { st.dirty = true; onStatus && onStatus('고치는 중…'); clearTimeout(st.timer); st.timer = setTimeout(() => st.save(), 1200); };
  addEventListener('beforeunload', e => { if (st.dirty) { e.preventDefault(); e.returnValue = ''; } });
  return st;
}

function nav(active) {
  const links = PAGES.map(([h, t]) =>
    `<li class="nav-item${h === active ? ' active' : ''}"><a class="nav-link" href="${h}"><span class="nav-link-title">${t}</span></a></li>`).join('');
  document.getElementById('nav').innerHTML =
    `<header class="navbar navbar-expand-md d-print-none"><div class="container-xl">
      <span class="navbar-brand">마케팅팀 주간보고</span>
      <ul class="navbar-nav">${links}</ul>
      <span class="ms-auto text-secondary small" id="saveStatus"></span>
    </div></header>`;
}
function status(t) { const el = document.getElementById('saveStatus'); if (el) el.textContent = t; }

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// 보고서 한 회차를 다우오피스 보고 표처럼 그린다. editable이면 칸을 고칠 수 있다.
function renderReport(el, rep, opt = {}) {
  const rows = SECS.map(([k, lab]) => `
    <tr><th class="lab">${lab}</th>
      <td><div class="cellbar">${opt.copy ? `<button class="btn btn-sm btn-outline-primary" data-copy="${k}">HTML 복사</button>` : ''}</div>
      <div class="paper" data-k="${k}"${opt.editable ? ' contenteditable="true" spellcheck="false"' : ''}>${(rep.sections || {})[k] || ''}</div></td></tr>`).join('');
  el.innerHTML = `<table class="report"><tbody>${rows}</tbody></table>`;
  el.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
    const html = el.querySelector(`.paper[data-k="${b.dataset.copy}"]`).innerHTML;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([html], { type: 'text/plain' }) })]);
    } catch (e) { await navigator.clipboard.writeText(html); }
    const t = b.textContent; b.textContent = '복사됨'; setTimeout(() => b.textContent = t, 1200);
  });
  if (opt.editable && opt.onEdit) el.querySelectorAll('.paper').forEach(p => p.addEventListener('input', () => {
    rep.sections[p.dataset.k] = p.innerHTML; opt.onEdit();
  }));
}

const REPORT_CSS = `
.report{width:100%;border-collapse:collapse;background:#fff;table-layout:fixed}
.report th.lab{width:110px;background:#f1f3f5;border:1px solid #c9ced6;text-align:center;font-weight:600;font-size:13px;vertical-align:middle;padding:8px}
.report td{border:1px solid #c9ced6;padding:10px 14px;vertical-align:top;overflow-x:auto}
.report .cellbar{display:flex;justify-content:flex-end;gap:6px}
.report .cellbar:empty{display:none}
.paper{min-height:28px;outline:none;font-family:'맑은 고딕',sans-serif;font-size:10pt;color:#000}
.paper[contenteditable]:focus{box-shadow:inset 0 0 0 2px #206bc433}
.paper table{border-collapse:collapse}
`;
