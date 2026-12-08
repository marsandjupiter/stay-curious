// Crawls the Terra Linda High School website and writes data/pages.json,
// the knowledge base the chatbot answers from.
//
//   npm run crawl              crawl now
//   npm run build              crawl, but keep the existing file if the
//                              crawl fails (used by the Cloudflare build)
//
// Settings (environment variables, all optional):
//   SITE_URL     default https://terralinda.srcs.org/
//   MAX_PAGES    default 600
//   CONCURRENCY  default 4

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";
import { extractText, getDocumentProxy } from "unpdf";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "pages.json");
const SITE = new URL(process.env.SITE_URL || "https://terralinda.srcs.org/");
const MAX_PAGES = Number(process.env.MAX_PAGES || 600);
const CONCURRENCY = Number(process.env.CONCURRENCY || 4);
const MAX_DOCS = Number(process.env.MAX_DOCS || 300);
const KEEP_ON_FAIL = process.argv.includes("--if-stale");
const UA = "AskTL-SiteIndexer/1.0 (school website Q&A demo)";

const DOC_EXT = /\.(pdf|docx?|xlsx?|pptx?)(\?|$)/i;
const GOOGLE_DOC = /^https:\/\/(docs|drive)\.google\.com\/(document|spreadsheets|presentation|file|open)/i;
const isDocLink = (u) => DOC_EXT.test(u) || GOOGLE_DOC.test(u);
const SKIP = [
  /pageID=login/i, /\/login/i, /logout/i, /\/search(\?|$)/i, /accessibility=enabled/i,
  /\.(jpe?g|png|gif|svg|webp|ico|css|js|zip|mp4|mp3|mov)(\?|$)/i, /^mailto:/i, /^tel:/i,
];

function normalize(href, base) {
  let u;
  try { u = new URL(href, base); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  u.hash = "";
  if (u.hostname === SITE.hostname) u.protocol = SITE.protocol;
  u.searchParams.delete("accessibility");
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
  return u.toString();
}

const isSameSite = (u) => new URL(u).hostname === SITE.hostname;

async function get(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": UA, accept: "text/html,*/*" },
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
      });
      const type = res.headers.get("content-type") || "";
      if (!res.ok) return { status: res.status };
      if (!type.includes("html")) return { status: res.status, type, finalUrl: res.url };
      return { status: res.status, type, finalUrl: res.url, html: await res.text() };
    } catch (e) {
      if (attempt === 2) return { error: String(e) };
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
}

// Turns a page into readable text, keeping headings, list items and links
// (as Markdown) so the chatbot can point people at documents and forms.
function extract(html, url) {
  const $ = cheerio.load(html);
  const title =
    ($("h1").first().text() || $("title").text() || "").replace(/\s+/g, " ").trim()
      .replace(/\s*[|\-–]\s*Terra Linda High School\s*$/i, "") || url;

  // Links anywhere on the page feed the crawl queue (nav menus included).
  const links = [];
  $("a[href]").each((_, a) => {
    const n = normalize($(a).attr("href"), url);
    if (n) links.push(n);
  });

  // Embedded Google Docs/Sheets/PDFs become links so their text gets indexed.
  $("iframe[src], embed[src], object[data]").each((_, f) => {
    const el = $(f);
    const src = normalize(el.attr("src") || el.attr("data"), url);
    if (src && isDocLink(src)) el.replaceWith(`<p><a href="${src}">${el.attr("title") || "Embedded document"}</a></p>`);
  });
  $("script, style, noscript, svg, iframe, form, header, nav, footer, [role=navigation], [aria-hidden=true]").remove();
  let root = $("main, [role=main], #main-content, #content, .page-content, .content-area").first();
  if (!root.length || root.text().trim().length < 50) root = $("body");

  root.find("a[href]").each((_, a) => {
    const el = $(a);
    const text = el.text().replace(/\s+/g, " ").trim();
    const href = normalize(el.attr("href"), url);
    if (text && href && !/^javascript/i.test(href)) el.replaceWith(` [${text}](${href}) `);
  });
  root.find("h1,h2,h3,h4,h5,h6").each((_, h) => {
    const el = $(h);
    el.replaceWith(`\n\n## ${el.text().replace(/\s+/g, " ").trim()}\n\n`);
  });
  root.find("li").each((_, li) => { $(li).prepend("\n- "); });
  root.find("tr").each((_, tr) => { $(tr).append("\n"); });
  root.find("td, th").each((_, td) => { $(td).append(" | "); });
  root.find("p, div, br, section, article, table, ul, ol").each((_, el) => { $(el).append("\n"); });

  const text = root.text()
    .replace(/[ \t ]+/g, " ")
    .split("\n").map((l) => l.trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { title, text, links };
}

async function crawl() {
  const seeds = [SITE.toString(), new URL("/site_map", SITE).toString()];
  const queue = [...seeds];
  const seen = new Set(queue);
  const pages = [];
  const documents = new Map(); // url -> link text
  let failures = 0;

  let inFlight = 0;
  async function worker() {
    while (pages.length < MAX_PAGES && (queue.length || inFlight)) {
      if (!queue.length) { await new Promise((res) => setTimeout(res, 100)); continue; }
      const url = queue.shift();
      inFlight++;
      try { await visit(url); } finally { inFlight--; }
    }
  }
  async function visit(url) {
    {
      const r = await get(url);
      if (!r || r.error || !r.html) {
        if (!r || r.error || r.status >= 400) failures++;
        return;
      }
      const finalUrl = normalize(r.finalUrl || url, url);
      if (!isSameSite(finalUrl)) return;
      const { title, text, links } = extract(r.html, finalUrl);
      pages.push({ url: finalUrl, title, text });
      process.stdout.write(`\r  ${pages.length} pages, ${queue.length} queued   `);
      for (const l of links) {
        if (seen.has(l) || SKIP.some((re) => re.test(l))) continue;
        seen.add(l);
        if (isDocLink(l)) continue; // collected from page text below
        if (isSameSite(l)) queue.push(l);
      }
      await new Promise((res) => setTimeout(res, 150));
    }
  }
  console.log(`Crawling ${SITE} (max ${MAX_PAGES} pages)…`);
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log("");

  // Drop duplicate pages (same page under two URLs).
  const byText = new Map();
  for (const p of pages) {
    const key = p.title + "\n" + p.text.slice(0, 2000);
    const prev = byText.get(key);
    if (!prev || p.url.length < prev.url.length) byText.set(key, p);
  }
  let unique = [...byText.values()];

  // Remove boilerplate lines that repeat on most pages (menus, footers).
  const lineCount = new Map();
  for (const p of unique) for (const l of new Set(p.text.split("\n"))) if (l) lineCount.set(l, (lineCount.get(l) || 0) + 1);
  const limit = Math.max(5, unique.length * 0.3);
  for (const p of unique) {
    p.text = p.text.split("\n").filter((l) => !l || (lineCount.get(l) || 0) < limit || l.startsWith("## ")).join("\n")
      .replace(/\n{3,}/g, "\n\n").trim();
  }

  // Collect linked documents (PDFs etc.) so they can be cited too.
  for (const p of unique) {
    for (const m of p.text.matchAll(/\[([^\]]{2,200})\]\((https?:[^)\s]+)\)/g)) {
      if (isDocLink(m[2]) && !documents.has(m[2])) {
        const title = /^embedded document$/i.test(m[1]) ? `Document on "${p.title}"` : m[1];
        documents.set(m[2], { title, foundOn: p.url, foundOnTitle: p.title });
      }
    }
  }
  unique.sort((a, b) => a.url.localeCompare(b.url));
  return { pages: unique, documents, failures };
}

// ---------- documents (PDFs, Google Docs/Sheets/Slides) ----------

// Where to download a readable copy of a Google file. Only works for files
// shared publicly ("anyone with the link").
function downloadUrl(url) {
  // "Published to the web" files: /d/e/2PACX…/pub or /pubhtml
  if (/docs\.google\.com\/spreadsheets\/d\/e\//.test(url)) return { url: url.replace(/\/pub(html)?([?#].*)?$/, "/pub?output=csv"), kind: "Google Sheet" };
  if (/docs\.google\.com\/(document|presentation)\/d\/e\//.test(url)) return { url, kind: "Google Doc", html: true };
  const id = (url.match(/\/d\/([\w-]{20,})/) || url.match(/[?&]id=([\w-]{20,})/) || [])[1];
  if (/docs\.google\.com\/document/.test(url) && id) return { url: `https://docs.google.com/document/d/${id}/export?format=txt`, kind: "Google Doc" };
  if (/docs\.google\.com\/spreadsheets/.test(url) && id) {
    const gid = (url.match(/[#&?]gid=(\d+)/) || [])[1];
    return { url: `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ""}`, kind: "Google Sheet" };
  }
  if (/docs\.google\.com\/presentation/.test(url) && id) return { url: `https://docs.google.com/presentation/d/${id}/export/txt`, kind: "Google Slides" };
  if (/drive\.google\.com/.test(url) && id) return { url: `https://drive.google.com/uc?export=download&id=${id}`, kind: "file" };
  return { url, kind: "file" };
}

async function readDocument(link) {
  const { url, kind, html } = downloadUrl(link);
  const res = await fetch(url, {
    headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(30000),
  }).catch((e) => ({ ok: false, error: e }));
  if (!res.ok) return { error: res.status || String(res.error) };
  const type = res.headers.get("content-type") || "";
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > 20e6) return { error: "too large" };
  const isPdf = buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46; // %PDF
  if (isPdf) {
    try {
      const pdf = await getDocumentProxy(buf);
      const { totalPages, text } = await extractText(pdf, { mergePages: true });
      const clean = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
      // A PDF made from a scan or image has no text layer; the chat function
      // hands those to Claude to read directly when they're relevant.
      return { kind: "PDF", pages: totalPages, text: clean, scanned: clean.length < 80 * totalPages, pdfUrl: res.url };
    } catch (e) {
      return { error: `unreadable PDF (${e.message})` };
    }
  }
  if (html && type.includes("html")) {
    const $ = cheerio.load(new TextDecoder().decode(buf));
    $("script, style, #header, #footer").remove();
    $("p, div, li, tr, h1, h2, h3, br").append("\n");
    return { kind, text: $("body").text().replace(/[ \t\u00a0]+/g, " ").replace(/\n\s*\n+/g, "\n").trim() };
  }
  if (kind !== "file" && !type.includes("html")) {
    return { kind, text: new TextDecoder().decode(buf).replace(/\r/g, "").replace(/,{2,}/g, ",").replace(/\n{3,}/g, "\n\n").trim() };
  }
  // Word/Excel/PowerPoint files and private Google files (sign-in page) are
  // listed by name only.
  return { error: type.includes("html") ? "not public" : `unsupported type ${type}` };
}

async function readDocuments(documents) {
  const list = [...documents].slice(0, MAX_DOCS);
  console.log(`Reading ${list.length} linked documents…`);
  let done = 0, withText = 0, scanned = 0;
  const queue = [...list];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length) {
      const [url, d] = queue.shift();
      const r = await readDocument(url).catch((e) => ({ error: String(e) }));
      if (r.error) d.note = String(r.error);
      else {
        d.kind = r.kind;
        if (r.pages) d.pages = r.pages;
        if (r.text) { d.text = r.text.slice(0, 40000); withText++; }
        if (r.scanned) { d.scanned = true; d.pdfUrl = r.pdfUrl; scanned++; }
      }
      process.stdout.write(`\r  ${++done}/${list.length} documents   `);
    }
  }));
  console.log(`\n  ${withText} with readable text, ${scanned} scanned PDFs (read by Claude on demand), ${list.length - withText - scanned} listed by name only.`);
}

const started = Date.now();
try {
  const { pages, documents, failures } = await crawl();
  if (pages.length < 5) throw new Error(`only ${pages.length} pages could be read (${failures} failed requests)`);
  await readDocuments(documents);
  const data = {
    site: SITE.toString(),
    crawledAt: new Date().toISOString(),
    pages,
    documents: [...documents].map(([url, d]) => ({ url, ...d })),
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(data));
  const kb = Math.round(fs.statSync(OUT).size / 1024);
  console.log(`Saved ${pages.length} pages and ${data.documents.length} document links to data/pages.json (${kb} KB) in ${Math.round((Date.now() - started) / 1000)}s.`);
} catch (e) {
  if (KEEP_ON_FAIL && fs.existsSync(OUT)) {
    console.warn(`Crawl failed (${e.message}). Keeping the existing data/pages.json.`);
  } else if (KEEP_ON_FAIL) {
    console.warn(`Crawl failed (${e.message}). Writing an empty index: the chatbot will search the live site instead.`);
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify({ site: SITE.toString(), crawledAt: null, pages: [], documents: [] }));
  } else {
    console.error(`Crawl failed: ${e.message}`);
    process.exit(1);
  }
}
