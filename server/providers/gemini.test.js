import test from "node:test";
import assert from "node:assert/strict";
import { generateGeminiReply } from "./gemini.js";
import { createRateLimiter } from "../middleware/rate-limit.js";

test("Gemini adapter sends recent chat history and returns the model reply", async () => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({
      modelVersion: "gemini-3.8-flash",
      candidates: [{ content: { parts: [{ text: "سلام، پاسخ آزمایشی." }] } }],
      usageMetadata: { totalTokenCount: 22 }
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const result = await generateGeminiReply({
      apiKey: "test-key",
      model: "gemini-3.8-flash",
      message: "سلام",
      history: [{ role: "user", text: "سلام" }],
      maxChars: 12000
    });
    assert.equal(result.reply, "سلام، پاسخ آزمایشی.");
    assert.equal(result.model, "gemini-3.8-flash");
    assert.match(captured.url, /gemini-3\.8-flash:generateContent/);
    assert.equal(captured.options.headers["x-goog-api-key"], "test-key");
    const body = JSON.parse(captured.options.body);
    assert.equal(body.contents.at(-1).parts[0].text, "سلام");
    assert.match(body.systemInstruction.parts[0].text, /AI AMIR/);
    assert.equal(body.generationConfig.maxOutputTokens, 768);
    assert.equal(body.generationConfig.temperature, 0.5);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Gemini adapter exposes a provider retry delay on quota errors", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: {
      status: "RESOURCE_EXHAUSTED",
      details: [{
        "@type": "type.googleapis.com/google.rpc.RetryInfo",
        retryDelay: "37s"
      }]
    }
  }), { status: 429, headers: { "Content-Type": "application/json" } });

  try {
    await assert.rejects(
      () => generateGeminiReply({
        apiKey: "test-key",
        model: "gemini-3.8-flash",
        message: "سلام"
      }),
      (error) => error.status === 429 && error.retryAfterSeconds === 37
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("chat rate limiter blocks requests above the configured limit", () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 1 });
  const makeResponse = () => ({
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  });
  const req = { ip: "test-client", socket: { remoteAddress: "127.0.0.1" } };

  let nextCalls = 0;
  const first = makeResponse();
  limiter(req, first, () => { nextCalls += 1; });
  assert.equal(nextCalls, 1);
  assert.equal(first.headers["X-RateLimit-Remaining"], "0");

  const second = makeResponse();
  limiter(req, second, () => { nextCalls += 1; });
  assert.equal(nextCalls, 1);
  assert.equal(second.statusCode, 429);
  assert.equal(second.body.error, "APP_RATE_LIMIT");
});
