import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const port = Number(process.env.PORT || 3000);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const textModel = process.env.AI_TEXT_MODEL || "gemini-3.5-flash";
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
    ok: true,
    app: "AI AMIR",
    apiVersion: 1,
    services: {
      chat: process.env.GEMINI_API_KEY ? "configured" : "needs-server-api-key",
      image: "provider-not-configured",
      video: "provider-not-configured"
    }
  });
});

app.post("/api/chat", async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message) {
    return res.status(400).json({ error: "INVALID_MESSAGE", message: "متن پیام خالی است." });
  }
  if (message.length > maxMessageChars) {
    return res.status(413).json({
      error: "MESSAGE_TOO_LONG",
      message: "پیام خیلی طولانی است؛ لطفاً آن را کوتاه‌تر کن."
    });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: "AI_PROVIDER_NOT_CONFIGURED",
      message: "کلید موتور هوش مصنوعی هنوز در تنظیمات امن سرور قرار نگرفته است."
    });
  }

  const suppliedHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const history = suppliedHistory
    .filter((item) =>
      item &&
      (item.role === "user" || item.role === "assistant") &&
      typeof item.text === "string" &&
      item.text.trim()
    )
    .slice(-16)
    .map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.text.slice(0, maxMessageChars) }]
    }));

  if (!history.length || history[history.length - 1].role !== "user") {
    history.push({ role: "user", parts: [{ text: message }] });
  }

  try {
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(textModel)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          contents: history,
          generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
        }),
        signal: AbortSignal.timeout(45000)
      }
    );

    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("Gemini API request failed:", upstream.status, payload?.error?.status || "");
      return res.status(upstream.status === 429 ? 429 : 502).json({
        error: upstream.status === 429 ? "PROVIDER_QUOTA_REACHED" : "AI_PROVIDER_ERROR",
        message: upstream.status === 429
          ? "سهمیهٔ فعلی هوش مصنوعی پر شده است؛ بعداً دوباره امتحان کن."
          : "ارتباط با موتور هوش مصنوعی ناموفق بود. تنظیمات سرور را بررسی کن."
      });
    }

    const reply = (payload.candidates?.[0]?.content?.parts || [])
      .map((part) => typeof part.text === "string" ? part.text : "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(502).json({
        error: "EMPTY_AI_RESPONSE",
        message: "این بار پاسخی دریافت نشد؛ دوباره امتحان کن."
      });
    }
    return res.json({ reply, model: textModel });
  } catch (error) {
    console.error("AI request error:", error?.name || "UnknownError");
    return res.status(502).json({
      error: "AI_CONNECTION_FAILED",
      message: "اتصال به موتور هوش مصنوعی برقرار نشد؛ اتصال اینترنت سرور را بررسی کن."
    });
  }
});

// Image and video provider adapters will be added separately.
// No mock images or videos are returned from these endpoints.
app.post("/api/media/image", (req, res) => {
  if (typeof req.body?.prompt !== "string" || !req.body.prompt.trim()) {
    return res.status(400).json({ error: "INVALID_PROMPT", message: "توضیح تصویر خالی است." });
  }
  return res.status(503).json({
    error: "IMAGE_PROVIDER_NOT_CONFIGURED",
    message: "سرویس ساخت تصویر هنوز فعال نشده است."
  });
});

app.post("/api/media/video", (req, res) => {
  if (typeof req.body?.prompt !== "string" || !req.body.prompt.trim()) {
    return res.status(400).json({ error: "INVALID_PROMPT", message: "توضیح ویدئو خالی است." });
  }
  return res.status(503).json({
    error: "VIDEO_PROVIDER_NOT_CONFIGURED",
    message: "سرویس ساخت ویدئو هنوز فعال نشده است."
  });
});

if (process.env.NODE_ENV === "production") {
  const distPath = path.join(projectRoot, "dist");
  app.use(express.static(distPath));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(distPath, "index.html")));
}

app.listen(port, "0.0.0.0", () => {
  console.log(`AI AMIR server listening on port ${port}`);
});
