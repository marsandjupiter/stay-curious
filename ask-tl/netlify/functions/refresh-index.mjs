// Optional scheduled function: rebuilds the site every night so the chatbot
// picks up changes to the school website. It only runs if you set the
// BUILD_HOOK_URL environment variable (Netlify > Site configuration >
// Build & deploy > Build hooks).

export default async () => {
  const hook = process.env.BUILD_HOOK_URL;
  if (!hook) return new Response("BUILD_HOOK_URL not set; skipping.");
  const res = await fetch(hook, { method: "POST" });
  return new Response(`Triggered rebuild: ${res.status}`);
};

// 10:00 UTC = 2–3 AM Pacific.
export const config = { schedule: "0 10 * * *" };
