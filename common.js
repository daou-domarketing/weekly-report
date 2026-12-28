// 주간보고 사이트 공통: 저장 창구, 메뉴, 보고서 그리기
const API = 'https://script.google.com/macros/s/AKfycby-5BLubUClRqeVPDh6l2Lh1Kmg7iE-OmqhGVTpnC1U5cJYMpXhbKJXdyH9TT-0yREgTg/exec';
const SECS = [
  ['prev', '전주<br>주요<br>업무<br>(결과)'],
  ['cur', '금주<br>진행<br>업무'],
  ['next', '차주<br>예정<br>업무'],
  ['issue', '이슈'],
  ['etc', '기타<br>(휴가 및 인사관련)'],
];
// 제105회차(2026-12-31)부터 바뀐 칸 이름. 그 전 보고는 옛 이름 그대로 보여 준다
const NEW_FORM = '2026-12-31';
const NEW_LAB = {
  prev: '주요<br>통계<br>(결과)',
  cur: '금주<br>진행중<br>업무<br>(일정 및 결과 중심)',
};
const secLabel = (k, lab, date) => (date >= NEW_FORM && NEW_LAB[k]) || lab;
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
// 페이지 안에 그리는 물음 창 (앱 안 브라우저는 prompt·confirm·alert 창이 안 뜬다)
// input: 'text' | 'password' | 없음(확인/취소만). 입력이면 글자 또는 null, 아니면 true/false
function ask(msg, opt = {}) {
  return new Promise(done => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"맑은 고딕",sans-serif';
    d.innerHTML = `<form role="dialog" aria-modal="true" style="background:#fff;color:#1f2937;border-radius:10px;padding:20px;width:100%;max-width:360px;box-shadow:0 10px 40px rgba(0,0,0,.3)">
      <div style="white-space:pre-line;font-weight:600;margin-bottom:12px">${esc(msg)}</div>
      ${opt.error ? `<div style="color:#c92a2a;font-size:13px;margin-bottom:8px">${esc(opt.error)}</div>` : ''}
      ${opt.input ? `<input type="${opt.input}" aria-label="${esc(msg)}" autocomplete="${opt.input === 'password' ? 'current-password' : 'off'}" style="width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #adb5bd;border-radius:6px;font-size:16px;margin-bottom:14px;background:#fff;color:#000">` : ''}
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button type="button" data-no style="padding:8px 14px;border:1px solid #ced4da;border-radius:6px;background:#fff;color:#1f2937">${esc(opt.no || '취소')}</button>
        <button type="submit" style="padding:8px 14px;border:0;border-radius:6px;background:#206bc4;color:#fff">${esc(opt.yes || '확인')}</button>
      </div></form>`;
    const inp = d.querySelector('input');
    const end = ok => { d.remove(); done(opt.input ? (ok ? inp.value.trim() || null : null) : ok); };
    d.querySelector('form').onsubmit = e => { e.preventDefault(); end(true); };
    d.querySelector('[data-no]').onclick = () => end(false);
    d.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') end(false); });
    document.body.appendChild(d);
    (inp || d.querySelector('[type=submit]')).focus();
  });
}
let pwAsk = null; // 여러 칸을 한꺼번에 불러와도 비밀번호는 한 번만 묻는다
function askPw(PW, error) {
  return pwAsk = pwAsk || ask('DO마케팅 페이지 비밀번호', { input: 'password', error }).then(pw => {
    pwAsk = null;
    if (!pw) throw new Error('비밀번호가 필요합니다. 새로고침하면 다시 묻습니다');
    sessionStorage.setItem(PW, pw); return pw;
  }, e => { pwAsk = null; throw e; });
}
// 비밀번호: 기기마다 처음 한 번 묻고 이 브라우저에 기억한다
async function api(body, error) {
  const PW = window.WR_PW || 'do_pw';
  if (window.WR_LOCAL || !API.startsWith('https')) return apiLocal(body);
  localStorage.removeItem(PW); let pw = sessionStorage.getItem(PW);
  if (!pw) pw = await askPw(PW, error);
  const r = await fetch(API, {
    method: 'POST', credentials: 'omit', redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, pw })
  }).then(r => r.json());
  if (r.auth) { if (sessionStorage.getItem(PW) === pw) sessionStorage.removeItem(PW); return api(body, r.error); }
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
      if (await ask('다른 곳에서 먼저 저장했습니다.', { yes: '지금 화면으로 덮어쓰기', no: '저장된 내용 불러오기' })) return st.save(true);
      st.dirty = false; location.reload(); return false;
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
    <tr><th class="lab">${secLabel(k, lab, rep.date)}</th>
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
