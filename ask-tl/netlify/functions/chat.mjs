// Netlify Function: POST /api/chat
// Body: { messages: [{ role: "user" | "assistant", content: string }], passcode?: string }
// Streams the answer back as server-sent events.

import { answer, loadKnowledge } from "../../lib/chat.mjs";

// Best-effort limit per visitor (resets when the function goes cold).
const hits = new Map();
const LIMIT_PER_HOUR = Number(process.env.RATE_LIMIT_PER_HOUR || 60);

export default async (req, context) => {
  if (req.method === "GET") {
    const kb = loadKnowledge();
    return Response.json({
      pages: kb.data.pages.length,
      documents: kb.data.documents.length,
      crawledAt: kb.data.crawledAt,
      passcodeRequired: Boolean(process.env.DEMO_PASSCODE),
    });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  if (process.env.DEMO_PASSCODE && body.passcode !== process.env.DEMO_PASSCODE) {
    return Response.json({ error: "passcode" }, { status: 401 });
  }

  const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "anon";
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (recent.length >= LIMIT_PER_HOUR) {
    return Response.json({ error: "Too many questions this hour. Please try again later." }, { status: 429 });
  }
  recent.push(now);
  hits.set(ip, recent);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      send({ type: "status", text: "Looking through the TL website…" });
      await answer(body.messages, send);
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache" },
  });
};

export const config = { path: "/api/chat" };
