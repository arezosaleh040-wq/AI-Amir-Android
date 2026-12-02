import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const port = Number(process.env.PORT || 3000);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

app.disable("x-powered-by");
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
app.post("/api/chat", (_req, res) => {
  res.status(503).json({
    error: "AI_PROVIDER_NOT_CONFIGURED",
    message: "موتور گفت‌وگو هنوز به سرور وصل نشده است."
  });
});

app.post("/api/media/image", (_req, res) => {
  res.status(503).json({
    error: "IMAGE_PROVIDER_NOT_CONFIGURED",
    message: "سرویس ساخت تصویر هنوز فعال نشده است."
  });
});

app.post("/api/media/video", (_req, res) => {
  res.status(503).json({
    error: "VIDEO_PROVIDER_NOT_CONFIGURED",
    message: "سرویس ساخت ویدئو هنوز فعال نشده است."
  });
});

if (process.env.NODE_ENV === "production") {
  const distPath = path.join(projectRoot, "dist");
  app.use(express.static(distPath));
  app.get("*", (_req, res) => res.sendFile(path.join(distPath, "index.html")));
}

app.listen(port, "0.0.0.0", () => {
  console.log(`AI AMIR server listening on port ${port}`);
});
