import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateReply, openReplyStream } from "./providers/index.js";
import { createRateLimiter } from "./middleware/rate-limit.js";

const app = express();
const port = Number(process.env.PORT || 3000);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const allowedOrigins = (process.env.CORS_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean);
const textModel = process.env.AI_TEXT_MODEL || "gemini-3.8-flash";
const maxMessageChars = Number(process.env.MAX_MESSAGE_CHARS || 12000);

app.disable("x-powered-by");
if (allowedOrigins.length) {
  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Origin is not allowed by CORS"));
    }
  }));
}
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true, app: "AI AMIR", apiVersion: 1,
    provider: process.env.AI_PROVIDER || "gemini", model: textModel,
    services: {
      chat: process.env.GEMINI_API_KEY ? "configured" : "needs-server-api-key",
      webSearch: "not-configured", image: "provider-not-configured", video: "provider-not-configured"
    }
  });
});

function validateChat(req, res) {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message) {
    res.status(400).json({ error: "INVALID_MESSAGE", message: "متن پیام خالی است." });
    return null;
  }
  if (message.length > maxMessageChars) {
    res.status(413).json({ error: "MESSAGE_TOO_LONG", message: "پیام خیلی طولانی است؛ لطفاً آن را کوتاه‌تر کن." });
    return null;
  }
  if (!process.env.GEMINI_API_KEY && (process.env.AI_PROVIDER || "gemini") === "gemini") {
    res.status(503).json({ error: "AI_PROVIDER_NOT_CONFIGURED", message: "برای فعال‌شدن چت، کلید API باید در تنظیمات امن سرور قرار بگیرد." });
    return null;
  }
  return message;
}

function sendChatError(res, error) {
  const status = Number(error.status) || 502;
  if (status === 429) {
    const retryAfterSeconds = Number(error.retryAfterSeconds) || null;
    return res.status(429).json({
      error: "PROVIDER_QUOTA_REACHED", retryAfterSeconds,
      message: retryAfterSeconds
        ? `سهمیهٔ موقت پر شده؛ حدود ${retryAfterSeconds} ثانیه بعد دوباره امتحان کن.`
        : "سهمیهٔ سرویس هوش مصنوعی پر شده است؛ بعداً دوباره امتحان کن."
    });
  }
  if (status === 503) {
    return res.status(503).json({ error: "AI_PROVIDER_NOT_CONFIGURED", message: error.message || "موتور هوش مصنوعی هنوز پیکربندی نشده است." });
  }
  console.error("AI provider error:", error?.providerStatus || error?.name || "UnknownError");
  return res.status(502).json({ error: "AI_PROVIDER_ERROR", message: "پاسخ‌گویی هوش مصنوعی موقتاً با مشکل روبه‌رو شد؛ کمی بعد دوباره امتحان کن." });
}

app.post("/api/chat", createRateLimiter({ windowMs: 60_000, max: 12 }), async (req, res) => {
  const message = validateChat(req, res);
  if (!message) return;
  try {
    const result = await generateReply({ message, history: req.body?.history, profile: req.body?.profile, maxChars: maxMessageChars });
    return res.json(result);
  } catch (error) {
    return sendChatError(res, error);
  }
});

app.post("/api/chat/stream", createRateLimiter({ windowMs: 60_000, max: 12 }), async (req, res) => {
  const message = validateChat(req, res);
  if (!message) return;
  try {
    // Open upstream first so quota/configuration errors can still use normal HTTP status codes.
    const chunks = await openReplyStream({ message, history: req.body?.history, profile: req.body?.profile, maxChars: maxMessageChars });
    res.status(200);
    res.set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.flushHeaders?.();
    for await (const text of chunks) {
      if (res.destroyed) break;
      res.write(`data: ${JSON.stringify({ text })}\n\n`);
    }
    if (!res.destroyed) res.end();
  } catch (error) {
    if (res.headersSent) {
      if (!res.destroyed) {
        res.write(`event: error\ndata: ${JSON.stringify({ message: "پاسخ در میانهٔ راه قطع شد؛ دوباره امتحان کن." })}\n\n`);
        res.end();
      }
      return;
    }
    return sendChatError(res, error);
  }
});

// Media endpoints stay disabled until a genuinely free provider is verified.
app.post("/api/media/image", (req, res) => {
  if (typeof req.body?.prompt !== "string" || !req.body.prompt.trim()) {
    return res.status(400).json({ error: "INVALID_PROMPT", message: "توضیح تصویر خالی است." });
  }
  return res.status(503).json({ error: "IMAGE_PROVIDER_NOT_CONFIGURED", message: "هنوز سرویس رایگان و قابل اتکایی برای ساخت تصویر انتخاب نشده است." });
});
app.post("/api/media/video", (req, res) => {
  if (typeof req.body?.prompt !== "string" || !req.body.prompt.trim()) {
    return res.status(400).json({ error: "INVALID_PROMPT", message: "توضیح ویدئو خالی است." });
  }
  return res.status(503).json({ error: "VIDEO_PROVIDER_NOT_CONFIGURED", message: "هنوز سرویس رایگان و قابل اتکایی برای ساخت ویدئو انتخاب نشده است." });
});

if (process.env.NODE_ENV === "production") {
  const distPath = path.join(projectRoot, "dist");
  app.use(express.static(distPath));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(distPath, "index.html")));
}
app.listen(port, "0.0.0.0", () => console.log(`AI AMIR server listening on port ${port}`));
