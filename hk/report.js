// 입력 자료 → 다우오피스 보고 HTML (AI 없이 규칙으로만)
(function (root) {
const TYPES = {
  move:   { name: '인블로그 이관', num: true, url: '네이버 URL', links: ['DN'] },
  viral:  { name: '바이럴 블로그', links: ['DN', 'DI'] },
  seminar:{ name: '세미나 현장스케치 블로그 작성', links: ['HI', 'HN'] },
  update: { name: '다우오피스 업데이트', links: ['DN', 'DI', 'HN', 'HI'] },
  insta:  { name: 'HR 인스타그램 게시글 발행', num: true, react: true, links: ['IG'] },
  press:  { name: '언론보도 이관', links: ['DI', 'HI'] },
  etc:    { name: '기타 업무 안에 표로', num: true, links: ['DN', 'DI'] },
};
const PLACES = { DN: 'DO 네이버블로그', DI: 'DO 인블로그', HN: 'HR 네이버블로그', HI: 'HR 인블로그', IG: '인스타그램', ET: '링크' };
const clone = x => JSON.parse(JSON.stringify(x));
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const okUrl = u => /^https?:\/\//i.test(u || '');
const numOf = v => { const s = String(v ?? '').replace(/[,\s회]/g, ''); return /^\d+$/.test(s) ? +s : null; };
const dots = d => (d || '').replace(/-/g, '.');
const short = d => { const m = /^\d+-(\d+)-(\d+)$/.exec(d || ''); return m ? +m[1] + '.' + +m[2] : ''; };
const D = d => new Date(d + 'T00:00:00Z');
const addDays = (d, n) => { const x = D(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const monday = d => addDays(d, -((D(d).getUTCDay() + 6) % 7));

function place(url) {
  let u; try { u = new URL(url); } catch (e) { return 'ET'; }
  const h = u.hostname, all = (u.pathname + u.search).toLowerCase();
  if (h.endsWith('instagram.com')) return 'IG';
  if (h === 'hr.daouoffice.com') return 'HI';
  if (h.endsWith('daouoffice.com')) return 'DI';
  if (h.endsWith('blog.naver.com')) return all.includes('daouofficehr') ? 'HN' : all.includes('daouapps') ? 'DN' : 'ET';
  return 'ET';
}
function guess(title, links) {
  if (links.some(l => l.p === 'IG')) return 'insta';
  if (/^\(?이관\)/.test(title)) return 'move';
  if (/현장\s*스케치|세미나/.test(title)) return 'seminar';
  if (/업데이트/.test(title)) return 'update';
  return 'viral';
}
// 「(12.24 예정)」「12/24」「2026.12.24」를 날짜로. 해는 보고일에 가장 가까운 해로 맞춘다.
function pullDate(s, base) {
  const re = /\(\s*(?:(20\d\d)[.\-/])?\s*(\d{1,2})[./](\d{1,2})\s*(예정)?\s*\)|(20\d\d)[.\-/](\d{1,2})[.\-/](\d{1,2})\s*(\(?예정\)?)?|(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)\s*(예정)?/;
  const m = re.exec(s); if (!m) return { text: s.trim(), date: '', plan: false };
  const y = m[1] || m[5], mo = +(m[2] || m[6] || m[9]), da = +(m[3] || m[7] || m[10]);
  if (mo < 1 || mo > 12 || da < 1 || da > 31) return { text: s.trim(), date: '', plan: false };
  const mk = yy => yy + '-' + String(mo).padStart(2, '0') + '-' + String(da).padStart(2, '0');
  const by = +base.slice(0, 4);
  const date = y ? mk(y) : [by - 1, by, by + 1].map(mk).sort((a, b) => Math.abs(D(a) - D(base)) - Math.abs(D(b) - D(base)))[0];
  return { text: (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim(), date, plan: !!(m[4] || m[8] || m[11]) };
}
// 붙여넣은 글 여러 줄 → 게시글·기타 업무
function parseQuick(text, today, type) {
  const out = []; let last = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line) { continue; }
    const urls = line.match(/https?:\/\/[^\s<>"]+/g) || [];
    let rest = line.replace(/https?:\/\/[^\s<>"]+/g, ' ').replace(/\[[^\]]*(블로그|네이버|인스타그램)\]/g, ' ').trim();
    const links = urls.map(url => ({ p: place(url), url, views: '', react: '' }));
    if (!rest && links.length) {
      if (!last) { last = { title: '', date: today, plan: false, links: [], subs: [] }; out.push(last); }
      last.links.push(...links); continue;
    }
    const sub = /^[-–·•]\s*/.test(rest);
    rest = rest.replace(/^[-–·•]\s*/, '').replace(/^\d{1,2}\.\s*(?!\d)/, '');
    let note = ''; const a = rest.split(/\s*->\s*/); if (a.length > 1) { rest = a[0]; note = a.slice(1).join(' '); }
    const p = pullDate(rest, today);
    const it = { title: p.text, date: p.date, plan: p.plan, note };
    if (sub && last && !links.length && !last.links.length) { last.subs.push({ ...it, id: uid() }); continue; }
    last = { ...it, links, subs: [] }; out.push(last);
  }
  const posts = [], other = [];
  for (const x of out) {
    if (x.links.length || (type && type !== 'other')) {
      const t = type && type !== 'other' ? type : guess(x.title, x.links);
      posts.push({ id: uid(), type: t, head: '', title: x.title, date: x.date || today, plan: x.plan,
        links: x.links.length ? x.links : TYPES[t].links.map(p => ({ p, url: '', views: '', react: '' })) });
    } else other.push({ id: uid(), title: x.title, date: x.date, plan: x.plan, note: x.note, subs: x.subs });
  }
  return { posts, other };
}

const blankPart = () => ({ fixed: [], posts: [], other: [], insight: '', fix: '', cmp: false, cmpNote: {} });
const blankWeek = date => ({ date, prev: blankPart(), cur: blankPart(), next: blankPart(), issue: '', etc: '' });
// 새 주: 지난 금주 → 전주, 지난 차주 → 금주(예정). 고정 업무와 매주 계획은 그대로.
function nextWeek(w, date) {
  const n = blankWeek(date);
  n.prev = { ...blankPart(), fixed: clone(w.cur.fixed), posts: clone(w.cur.posts), other: clone(w.cur.other) };
  n.cur.fixed = clone(w.cur.fixed);
  n.cur.other = clone(w.next.other).map(o => ({ ...o, id: uid(), plan: true }));
  n.next.fixed = clone(w.next.fixed);
  return n;
}

const F = "font-family:'맑은 고딕','Malgun Gothic';font-size:10pt;";
const P = (h, x = '') => `<p style="line-height:1.8;margin:0px;padding:0px;color:rgb(0,0,0);${F}${x}">${h}</p>`;
const GAP = P('&nbsp;');
const H1 = t => P(`<b style="background-color:rgb(255,245,153);">${t}</b>`);
const H2 = t => P(`<span style="background-color:rgb(217,242,255);">${t}</span>`);
const H3 = t => P(`<span style="background-color:rgb(197,221,156);">${t}</span>`);
const td = (h, w, o = {}) => `<td${o.span > 1 ? ` rowspan="${o.span}"` : ''} style="border:1px solid rgb(0,0,0);width:${w}px;padding:4px 6px;word-break:keep-all;overflow-wrap:anywhere;${o.head ? 'background-color:rgb(210,229,255);' : ''}">${P(h, 'text-align:' + (o.left ? 'left' : 'center') + ';')}</td>`;
const table = (heads, ws, rows) => `<table border="1" cellspacing="0" cellpadding="0" style="width:${ws.reduce((a, b) => a + b, 0)}px;table-layout:fixed;border-collapse:collapse;border:1px solid rgb(0,0,0);${F}"><tbody><tr>${heads.map((h, i) => td(h, ws[i], { head: 1 })).join('')}</tr>${rows.join('')}</tbody></table>`;

function label(type, l) {
  if (type === 'move' && l.p === 'DN') return '네이버 블로그';
  return PLACES[l.p] || '링크';
}
function postTable(type, posts) {
  const T = TYPES[type], heads = [], ws = [];
  if (T.num) { heads.push('구분'); ws.push(54); }
  heads.push(type === 'etc' ? '제목' : '주제', '발행일', T.url || (type === 'etc' ? '링크' : 'URL'), '조회수');
  ws.push(T.num ? (T.react ? 427 : 487) : 541, 170, 180, T.react ? 110 : 160); if (T.react) { heads.push('반응'); ws.push(110); }
  const o = T.num ? 1 : 0, rows = [];
  posts.forEach((p, i) => {
    const L = p.links.length ? p.links : [{ p: '', url: '', views: '' }];
    L.forEach((l, k) => {
      let r = '';
      if (!k) {
        if (T.num) r += td(i + 1, ws[0], { span: L.length });
        r += td(esc(p.title).replace(/\n/g, '<br>'), ws[o], { span: L.length, left: 1 });
        r += td(dots(p.date) + (p.plan ? '(예정)' : ''), ws[o + 1], { span: L.length });
      }
      const t = l.p ? '[' + label(type, l) + ']' : '';
      r += td(okUrl(l.url) ? `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t, ws[o + 2]);
      r += td(esc(l.views), ws[o + 3]); if (T.react) r += td(esc(l.react), ws[o + 4]);
      rows.push(`<tr>${r}</tr>`);
    });
  });
  return table(heads, ws, rows);
}
const when = x => { const d = short(x.date); return d || x.plan ? `(${[d, x.plan ? '예정' : ''].filter(Boolean).join(' ')})` : ''; };
const line = x => esc(x.title) + when(x) + (x.note ? '-&gt;' + esc(x.note) : '');
const paras = t => String(t || '').split('\n').map(s => s.trim()).filter(Boolean).map(s => P(esc(/^-/.test(s) ? s : '- ' + s))).join('');

function sums(posts) {
  const r = {}; const add = (k, p) => { const x = r[k] = r[k] || { v: 0, n: 0, miss: 0 }; x.n++; const V = p.links.map(l => numOf(l.views)); if (!V.length || V.includes(null)) x.miss++; x.v += V.reduce((a, b) => a + (b || 0), 0); };
  for (const p of posts) { if (p.type === 'etc') continue; add(p.type, p); if (p.type !== 'insta') add('blog', p); }
  return r;
}
function compare(w, before) {
  if (!before) return [];
  const a = sums(before.prev.posts), b = sums(w.prev.posts);
  return [['insta', 'HR 인스타그램'], ['blog', '블로그 전체'], ['move', '- 인블로그 이관'], ['viral', '- 바이럴 블로그'], ['seminar', '- 세미나 현장스케치'], ['update', '- 다우오피스 업데이트'], ['press', '- 언론보도 이관']]
    .filter(([k]) => a[k] || b[k]).map(([k, name]) => {
      const x = a[k], y = b[k], bad = (x && x.miss) || (y && y.miss);
      const pct = x && y && x.v && !bad ? (y.v - x.v) / x.v * 100 : null;
      return { k, name, x, y, bad, pct: pct === null ? '' : (pct > 0 ? '+' : '') + pct.toFixed(1).replace(/\.0$/, '') + '%' };
    });
}
const period = (date, back) => { const m = addDays(monday(date), -7 * back); return short(m) + '~' + short(addDays(m, 6)); };
function facts(w, before) {
  return compare(w, before).filter(r => r.pct && (r.k === 'insta' || r.k === 'blog'))
    .map(r => `-${r.name}: ${r.x.v.toLocaleString()}회(${r.x.n}건)→${r.y.v.toLocaleString()}회(${r.y.n}건), ${r.pct}`)
    .concat((() => { const b = w.prev.posts.filter(p => p.type !== 'insta').map(p => [p, p.links.reduce((s, l) => s + (numOf(l.views) || 0), 0)]).sort((x, y) => y[1] - x[1])[0]; return b && b[1] ? [`-가장 많이 본 블로그 글: ${b[0].title.replace(/^\(이관\)\s*/, '')} (${b[1].toLocaleString()}회)`] : []; })());
}

function renderPart(part, kind, w, before) {
  let h = H1('가. 고정 업무'), n = 0;
  part.fixed.map(s => s.trim()).filter(Boolean).forEach(s => h += okUrl(s) ? P(`<a href="${esc(s)}" target="_blank" rel="noopener noreferrer">${esc(s)}</a>`) : /^-/.test(s) ? P(esc(s)) : P(`<b>${++n}. ${esc(s)}</b>`));
  let ga = 1; const next = () => '가나다라'[ga++];
  const sns = part.posts.filter(p => p.type !== 'etc');
  if (sns.length || part.insight || part.fix || part.cmp) {
    h += GAP + H1(next() + '. SNS'); let i = 0;
    for (const t of Object.keys(TYPES)) {
      const ps = sns.filter(p => p.type === t).sort((a, b) => (a.date || '').localeCompare(b.date || '')); if (!ps.length) continue;
      h += (i ? GAP : '') + (t === 'move' ? H2(++i + '. 블로그 게시글 발행') + P('- 인블로그 이관') : H2(++i + '. ' + TYPES[t].name)) + postTable(t, ps);
    }
    const c = part.cmp ? compare(w, before) : [];
    if (c.length) h += GAP + H3(`${period(w.date, 2)} / ${period(w.date, 1)} 발행 콘텐츠 조회수 비교`) + table(['구분', period(w.date, 2), period(w.date, 1), '전주 대비 증감', '비고'], [180, 180, 180, 150, 361],
      c.map(r => `<tr>${td(r.name, 180, { left: 1 })}${[r.x, r.y].map(z => td(z ? `${z.v.toLocaleString()}회(${z.n}건)` : '-', 180)).join('')}${td(r.pct || '-', 150)}${td(esc((part.cmpNote || {})[r.k]), 361, { left: 1 })}</tr>`));
    if (part.insight.trim()) h += GAP + H3('[인사이트]') + paras(part.insight);
    if (part.fix.trim()) h += GAP + H3('[해결방안]') + paras(part.fix);
  }
  const groups = []; part.posts.filter(p => p.type === 'etc').forEach(p => { const k = p.head || p.title; let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, ps: [] }); g.ps.push(p); });
  if (groups.length || part.other.length) {
    h += GAP + H1(next() + '. 기타 업무'); let i = 0;
    groups.forEach(g => h += P(`<b>${++i}. ${esc(g.k)}</b>`) + postTable('etc', g.ps));
    part.other.filter(o => o.title.trim()).forEach(o => { h += P(`<b>${++i}. ${line(o)}</b>`); o.subs.filter(s => s.title.trim()).forEach(s => h += P(`<b>&nbsp;&nbsp;- ${line(s)}</b>`)); });
  }
  return h;
}
function render(w, before) {
  const t = s => String(s || '').split('\n').filter(x => x.trim()).map(x => P(esc(x))).join('');
  return { prev: renderPart(w.prev, 'prev', w, before), cur: renderPart(w.cur, 'cur', w), next: renderPart(w.next, 'next', w), issue: t(w.issue), etc: t(w.etc) };
}

// 복사하기 전 점검
function check(w) {
  const out = [], add = (tab, m) => out.push({ tab, m }), cut = s => s.length > 26 ? s.slice(0, 26) + '…' : s;
  for (const [k, nm] of [['prev', '전주'], ['cur', '금주'], ['next', '차주']]) {
    const seen = {};
    for (const p of w[k].posts) {
      const t = cut(p.title || '(제목 없음)');
      if (!p.title.trim()) add(k, `${nm} · 제목이 빈 글이 있습니다`);
      if (seen[p.title]) add(k, `${nm} · 「${t}」 글이 두 번 들어 있습니다`); seen[p.title] = 1;
      const bad = p.links.filter(l => !okUrl(l.url)); if (bad.length && !p.plan) add(k, `${nm} · 「${t}」 링크 없음: ${bad.map(l => label(p.type, l)).join(', ')}`);
      if (k === 'prev') { const v = p.links.filter(l => numOf(l.views) === null); if (v.length) add(k, `전주 · 「${t}」 조회수 빈칸: ${v.map(l => label(p.type, l)).join(', ')}`); if (p.plan) add(k, `전주 · 「${t}」 아직 「예정」입니다`); }
      if (!p.date) add(k, `${nm} · 「${t}」 발행일 없음`);
      else if (Math.abs(D(p.date) - D(w.date)) > 60 * 864e5) add(k, `${nm} · 「${t}」 발행일 연도 확인: ${dots(p.date)}`);
    }
    for (const o of w[k].other.flatMap(o => [o, ...o.subs])) {
      if (!o.plan) continue;
      if (k === 'prev') add(k, `전주 · 「${cut(o.title)}」 아직 「예정」입니다`);
      else if (k === 'cur' && o.date && o.date < w.date) add(k, `금주 · 「${cut(o.title)}」 예정일(${short(o.date)})이 지났습니다`);
    }
  }
  return out;
}
// 네이버 통계 표(엑셀 또는 붙여넣기) → 주간 합계 또는 글별 조회수
const norm = t => String(t || '').replace(/^\s*\(?이관\)\s*/, '').normalize('NFC').toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
function readStats(rows) {
  rows = rows.map(r => r.map(c => String(c ?? '').trim()));
  const h = rows.findIndex(r => r.includes('기간') && r.includes('전체'));
  if (h >= 0) {
    const a = rows[h].indexOf('기간'), b = rows[h].indexOf('전체'), weeks = {};
    for (const r of rows.slice(h + 1)) { const m = /^(\d{4})[-.](\d\d)[-.](\d\d)\.?\s*~\s*(\d{4})[-.](\d\d)[-.](\d\d)/.exec(r[a] || ''); const v = numOf(r[b]);
      if (m && v !== null) { const s = m.slice(1, 4).join('-'), e = m.slice(4, 7).join('-'); if (addDays(s, 6) === e && monday(s) === s) weeks[s] = v; } }
    return { kind: 'total', weeks };
  }
  const isT = c => /제목|게시물|게시글/.test(c), isV = c => /^조회\s*수/.test(c);
  const g = rows.findIndex(r => r.some(isT) && r.some(isV)), posts = [];
  if (g < 0) return { kind: '', posts };
  const a = rows[g].findIndex(isT), b = rows[g].findIndex(isV);
  for (const r of rows.slice(g + 1)) { const v = numOf(r[b]); if (r[a] && v !== null) posts.push({ title: r[a], views: v }); }
  return { kind: 'posts', posts };
}
// blog: DN(다우오피스) 또는 HN(다우오피스HR). 제목이 하나로 정해질 때만 채운다.
function fillViews(posts, stats, blog) {
  const r = { filled: [], missed: [] };
  for (const p of posts) for (const l of p.links) {
    if (l.p !== blog) continue;
    const t = norm(p.title); let hit = stats.filter(s => t && norm(s.title) === t);
    if (!hit.length && t.length >= 10) hit = stats.filter(s => { const n = norm(s.title); return n.length >= 10 && (n.includes(t) || t.includes(n)); });
    if (hit.length === 1) { l.views = String(hit[0].views); r.filled.push(p.title); } else r.missed.push(p.title);
  }
  return r;
}
// 제목이 얼마나 비슷한지(0~1). 네이버와 인블로그는 같은 글도 제목이 조금씩 다르다.
function sim(a, b) {
  a = norm(a); b = norm(b); if (!a || !b) return 0; if (a === b) return 1;
  const g = s => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = g(a), B = g(b); let n = 0; A.forEach((v, k) => n += Math.min(v, B.get(k) || 0));
  return 2 * n / Math.max(1, a.length + b.length - 2);
}
const slug = u => { try { return decodeURI(new URL(u).pathname).split('/').filter(Boolean).pop() || ''; } catch (e) { return ''; } };
const same = (x, y) => sim(x.title, y.title) >= .5 || (x.p !== y.p && /I$/.test(x.p) && /I$/.test(y.p) && slug(x.url) === slug(y.url));
const range = (date, k) => { const m = addDays(monday(date), k === 'prev' ? -7 : 0); return [m, addDays(m, 6)]; };
// 그 주에 올라온 글 중 보고에 아직 없는 것. 같은 글은 한 줄로 묶는다.
function candidates(w, k, feed) {
  const [a, b] = range(w.date, k), have = w[k].posts, urls = new Set(have.flatMap(p => p.links.map(l => l.url))), out = [];
  for (const x of feed.filter(x => x.date >= a && x.date <= b).sort((x, y) => x.date.localeCompare(y.date))) {
    if (urls.has(x.url) || have.some(p => sim(p.title, x.title) >= .5)) continue;
    const g = out.find(g => !g.some(y => y.p === x.p) && g.some(y => same(x, y))); g ? g.push(x) : out.push([x]);
  }
  return out.map(g => {
    const o = ['DN', 'DI', 'HN', 'HI']; g.sort((x, y) => o.indexOf(x.p) - o.indexOf(y.p));
    const only = g.length === 1 && g[0].p === 'DN', type = g.some(x => x.cat === '언론보도') ? 'press' : only && guess(g[0].title, []) === 'viral' ? 'move' : guess(g[0].title, []);
    return { id: uid(), type, head: '', title: (type === 'move' && !/^\(?이관\)/.test(g[0].title) ? '(이관) ' : '') + g[0].title, date: g.map(x => x.date).sort()[0], plan: false,
      links: g.map(x => ({ p: x.p, url: x.url, views: k === 'prev' && x.views != null ? String(x.views) : '', react: '' })) };
  });
}
// 이미 적은 글의 빈 주소(그리고 전주면 조회수)를 목록에서 찾아 채운다. 후보가 하나로 정해질 때만.
function fillUrls(w, k, feed) {
  const done = [];
  for (const p of w[k].posts) for (const l of p.links) {
    if (!okUrl(l.url)) {
      const c = feed.filter(x => x.p === l.p && p.date && Math.abs(D(x.date) - D(p.date)) <= 14 * 864e5).map(x => [sim(x.title, p.title), x]).filter(x => x[0] >= .5).sort((x, y) => y[0] - x[0]);
      if (c.length && (c.length === 1 || c[0][0] - c[1][0] >= .15)) { l.url = c[0][1].url; done.push({ title: p.title, to: c[0][1].title, p: l.p }); }
    }
    const f = feed.find(x => x.url === l.url); if (k === 'prev' && f && f.views != null) l.views = String(f.views);
  }
  return done;
}
// 네이버 블로그 글 주소 → 누구 블로그의 몇 번 글인지
function naverPost(href) {
  let u; try { u = new URL(href); } catch (e) { return null; } if (!/(^|\.)blog\.naver\.com$/.test(u.hostname)) return null;
  const m = /^\/([\w-]+)\/(\d{9,})/.exec(u.pathname), id = m ? m[1] : u.searchParams.get('blogId'), no = m ? m[2] : u.searchParams.get('logNo');
  const p = { daouapps: 'DN', daouofficehr: 'HN' }[String(id).toLowerCase()]; return p && no ? { p, url: `https://blog.naver.com/${id}/${no}` } : null;
}
const toDate = (t, today) => { t = String(t || '').trim(); const m = /(20\d\d)[.\-/년]\s*(\d{1,2})[.\-/월]\s*(\d{1,2})/.exec(t); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : /^\d+\s*(초|분|시간)\s*전|^방금/.test(t) ? today : ''; };
// 글 목록의 글자만 보고 제목·조회수·작성일(있으면 주소)을 읽는다. 표 모양이 달라도 순서는 같다
function listText(text, today) {
  const out = []; let title = '', views = null, url = '';
  for (const raw of String(text || '').split(/[\t\r\n]+/)) {
    const t = raw.replace(/\s+/g, ' ').trim(); if (!t || /^[(\[]\d+[)\]]$/.test(t)) continue;
    if (okUrl(t)) { if (title) url = t; else if (out.length && !out[out.length - 1].url) out[out.length - 1].url = t; continue; }
    const m = /^(?:(.*?)\s+)??(?:([\d,]+)\s+)?(20\d\d\.\s*\d{1,2}\.\s*\d{1,2}\.?|\d+\s*(?:초|분|시간)\s*전|방금\s*전?)$/.exec(t);
    if (m) {
      if (m[1]) { title = m[1]; views = null; url = ''; } if (m[2]) views = numOf(m[2]);
      title = title.replace(/\s*[(\[]\d+[)\]]$/, '');
      if (title && views !== null) out.push({ title, views, date: toDate(m[3], today), url });
      title = ''; views = null; url = '';
    } else if (/^[\d,]+$/.test(t) && title) views = numOf(t);
    else if (!/^(글 제목|조회수|작성일|공지|목록닫기|목록열기)$/.test(t)) { title = t; views = null; url = ''; }
  }
  return out;
}
// 제목·주소·작성일·조회수 칸이 있는 표(엑셀·CSV·JSON). 칸 순서와 이름은 조금 달라도 된다
function listRows(rows, today) {
  rows = rows.map(r => r.map(c => String(c ?? '').trim()));
  const H = { title: /제목|title/i, url: /주소|링크|url|link/i, date: /작성|날짜|발행|date/i, views: /조회|view/i }, find = (r, x) => r.findIndex(c => c.length < 20 && x.test(c));
  const h = rows.findIndex(r => find(r, H.title) >= 0 && find(r, H.url) >= 0); if (h < 0) return [];
  const i = Object.fromEntries(Object.entries(H).map(([k, x]) => [k, find(rows[h], x)]));
  return rows.slice(h + 1).filter(r => r[i.title]).map(r => ({ title: r[i.title], url: r[i.url] || '', date: i.date < 0 ? '' : toDate(r[i.date], today), views: i.views < 0 ? null : numOf(r[i.views]) }));
}
function csv(t) {
  t = t.replace(/^\uFEFF/, ''); const d = (t.split('\n')[0].match(/\t/g) || []).length ? '\t' : ',', out = [[]]; let c = '', q = false;
  for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += x; i++; } else q = false; } else c += x; } else if (x === '"' && !c) q = true; else if (x === d) { out[out.length - 1].push(c); c = ''; } else if (x === '\n') { out[out.length - 1].push(c.replace(/\r$/, '')); c = ''; out.push([]); } else c += x; }
  out[out.length - 1].push(c.replace(/\r$/, '')); return out;
}
function totalFacts(totals, date) {
  const b = addDays(monday(date), -7), a = addDays(b, -7);
  return [['DN', '다우오피스 네이버 블로그'], ['HN', '다우오피스HR 네이버 블로그']].map(([k, n]) => {
    const t = (totals || {})[k] || {}, x = t[a], y = t[b]; if (!x || y == null) return '';
    const p = (y - x) / x * 100; return `-${n} 전체 주간 조회수: ${x.toLocaleString()}회→${y.toLocaleString()}회, ${p > 0 ? '+' : ''}${p.toFixed(1).replace(/\.0$/, '')}%`;
  }).filter(Boolean);
}
const api = { listText, listRows, csv, sim, range, candidates, fillUrls, naverPost, readStats, fillViews, totalFacts, TYPES, PLACES, clone, uid, esc, place, pullDate, parseQuick, blankWeek, nextWeek, compare, facts, render, check, addDays, short };
if (typeof module !== 'undefined') module.exports = api; else root.R = api;
})(this);
