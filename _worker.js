// ReportForge AI — Cloudflare Pages advanced-mode worker.
// Static site via env.ASSETS; AI via Workers AI binding `AI`
// (free daily allocation, no API key anywhere).
const MODELS = [
  { id: "@cf/google/gemma-4-26b-a4b-it", thinkingOff: true },
  { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", thinkingOff: false },
];

// Report is generated in two parallel halves (A: title/summary/findings/details,
// B: pros/cons/risks/recommendations/steps/final) to roughly halve latency.
const DEPTHS = {
  quick:    { label: "Quick",    tokensA: 800,  tokensB: 700,
              guideA: "summary 2-3 sentences, 4 key findings (1 sentence each), 2 detail paragraphs",
              guideB: "3 pros, 3 cons, 3 risks, 3 recommendations, 3 next steps, final summary 2 sentences. Each list item 1 sentence." },
  standard: { label: "Standard", tokensA: 1200, tokensB: 1000,
              guideA: "summary 3-4 sentences, 5-6 key findings (1-2 sentences each), 3 detail paragraphs",
              guideB: "4 pros, 4 cons, 4 risks, 4 recommendations, 4-5 next steps, final summary 2-3 sentences. Each list item 1-2 sentences." },
  deep:     { label: "Deep",     tokensA: 1900, tokensB: 1600,
              guideA: "summary 4-6 sentences, 7-8 key findings (2 sentences each), 4-5 detail paragraphs with concrete examples",
              guideB: "5 pros, 5 cons, 5 risks, 5 recommendations, 6 next steps, final summary 3-4 sentences. Each list item 2 sentences." },
};

// Simple per-IP throttle (isolate-local; combined with input caps and the
// free daily AI allocation this keeps abuse from draining the quota).
const hits = new Map(); // ip -> [timestamps]
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 8;

function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (arr.length >= MAX_PER_WINDOW) { hits.set(ip, arr); return true; }
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return false;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function cleanStr(v, max) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
function cleanArr(v, maxItems, maxLen) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => cleanStr(String(x ?? ""), maxLen)).filter(Boolean).slice(0, maxItems);
}

function parsePart(text) {
  if (!text) return null;
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = t.indexOf("{"), end = t.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(t.slice(start, end + 1)); } catch { return null; }
}

async function runModel(env, system, user, maxTokens) {
  let lastErr = "";
  for (const model of MODELS) {
    try {
      const input = {
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        max_tokens: maxTokens, temperature: 0.45,
      };
      if (model.thinkingOff) input.chat_template_kwargs = { enable_thinking: false };
      const r = await env.AI.run(model.id, input);
      const msg = r && r.choices && r.choices[0] && r.choices[0].message;
      const part = parsePart((msg && msg.content) || r.response || "");
      if (part) return { part, model: model.id.replace("@cf/", "") };
      lastErr = "unparseable";
    } catch (e) {
      lastErr = String((e && e.message) || e);
      if (/429|quota|neuron|allocation|capacity|3040/i.test(lastErr)) {
        const err = new Error("quota"); err.code = "quota"; throw err;
      }
    }
  }
  throw new Error(lastErr || "generation failed");
}

async function handleReport(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!env.AI || typeof env.AI.run !== "function") {
    return json({ error: "AI service is not configured yet. Please try again later." }, 503);
  }
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (rateLimited(ip)) {
    return json({ error: "Too many reports in a short time. Please wait a few minutes and try again." }, 429);
  }
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid request." }, 400); }

  const topic = cleanStr(body.topic, 200);
  const focus = cleanStr(body.focus, 200);
  const lang = ["bn", "en"].includes(body.lang) ? body.lang
    : (/[\u0980-\u09FF]/.test(topic) ? "bn" : "en");
  const depth = DEPTHS[body.depth] ? body.depth : "standard";
  if (topic.length < 3) return json({ error: "Please enter a topic (at least 3 characters)." }, 400);

  const langName = lang === "bn" ? "Bangla (Bengali script)" : "English";
  const system =
    "You are ReportForge AI, a careful research-report writer. " +
    "You write from your own knowledge only — you do NOT browse the web, so never invent citations, URLs, " +
    "source names, statistics you are unsure of, or current-date claims. If something is uncertain or fast-changing, say so plainly. " +
    "Be specific, practical and balanced. Reply with ONLY a valid JSON object, no markdown fences, no commentary.";
  const base =
    `Write part of a structured research report in ${langName}.\nTopic: ${topic}\n` +
    (focus ? `Focus / audience: ${focus}\n` : "") +
    `Depth: ${DEPTHS[depth].label}. Every text value must be in ${langName}.\n`;
  const userA = base + `Include: ${DEPTHS[depth].guideA}, plus 4-6 keywords.\n` +
    `Return exactly this JSON shape:\n` +
    `{"title":"short report title","summary":"executive summary","keyFindings":["..."],` +
    `"details":["paragraph explaining how it works / background / important detail"],"keywords":["..."]}`;
  const userB = base + `Include: ${DEPTHS[depth].guideB}\n` +
    `Return exactly this JSON shape:\n` +
    `{"pros":["..."],"cons":["..."],"risks":["risks and limitations"],` +
    `"recommendations":["..."],"nextSteps":["actionable step"],"finalSummary":"closing summary"}`;

  try {
    const [a, b] = await Promise.all([
      runModel(env, system, userA, DEPTHS[depth].tokensA),
      runModel(env, system, userB, DEPTHS[depth].tokensB),
    ]);
    const report = {
      title: cleanStr(a.part.title, 200),
      summary: cleanStr(a.part.summary, 4000),
      keyFindings: cleanArr(a.part.keyFindings, 10, 700),
      details: cleanArr(a.part.details, 8, 3000),
      pros: cleanArr(b.part.pros, 8, 700),
      cons: cleanArr(b.part.cons, 8, 700),
      risks: cleanArr(b.part.risks, 8, 700),
      recommendations: cleanArr(b.part.recommendations, 8, 700),
      nextSteps: cleanArr(b.part.nextSteps, 10, 700),
      finalSummary: cleanStr(b.part.finalSummary, 3000),
      keywords: cleanArr(a.part.keywords, 8, 60),
    };
    if (!report.summary || report.keyFindings.length < 2 || !report.finalSummary) {
      return json({ error: "The AI could not finish this report. Please try again — a shorter or clearer topic often helps." }, 502);
    }
    return json({
      ok: true, topic, focus, lang, depth, model: a.model,
      generatedAt: new Date().toISOString(), report,
    });
  } catch (e) {
    if (e && e.code === "quota") {
      return json({
        error: "Today's free AI quota is used up. It resets at 00:00 UTC — please come back after that. Your topic is saved in the form.",
        code: "quota",
      }, 503);
    }
    return json({ error: "The AI could not finish this report. Please try again — a shorter or clearer topic often helps." }, 502);
  }
}

const SECURITY_HEADERS = {
  "content-security-policy": "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; worker-src 'self' blob:; manifest-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src 'self' blob:",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/report") return handleReport(request, env);
    if (url.pathname === "/api/health") {
      return json({ ok: true, ai: !!(env.AI && env.AI.run), service: "ReportForge AI" });
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);

    let res = await env.ASSETS.fetch(request);
    if (res.status === 404 && request.method === "GET" && !/\.[a-z0-9]+$/i.test(url.pathname)) {
      res = await env.ASSETS.fetch(new Request(new URL("/index.html", url), request));
    }
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
    if (url.pathname === "/" || url.pathname.endsWith(".html")) {
      headers.set("cache-control", "no-cache");
    } else if (/\.(css|js|png|webmanifest)$/.test(url.pathname)) {
      headers.set("cache-control", "public, max-age=3600");
    }
    return new Response(res.body, { status: res.status, headers });
  },
};
