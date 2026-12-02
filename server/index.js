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

app.disable("x-powered-by");
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS"));
  }
}));
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    app: "AI AMIR",
    apiVersion: 1,
    services: {
      chat: "provider-not-configured",
      image: "provider-not-configured",
      video: "provider-not-configured"
    }
  });
});

// Provider adapters will be connected here. API keys must remain server-side.
app.post("/api/chat", (req, res) => {
  if (typeof req.body?.message !== "string" || !req.body.message.trim()) {
    return res.status(400).json({ error: "INVALID_MESSAGE", message: "متن پیام خالی است." });
  }
  return res.status(503).json({
    error: "AI_PROVIDER_NOT_CONFIGURED",
    message: "موتور گفت‌وگو هنوز به سرور وصل نشده است."
  });
});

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
