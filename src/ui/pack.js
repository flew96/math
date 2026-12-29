// Сжатие текста задачи для ссылки: LZ77 с готовым словарём, результат — символы base64url.
// Всё синхронно: запись в буфер обмена после await Safari отклоняет, поэтому CompressionStream не подходит.
//
// Поток битов: 0 + 8 бит — байт как есть; 1 + длина (код Элиаса для длина − MIN + 1) + расстояние назад —
// повтор уже встречавшегося куска. Расстояние считается по словарю и тексту вместе, на него уходит ровно
// столько бит, сколько нужно в этом месте. В начале — длина текста кодом Элиаса.

/**
 * Словарь — часть формата: любая правка сделает нечитаемыми все уже разосланные ссылки #z=.
 * Чтобы изменить его, заведите новый ключ в адресе, а этот словарь оставьте для старых ссылок.
 */
const DICT = [
  '"names":["A","B","C","D","A₁","B₁","C₁","D₁","S"],"free":["a","h"],"unitVal":"1"',
  '√2√3√5√6/2/3', '"apex":"custom"', '"tilt":"oblique"', '"hmode":"edge"',
  '"base":"rtri","base":"rect","base":"rhomb","base":"hex","base":"tri3","base":"trap","base":"poly"',
  '"kind":"box","base":null', '"kind":"tetra","kind":"cylinder","kind":"conefrustum","kind":"cone","kind":"ball"',
  '"kind":"sphereIn","kind":"sphereOut","kind":"rSphereIn","kind":"rSphereOut","kind":"axial","kind":"chord","kind":"level","kind":"centroid"',
  '"kind":"perpLineThru","kind":"parLine","kind":"normLine","kind":"pyrVol","kind":"linePlane","kind":"secPar2","kind":"secPerp"',
  '"kind":"commonPerp","kind":"perpLine","kind":"perpPlane","kind":"angleLL","kind":"angleLP","kind":"anglePP","kind":"secPar","kind":"section","kind":"dist"',
  '"hide":true,"cut":1', '"def":{"t":"face","f":0,"u":"6/12","v":"6/12"}},', '"def":{"t":"circ","base":0,"ang":"90"}},', '"def":{"t":"center","f":0}},',
  // eslint-disable-next-line no-restricted-syntax -- не текст для пользователя, а кусок формата
  '],"seq":10,"conds":[{"id":"c1","key":"i2|0","deg":1,"text":"","unknown":"h","target":{"src":"figure","key":"","target":{"src":"item","id":"i2","idx":0,"word":"Длина"}}]}',
  '"color":3,"refs":["v0","v1","v2","v3","v4","v5","v6","v7"]},"refs":["i1001","i1002","i1003:k1","i1004:H"]},',
  '{"version":1,"spec":{"kind":"prism","base":"tri","apex":', '{"version":1,"spec":{"kind":"frustum","base":"sq","apex":',
  '{"version":1,"spec":{"kind":"cube","base":null,"apex":', '{"version":1,"spec":{"kind":"pyramid","base":"sq","apex":"center","tilt":"right","hmode":"h",',
  '"p":{"a":"2","b":"3","c":"4","h":"3","d1":"8","d2":"6","t":"1","m":"2","k":"1/2","sx":"1","sy":"1","l":"4","r":"3","r2":"1","dx":"1","dy":"1","pts":"0 0; 4 0; 5 3; 1 4"}},',
  '"items":[{"id":"i1000","kind":"point","name":"K","color":0,"def":{"t":"ratio","a":"v0","b":"v1","m":"1","n":"1"}},{"id":"i1001","kind":"point","name":"L",',
  '"color":2,"refs":["v0","v1","v2"]},{"id":"i1002","kind":"', '","color":1,"refs":["i100', '"]}],"seq":1000,"conds":[]}',
].join('');

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const MIN = 2;           // повтор короче двух байт невыгоден
const MAX_TEXT = 1 << 20; // ссылка в сотню символов не должна разворачиваться в гигабайты

const bitLen = (n) => 32 - Math.clz32(n);
const gammaBits = (n) => 2 * bitLen(n) - 1;
const dict = new TextEncoder().encode(DICT);

/** Самый длинный повтор для каждой позиции текста: { len, from } */
function longestMatches(buf, start) {
  const seen = new Map(), out = [];
  const key = (i) => buf[i] * 256 + buf[i + 1];
  const note = (i) => { const k = key(i), l = seen.get(k); if (l) l.push(i); else seen.set(k, [i]); };
  for (let i = 0; i < buf.length; i++) {
    if (i >= start) {
      let len = 0, from = 0;
      const max = buf.length - i;
      for (const j of (i + 1 < buf.length && seen.get(key(i))) || []) {
        if (len && buf[j + len] !== buf[i + len]) continue;
        let n = MIN;
        while (n < max && buf[j + n] === buf[i + n]) n++;
        if (n > len) { len = n; from = j; if (n === max) break; }
      }
      out.push({ len, from });
    }
    if (i + 1 < buf.length) note(i);
  }
  return out;
}

/** Текст → строка из символов A–Z a–z 0–9 - _ */
export function pack(text) {
  const src = new TextEncoder().encode(text), D = dict.length, n = src.length;
  const buf = new Uint8Array(D + n);
  buf.set(dict); buf.set(src, D);
  const best = longestMatches(buf, D);
  // самая дешёвая разбивка на байты и повторы, с конца к началу
  const cost = new Array(n + 1).fill(0), take = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    cost[i] = 9 + cost[i + 1];
    const far = 1 + bitLen(D + i - 1);
    for (let l = MIN; l <= best[i].len; l++) {
      const c = far + gammaBits(l - MIN + 1) + cost[i + l];
      if (c < cost[i]) { cost[i] = c; take[i] = l; }
    }
  }
  let out = '', acc = 0, have = 0;
  const put = (v, bits) => {
    for (let b = bits - 1; b >= 0; b--) {
      acc = acc * 2 + ((v >>> b) & 1);
      if (++have === 6) { out += ABC[acc]; acc = have = 0; }
    }
  };
  const gamma = (v) => { put(0, bitLen(v) - 1); put(v, bitLen(v)); };
  gamma(n + 1);
  for (let i = 0; i < n;) {
    const l = take[i];
    if (!l) { put(0, 1); put(src[i++], 8); continue; }
    put(1, 1); gamma(l - MIN + 1); put(D + i - best[i].from - 1, bitLen(D + i - 1));
    i += l;
  }
  if (have) put(0, 6 - have);
  return out;
}

/** Обратно; на испорченной или обрезанной строке бросает исключение */
export function unpack(code) {
  let pos = 0;
  const bit = () => {
    const v = ABC.indexOf(code[Math.floor(pos / 6)] ?? '?');
    if (v < 0) throw new Error('truncated or corrupt code');
    return (v >> (5 - (pos++ % 6))) & 1;
  };
  const get = (bits) => { let v = 0; while (bits--) v = v * 2 + bit(); return v; };
  const gamma = () => {
    let z = 0;
    while (!bit()) if (++z > 24) throw new Error('corrupt code');
    return 2 ** z + get(z);
  };
  const n = gamma() - 1, D = dict.length;
  if (n > MAX_TEXT) throw new Error('text too long');
  const buf = new Uint8Array(D + n);
  buf.set(dict);
  for (let i = D; i < D + n;) {
    if (!bit()) { buf[i++] = get(8); continue; }
    const len = gamma() + MIN - 1, from = i - 1 - get(bitLen(i - 1));
    if (from < 0 || i + len > D + n) throw new Error('corrupt code');
    for (let k = 0; k < len; k++) buf[i + k] = buf[from + k];
    i += len;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(D));
}
