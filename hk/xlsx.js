// 엑셀(.xlsx) 첫 시트를 [[칸,…],…]으로 읽는다. 라이브러리 없이 브라우저 기능만 쓴다.
async function readXlsx(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), files = {};
  let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not zip');
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const nl = v.getUint16(p + 28, true), name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
    files[name] = { m: v.getUint16(p + 10, true), n: v.getUint32(p + 20, true), o: v.getUint32(p + 42, true) };
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const xml = async name => {
    const f = files[name]; if (!f) return null;
    const s = f.o + 30 + v.getUint16(f.o + 26, true) + v.getUint16(f.o + 28, true), raw = u8.subarray(s, s + f.n);
    const t = f.m ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw);
    return new DOMParser().parseFromString(t, 'application/xml');
  };
  const all = (n, t) => [...n.getElementsByTagNameNS('*', t)], txt = n => all(n, 't').map(x => x.textContent).join('');
  const ss = await xml('xl/sharedStrings.xml'), S = ss ? all(ss, 'si').map(txt) : [];
  const sheet = await xml(Object.keys(files).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()[0]); if (!sheet) throw new Error('no sheet');
  return all(sheet, 'row').map(r => {
    const out = [];
    all(r, 'c').forEach(c => {
      const ref = (c.getAttribute('r') || '').replace(/\d/g, ''); const i = ref ? [...ref].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : out.length;
      const t = c.getAttribute('t'), val = all(c, 'v')[0];
      out[i] = t === 'inlineStr' ? txt(c) : val ? (t === 's' ? S[+val.textContent] : val.textContent) : '';
    });
    return Array.from(out, x => x ?? '');
  });
}
