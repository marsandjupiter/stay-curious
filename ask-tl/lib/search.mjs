// Small BM25 keyword search over page chunks. No dependencies, so it runs
// the same way in the crawler, the Cloudflare function and the self-test.

const STOP = new Set(
  `a an and are as at be but by can do does for from has have how i if in is it its
  me my of on or our so that the their them then there these this to was we what
  when where which who why will with you your about into than too very just also
  get got any all tl terra linda high school please tell know need find`.split(/\s+/)
);

export function tokenize(text) {
  return (text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .match(/[a-z0-9]+/g) || [])
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

function stem(t) {
  if (t.length > 4 && t.endsWith("ies")) return t.slice(0, -3) + "y";
  if (t.length > 4 && t.endsWith("ing")) return t.slice(0, -3);
  if (t.length > 3 && t.endsWith("es") && !t.endsWith("ses")) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith("s") && !t.endsWith("ss")) return t.slice(0, -1);
  return t;
}

// Split each page into ~1,800 character chunks on paragraph boundaries.
export function chunkPages(pages, size = 1800) {
  const chunks = [];
  for (const p of pages) {
    const paras = p.text.split(/\n{2,}|\n(?=#|- )/);
    let buf = "";
    const flush = () => {
      if (buf.trim()) chunks.push({ url: p.url, title: p.title, section: p.section || "", text: buf.trim() });
      buf = "";
    };
    for (const para of paras) {
      if (buf.length + para.length > size && buf) flush();
      buf += (buf ? "\n" : "") + para;
      while (buf.length > size * 1.5) {
        chunks.push({ url: p.url, title: p.title, section: p.section || "", text: buf.slice(0, size) });
        buf = buf.slice(size - 200);
      }
    }
    flush();
    if (!p.text.trim()) chunks.push({ url: p.url, title: p.title, section: p.section || "", text: "" });
  }
  return chunks;
}

// Inverted index: for each word, the chunks that contain it and how often.
// A search then only visits chunks that share a word with the question,
// which keeps each question well inside Cloudflare's per-request CPU limit.
export function buildIndex(chunks) {
  const N = chunks.length;
  const lens = new Uint32Array(N);
  const postings = new Map(); // term -> [chunkIndex, count, chunkIndex, count, ...]
  const tf = new Map();
  for (let i = 0; i < N; i++) {
    const c = chunks[i];
    // Titles and section names count three times: they are the best signal.
    const head = `${c.title} ${c.section}`;
    const toks = tokenize(`${head} ${head} ${head} ${c.text}`);
    lens[i] = toks.length;
    tf.clear();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const [t, f] of tf) {
      const list = postings.get(t);
      if (list) list.push(i, f); else postings.set(t, [i, f]);
    }
  }
  let total = 0;
  for (let i = 0; i < N; i++) total += lens[i];
  return { chunks, lens, postings, avgLen: total / Math.max(N, 1), N };
}

// Everyday words people type, mapped to the words school websites use.
const SYNONYMS = {
  sport: ["athletic", "athlete", "team"], sign: ["register", "registration", "enroll"],
  signup: ["register", "registration"], join: ["register", "club"], start: ["bell", "schedule"],
  time: ["schedule", "bell"], hour: ["schedule", "office"], contact: ["email", "phone", "office"],
  counselor: ["counsel"], counsel: ["counselor"], teacher: ["faculty", "staff"],
  staff: ["faculty", "directory"], located: ["address", "direction"], address: ["direction"],
  where: ["address", "direction", "location"], grade: ["aerie", "canvas"],
  lunch: ["nutrition", "meal", "food"], absent: ["attendance", "absence"], absence: ["attendance"],
  sick: ["attendance", "absence", "nurse"], transcript: ["record", "registrar"],
  enroll: ["enrollment", "registration", "register"], parking: ["permit", "park"],
  calendar: ["event", "date"], break: ["calendar", "holiday", "vacation"],
};

export function expandQuery(query) {
  const base = tokenize(query.replace(/sign[\s-]?up/gi, "signup"));
  const extra = base.flatMap((t) => SYNONYMS[t] || []);
  return { base: [...new Set(base)], all: [...new Set([...base, ...extra])] };
}

// `boost` is an optional list of extra words (e.g. "sophomore") that nudge
// matching passages up the ranking. They never add a passage on their own.
export function search(index, query, k = 8, { boost = "" } = {}) {
  const { chunks, lens, postings, avgLen, N } = index;
  const { base, all } = expandQuery(query);
  const extra = [...new Set(tokenize(boost))].filter((t) => !all.includes(t));
  if (!all.length || !N) return [];
  const k1 = 1.4, b = 0.75;
  const score = new Float64Array(N);
  const matched = new Uint16Array(N);
  const touched = [];
  for (const t of all) {
    const list = postings.get(t);
    if (!list) continue;
    const df = list.length / 2;
    const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
    const isBase = base.includes(t);
    const w = isBase ? 1 : 0.5; // synonyms count half
    for (let j = 0; j < list.length; j += 2) {
      const i = list[j], f = list[j + 1];
      if (score[i] === 0) touched.push(i);
      if (isBase) matched[i]++;
      score[i] += w * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * lens[i]) / avgLen)));
    }
  }
  // Boost words only add to passages that already matched the question.
  for (const t of extra) {
    const list = postings.get(t);
    if (!list) continue;
    const df = list.length / 2;
    const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
    for (let j = 0; j < list.length; j += 2) {
      const i = list[j], f = list[j + 1];
      if (score[i] === 0) continue;
      score[i] += 0.35 * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * lens[i]) / avgLen)));
    }
  }
  const scored = [];
  for (const i of touched) {
    // Name-only entries (documents we couldn't read) rank below real content.
    const s = chunks[i].stub ? score[i] * 0.6 : score[i];
    scored.push({ i, s, coverage: base.length ? matched[i] / base.length : 0 });
  }
  scored.sort((a, b2) => b2.s - a.s);
  // At most 3 chunks from one page, so several pages get a chance.
  const perPage = new Map();
  const out = [];
  for (const { i, s, coverage } of scored) {
    const c = chunks[i];
    const n = perPage.get(c.url) || 0;
    if (n >= 3) continue;
    perPage.set(c.url, n + 1);
    out.push({ ...c, score: s, coverage });
    if (out.length >= k) break;
  }
  return out;
}
