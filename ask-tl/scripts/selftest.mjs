// Offline checks: search quality on sample questions, and the chat flow with
// a stand-in for the Claude API. Run with: npm test
import fs from "node:fs";
import { buildKnowledge, retrieve, answer } from "../lib/chat.mjs";

let data = null;
try { data = JSON.parse(fs.readFileSync(new URL("../data/pages.json", import.meta.url), "utf8")); } catch {
  console.log("No data/pages.json yet (run npm run crawl). Testing with an empty index.");
}
const kb = buildKnowledge(data);
console.log(`Index: ${kb.data.pages.length} pages, ${kb.data.documents.length} documents, ${kb.index.N} chunks, crawled ${kb.data.crawledAt}\n`);

const questions = process.argv.slice(2).length ? process.argv.slice(2) : [
  "What time does school start?",
  "How do I contact my counselor?",
  "How do I sign up for a sport?",
  "Where is the school located?",
  "Who coaches soccer?",
];
for (const q of questions) {
  const hits = retrieve(kb, [{ role: "user", content: q }]);
  console.log(`Q: ${q}`);
  for (const h of hits.slice(0, 3)) console.log(`   ${h.score.toFixed(2)}  ${h.title}  ${h.url}`);
}

// Fake client that records the request and streams a canned reply.
let captured;
const fake = {
  beta: { messages: { stream(params) {
    captured = params;
    const events = [
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "School starts at **8:30 AM**." } },
    ];
    return {
      async *[Symbol.asyncIterator]() { yield* events; },
      finalMessage: async () => ({ stop_reason: "end_turn", content: [] }),
    };
  } } },
};
const out = [];
await answer([{ role: "user", content: "What time does school start?" }], (e) => out.push(e), { kb, client: fake, settings: process.env });
console.log("\nEvents:", JSON.stringify(out));
console.log("Model:", captured.model, "| effort:", captured.output_config.effort, "| tools:", captured.tools?.map((t) => t.name) ?? "none");
console.log("System prompt length:", captured.system[0].text.length, "chars");
const turn = captured.messages.at(-1).content;
console.log("Attached PDFs:", turn.filter((b) => b.type === "document").map((b) => b.source.url));
console.log("User turn preview:\n" + turn.at(-1).text.slice(0, 600));

// Grade-personalized request: only the grade and counselor reach the prompt.
await answer([{ role: "user", content: "When is the PSAT?" }], () => {}, { kb, client: fake, settings: process.env, profile: { grade: 10, counselor: "Mr. Moore" } });
const note = captured.messages.at(-1).content.at(-1).text.split("\n")[0];
console.log("\nProfile note:", note.slice(0, 120) + "…");
if (!/10th grader/.test(note)) { console.error("FAIL: grade note missing"); process.exitCode = 1; }
