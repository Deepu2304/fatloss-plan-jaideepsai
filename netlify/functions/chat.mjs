import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const json = (statusCode, body, headers = {}) => ({
  statusCode,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  body: JSON.stringify(body),
});

let sharedLimiter;
const limiter = () => sharedLimiter ??= new Ratelimit({
  redis: Redis.fromEnv(),
  limiter: Ratelimit.slidingWindow(8, "1 m"),
  analytics: false,
  prefix: "diet-app:chat",
});

const outputText = (data) => {
  if (typeof data.output_text === "string") return data.output_text.trim();
  return (data.output ?? [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? [])
    .filter((part) => part.type === "output_text")
    .map((part) => part.text)
    .join("\n")
    .trim();
};

export default async (request, context) => {
  const origin = request.headers.get("origin") ?? "";
  const allowedOrigins = [...new Set([
    ...(process.env.ALLOWED_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean),
    "http://localhost", // Capacitor Android WebView origin for the standalone app
  ])];
  const cors = allowedOrigins.includes(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" }
    : { Vary: "Origin" };

  if (!allowedOrigins.length) return json(503, { error: "Chat service is not configured." });
  if (request.method === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };
  if (request.method !== "POST") return json(405, { error: "Method not allowed." }, { Allow: "POST, OPTIONS", ...cors });
  if (!allowedOrigins.includes(origin)) return json(403, { error: "Request origin is not allowed." }, cors);
  if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_MODEL || !process.env.TURNSTILE_SECRET_KEY) {
    return json(503, { error: "Chat service is not configured." }, cors);
  }
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return json(503, { error: "Chat service is not configured." }, cors);
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > 12_000) return json(413, { error: "Message is too large." }, cors);

  let body;
  let rawBody;
  try {
    rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 12_000) return json(413, { error: "Message is too large." }, cors);
    body = JSON.parse(rawBody);
  } catch {
    return json(400, { error: "The request body must be valid JSON." }, cors);
  }

  try {
    const messages = body?.messages;
    const turnstileToken = body?.turnstileToken;
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 8 || typeof turnstileToken !== "string") {
      return json(400, { error: "Send up to eight chat messages and complete the security check." }, cors);
    }
    if (messages.some((message) => !message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string" || !message.content.trim() || message.content.length > 2_000)) {
      return json(400, { error: "One of the chat messages is invalid." }, cors);
    }
    const cleanMessages = messages.map(({ role, content }) => ({ role, content: content.trim() }));
    if (cleanMessages.at(-1).role !== "user") return json(400, { error: "The last message must be from the user." }, cors);

    const ip = context.ip;
    if (!ip) return json(403, { error: "Unable to validate this request." }, cors);
    const rate = await limiter().limit(`ip:${ip}`);
    if (!rate.success) return json(429, { error: "You’re sending messages too quickly. Please wait a minute." }, { ...cors, "Retry-After": "60" });

    const verifyBody = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: turnstileToken, remoteip: ip });
    const verify = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: verifyBody,
      signal: AbortSignal.timeout(8_000),
    });
    const verification = verify.ok ? await verify.json() : null;
    const allowedHostnames = allowedOrigins.map((value) => { try { return new URL(value).hostname; } catch { return ""; } });
    if (!verification?.success || !allowedHostnames.includes(verification.hostname)) return json(403, { error: "Security check failed. Please retry." }, cors);

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL,
        instructions: "You are NutriBot, a general food-planning assistant. Give practical, cautious nutrition information and respect the user's stated food exclusions. Do not diagnose or treat gastritis or any medical condition, promise that foods heal or neutralize acid, or present a calorie/protein target as medical advice. Encourage a registered dietitian or clinician for individualized medical questions, allergies, pregnancy, medication interactions, severe symptoms, or persistent pain. For emergencies, tell the user to contact local emergency services. Keep answers concise.",
        input: cleanMessages,
        max_output_tokens: 450,
        store: false,
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      // Do not return provider response bodies, which may expose operational details.
      return json(502, { error: "NutriBot is temporarily unavailable. Please try again." }, cors);
    }
    const answer = outputText(await response.json());
    if (!answer) return json(502, { error: "NutriBot returned an empty reply. Please try again." }, cors);
    return json(200, { answer }, cors);
  } catch {
    return json(502, { error: "NutriBot is temporarily unavailable. Please try again." }, cors);
  }
};
