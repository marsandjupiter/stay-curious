// Small BM25 keyword search over page chunks. No dependencies, so it runs
// the same way in the crawler, the Netlify Function and the self-test.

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

export function buildIndex(chunks) {
  const docs = chunks.map((c) => {
    // Titles and section names count three times: they are the best signal.
    const head = `${c.title} ${c.section}`;
    const toks = tokenize(`${head} ${head} ${head} ${c.text}`);
    const tf = new Map();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    return { tf, len: toks.length };
  });
  const df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  const avgLen = docs.reduce((s, d) => s + d.len, 0) / Math.max(docs.length, 1);
  return { chunks, docs, df, avgLen, N: docs.length };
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

export function search(index, query, k = 8) {
  const { chunks, docs, df, avgLen, N } = index;
  const { base, all } = expandQuery(query);
  const q = all;
  if (!q.length || !N) return [];
  const k1 = 1.4, b = 0.75;
  const scored = [];
  for (let i = 0; i < N; i++) {
    const d = docs[i];
    let s = 0, matched = 0;
    for (const t of q) {
      const f = d.tf.get(t);
      if (!f) continue;
      const w = base.includes(t) ? 1 : 0.5; // synonyms count half
      if (w === 1) matched++;
      const idf = Math.log(1 + (N - df.get(t) + 0.5) / (df.get(t) + 0.5));
      s += w * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / avgLen)));
    }
    // Name-only entries (documents we couldn't read) rank below real content.
    if (chunks[i].stub) s *= 0.6;
    if (s > 0) scored.push({ i, s, coverage: base.length ? matched / base.length : 0 });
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
