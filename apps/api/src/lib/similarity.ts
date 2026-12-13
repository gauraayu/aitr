const KEYWORDS = new Set(
  'if else elif for while do return def class import from int float double char long void bool boolean public private static new print printf scanf cin cout include using namespace std main try catch except finally in range len input and or not true false null none break continue switch case const let var function struct this self'.split(' '),
);

function normalize(src: string) {
  const noComments = src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, ' ')
    .replace(/#(?!include).*$/gm, ' ')
    .replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g, ' S ');
  const tokens = noComments.match(/[A-Za-z_]\w*|\d+(?:\.\d+)?|[^\s\w]/g) ?? [];
  return tokens.map((t) => (/^\d/.test(t) ? 'N' : /^[A-Za-z_]/.test(t) ? (KEYWORDS.has(t.toLowerCase()) ? t.toLowerCase() : 'V') : t));
}

function shingles(tokens: string[], k = 5) {
  const s = new Set<string>();
  for (let i = 0; i + k <= tokens.length; i++) s.add(tokens.slice(i, i + k).join(' '));
  return s;
}

/** Token-level similarity after renaming-insensitive normalisation (Jaccard over 5-grams). */
export function codeSimilarity(a: string, b: string) {
  const ta = normalize(a), tb = normalize(b);
  const A = shingles(ta), B = shingles(tb);
  let inter = 0;
  A.forEach((x) => B.has(x) && inter++);
  const union = A.size + B.size - inter;
  const lineNorm = (s: string) => s.split('\n').map((l) => normalize(l).join(' ')).filter((l) => l.split(' ').length >= 4);
  const lb = new Set(lineNorm(b));
  const matchingLines = a.split('\n').filter((l) => lb.has(normalize(l).join(' ')) && normalize(l).length >= 4).map((l) => l.trim());
  return { score: union ? inter / union : 0, matchingLines };
}
