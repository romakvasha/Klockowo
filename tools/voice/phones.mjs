// Слово → звуки, для вирівнювання (align.mjs): досить грубо, аби однакове звучало однаково.
const PL_VOWELS = 'aeiouyąęó';
const PL_DIGRAPHS = { dź: 'dź', dż: 'dż', dz: 'dz', sz: 'š', cz: 'č', ch: 'h' };
const PL_SOFT = { ci: 'ć', si: 'ś', zi: 'ź', ni: 'ń' };
const PL_LETTERS = { ż: 'ž', ó: 'u' };

function polish(word) {
  const w = word.toLowerCase().replace(/ę$/, 'e').replace(/ćdz/g, 'dz');
  const out = [];
  const vowelAt = (i) => PL_VOWELS.includes(w[i] ?? '#');
  for (let i = 0; i < w.length; ) {
    const two = w.slice(i, i + 2);
    let [size, phone] = [1, PL_LETTERS[w[i]] ?? w[i]];
    if (w.startsWith('dzi', i)) [size, phone] = [vowelAt(i + 3) ? 3 : 2, 'dź']; // «dzie»: i лише пом'якшує; «dzi»: ще й звучить
    else if (two === 'rz') [size, phone] = [2, i > 0 && 'tpkc'.includes(w[i - 1]) ? 'š' : 'ž'];
    else if (two in PL_DIGRAPHS) [size, phone] = [2, PL_DIGRAPHS[two]];
    else if (two in PL_SOFT) [size, phone] = [vowelAt(i + 2) ? 2 : 1, PL_SOFT[two]];
    else if (w[i] === 'i' && i > 0 && !vowelAt(i - 1) && vowelAt(i + 1)) phone = 'j';
    out.push(phone);
    i += size;
  }
  return out;
}

const UK_VOWELS = 'аеєиіїоуюя';
const UK_IOTATED = { я: 'а', ю: 'у', є: 'е' };

function ukrainian(word) {
  const w = word.toLowerCase().replace(/’/g, "'");
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const starts = i === 0 || UK_VOWELS.includes(w[i - 1]) || w[i - 1] === "'" || w[i - 1] === 'ь'; // я, ю, є — з «й»
    if (c === "'" || c === 'ь') continue;
    if (c === 'д' && (w[i + 1] === 'ж' || w[i + 1] === 'з')) out.push(c + w[++i]);
    else if (c === 'щ') out.push('ш', 'ч');
    else if (c === 'ї') out.push('й', 'і');
    else if (c in UK_IOTATED) out.push(...(starts ? ['й'] : []), UK_IOTATED[c]);
    else {
      if (w[i + 1] === c && !UK_VOWELS.includes(c)) i++; // подвоєний приголосний
      out.push(c);
    }
  }
  return out;
}

export const phonesOf = (lang, word) => (lang === 'uk' ? ukrainian(word) : polish(word));
