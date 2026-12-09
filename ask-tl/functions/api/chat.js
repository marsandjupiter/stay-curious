// Cloudflare Pages Function: /api/chat
//   GET  returns index stats for the page footer
//   POST { messages: [{ role, content }], passcode?,
//          profile?: { grade: 9-12, counselor?: string } } streams the answer
//        back as server-sent events.
// Settings are Cloudflare environment variables (see README).

import data from "../../data/kb.mjs";
import { answer, buildKnowledge } from "../../lib/chat.mjs";

// Built once when the function starts (Cloudflare allows up to 1 second for
// this), so each question only has to run a quick search.
const kb = buildKnowledge(data);

// Best-effort limit per visitor (resets when Cloudflare restarts the function).
const hits = new Map();

export async function onRequestGet({ env }) {
  return Response.json({
    pages: kb.data.pages.length,
    documents: kb.data.documents.length,
    crawledAt: kb.data.crawledAt,
    passcodeRequired: Boolean(env.DEMO_PASSCODE),
  });
}

export async function onRequestPost({ request, env, waitUntil }) {
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  if (env.DEMO_PASSCODE && body.passcode !== env.DEMO_PASSCODE) {
    return Response.json({ error: "passcode" }, { status: 401 });
  }

  const limit = Number(env.RATE_LIMIT_PER_HOUR || 60);
  const ip = request.headers.get("cf-connecting-ip") || "anon";
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (recent.length >= limit) {
    return Response.json({ error: "Too many questions this hour. Please try again later." }, { status: 429 });
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const send = (event) => writer.write(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)).catch(() => {});

  // Answer in the background while the response streams to the browser.
  const work = (async () => {
    send({ type: "status", text: "Looking through the TL website…" });
    try {
      await answer(body.messages, send, { kb, settings: env, profile: body.profile });
    } finally {
      await writer.close().catch(() => {});
    }
  })();
  waitUntil(work);

  return new Response(readable, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache" },
  });
}
