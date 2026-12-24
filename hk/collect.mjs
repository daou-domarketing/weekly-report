// 공개 RSS에서 최근 150일 글의 제목·주소·날짜(한국 시각)만 모아 posts.json으로 저장한다.
import fs from 'node:fs';
const FEEDS = { DI: 'https://daouoffice.com/blog/rss', HI: 'https://hr.daouoffice.com/blog/rss' };
const ent = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const get = (s, t) => { const m = new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`).exec(s); if (!m) return ''; const c = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(m[1]); return (c ? c[1] : ent(m[1])).trim(); };
const lists = await Promise.all(Object.entries(FEEDS).map(async ([p, url]) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(url + ' ' + r.status);
  const items = (await r.text()).split('<item>').slice(1).map(x => ({ p, title: get(x, 'title'), url: get(x, 'link'), cat: get(x, 'category'), t: Date.parse(get(x, 'pubDate')) })).filter(x => x.title && x.url && x.t);
  if (!items.length) throw new Error(url + ' 글을 읽지 못함');
  return items;
}));
const posts = lists.flat().filter(x => Date.now() - x.t < 150 * 864e5).sort((a, b) => b.t - a.t)
  .map(({ t, ...x }) => ({ ...x, date: new Date(t + 9 * 36e5).toISOString().slice(0, 10) }));
fs.writeFileSync(new URL('./posts.json', import.meta.url), '[\n' + posts.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
console.log(posts.length + '개');
