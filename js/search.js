const SUFFIXES = new Set(['private', 'limited', 'pvt', 'ltd', 'llp']);
const EXPAND = { pvt: 'private', ltd: 'limited' };
export const normalise = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const isCinQuery = raw => /^([A-Z]\d{2}[A-Z0-9]*|\d{4,})$/.test(raw.replace(/[\s-]/g, '').toUpperCase());
const words = s => normalise(s).split(' ').filter(Boolean).map(w => EXPAND[w] || w);
const core = list => list.filter(w => !SUFFIXES.has(w));

// Every query word must start a later name word than the one before it.
function prefixMatch(name, query) {
  let next = 0;
  return query.every(q => {
    const at = name.findIndex((w, i) => i >= next && w.startsWith(q));
    next = at + 1;
    return at >= 0;
  });
}

// A typo may change a word, but not its first letter, so mid-word text never matches.
// anyFirst relaxes that rule, and is used only when nothing else matched.
function closeTo(word, q, anyFirst = false) {
  if (word.startsWith(q)) return true;
  if (q.length < 4 || (word[0] !== q[0] && !(anyFirst && q.length >= 5))) return false;
  // A forgiven first letter must be the only difference at the start of the word.
  if (word[0] !== q[0] && word.slice(1, 4) !== q.slice(1, 4)) return false;
  const allowed = q.length < 8 ? 1 : 2;
  return [-1, 0, 1].some(d => distance(q, word.slice(0, q.length + d)) <= allowed);
}

export function createSearch(companies, Fuse) {
  const index = companies.map(c => {
    const name = words(c.name), old = words(c.old_name);
    return { c, name, old, n: core(name).join(' '), o: core(old).join(' ') };
  });
  const fuse = new Fuse(index, { keys: ['n', 'o'], threshold: 0.45, ignoreLocation: true, includeScore: true });

  // full = false: autocomplete. full = true: Enter, which also adds close spellings.
  return function search(raw, full = false) {
    const id = raw.replace(/[\s-]/g, '').toUpperCase();
    // CIN searches are never fuzzy: a near miss is a different company.
    if (isCinQuery(raw)) {
      return { results: companies.filter(c => c.company_number.includes(id)).map(c => ({ c })) };
    }
    // A lone word such as "L" or "P" must not match every "Limited" or "Private".
    let query = words(raw);
    if (query.length === 1) query = core(query);
    if (!query.length) return { results: [] };
    const q = query.join(' '), compact = core(query).join('');

    // 0 exact, 1 starts the name, 2 later word, 3 previous name, 4 close spelling
    const rank = x => {
      const target = query.length === 1 ? core(x.name) : x.name;
      const joined = core(x.name).join('');
      if (x.n === core(query).join(' ')) return 0;
      if (compact.length > 1 && joined.startsWith(compact)) return 1;
      if (prefixMatch(target, query)) return target[0].startsWith(query[0]) ? 1 : 2;
      const old = query.length === 1 ? core(x.old) : x.old;
      return prefixMatch(old, query) || (compact.length > 1 && core(x.old).join('').startsWith(compact)) ? 3 : null;
    };
    const results = [];
    index.forEach(x => {
      const r = rank(x);
      if (r !== null) results.push({ c: x.c, rank: r, viaOld: r === 3 });
    });
    results.sort((a, b) => a.rank - b.rank || a.c.name.localeCompare(b.c.name));

    if ((full || !results.length) && compact.length >= 4) {
      const seen = new Set(results.map(r => r.c));
      const addClose = (items, anyFirst) => items.forEach(item => {
        if (seen.has(item.c)) return;
        const near = list => core(query).every(part => core(list).some(w => closeTo(w, part, anyFirst))) ||
          closeTo(core(list).join(''), compact, anyFirst);
        const current = near(item.name);
        if (current || (item.old.length && near(item.old))) {
          seen.add(item.c);
          results.push({ c: item.c, rank: 4, fuzzy: true, viaOld: !current });
        }
      });
      addClose(fuse.search(q).map(r => r.item), false);
      if (!results.length) addClose(index, true);
    }
    return { results };
  };
}

// Edit distance where two swapped neighbouring letters count as one mistake.
function distance(a, b) {
  const rows = [[...Array(b.length + 1).keys()]];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i][j - 1] + 1, rows[i - 1][j] + 1, rows[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}
