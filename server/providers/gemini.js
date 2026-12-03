const API_ROOT = "https://generativelanguage.googleapis.com/v1beta";

function normalizeHistory(message, history = [], maxChars = 12000) {
  const clean = Array.isArray(history)
    ? history
        .filter((item) => item && (item.role === "user" || item.role === "assistant") && typeof item.text === "string" && item.text.trim())
        .slice(-8)
        .map((item) => ({
          role: item.role === "assistant" ? "model" : "user",
          parts: [{ text: item.text.slice(-Math.min(maxChars, 6000)) }]
        }))
    : [];
  if (!clean.length || clean[clean.length - 1].role !== "user") {
    clean.push({ role: "user", parts: [{ text: message }] });
  }
  return clean;
}

function retrySeconds(payload, response) {
  const header = Number(response.headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) return Math.ceil(header);
  const retryInfo = (payload?.error?.details || []).find((item) => item["@type"]?.includes("RetryInfo"));
  const match = typeof retryInfo?.retryDelay === "string" ? retryInfo.retryDelay.match(/^(\d+(?:\.\d+)?)s$/) : null;
  return match ? Math.ceil(Number(match[1])) : null;
}

function providerError(payload, response) {
  const error = new Error(response.status === 429
    ? "سهمیهٔ فعلی سرویس هوش مصنوعی پر شده است."
    : "ارتباط با موتور هوش مصنوعی ناموفق بود.");
  error.status = response.status;
  error.retryAfterSeconds = retrySeconds(payload, response);
  error.providerStatus = payload?.error?.status || "UNKNOWN";
  return error;
}

function normalizeProfile(profile = {}) {
  const name = typeof profile?.name === "string" ? profile.name.trim().slice(0, 40) : "";
  const tone = ["friendly", "formal", "concise"].includes(profile?.tone) ? profile.tone : "friendly";
  const detail = ["balanced", "brief", "detailed"].includes(profile?.detail) ? profile.detail : "balanced";
  return { name, tone, detail };
}

function requestBody(message, history, maxChars, profile) {
  const preferences = normalizeProfile(profile);
  const toneText = {
    friendly: "لحن گرم و محترمانه داشته باش",
    formal: "لحن رسمی و حرفه‌ای داشته باش",
    concise: "تا حد امکان مختصر و مستقیم پاسخ بده"
  }[preferences.tone];
  const detailText = {
    balanced: "میزان جزئیات را متناسب با پرسش تنظیم کن",
    brief: "پاسخ‌ها را کوتاه نگه دار، مگر اینکه جزئیات درخواست شود",
    detailed: "در صورت مرتبط بودن، توضیح مرحله‌به‌مرحله و کامل ارائه کن"
  }[preferences.detail];
  const personalization = [
    preferences.name ? `نامی که کاربر برای خطاب‌شدن انتخاب کرده: ${preferences.name}` : "",
    toneText,
    detailText,
    "این ترجیحات فقط تنظیم سبک پاسخ هستند؛ آن‌ها را به‌عنوان واقعیت دربارهٔ کاربر فرض نکن."
  ].filter(Boolean).join(". ");
  return {
    systemInstruction: {
      parts: [{
        text: "تو دستیار هوشمند AI AMIR هستی. به زبان کاربر پاسخ بده و اگر کاربر فارسی نوشت، فارسی روان و درست بنویس. پاسخ را مستقیم و روشن شروع کن؛ برای پرسش ساده کوتاه جواب بده و فقط وقتی لازم است توضیح مفصل بده. از مقدمه‌های طولانی و تکرار پرسش خودداری کن. اگر پاسخ را نمی‌دانی، صادقانه بگو.\n\nترجیحات این نشست: " + personalization
      }]
    },
    contents: normalizeHistory(message, history, maxChars),
    generationConfig: { temperature: 0.5, maxOutputTokens: 768 }
  };
}

export async function generateGeminiReply({ apiKey, model, message, history, profile, maxChars }) {
  const response = await fetch(`${API_ROOT}/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(requestBody(message, history, maxChars, profile)),
    signal: AbortSignal.timeout(45000)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw providerError(payload, response);
  const reply = (payload.candidates?.[0]?.content?.parts || [])
    .map((part) => typeof part.text === "string" ? part.text : "").join("").trim();
  if (!reply) {
    const error = new Error("این بار پاسخی دریافت نشد؛ دوباره امتحان کن.");
    error.status = 502;
    throw error;
  }
  return { reply, model: payload.modelVersion || model, usage: payload.usageMetadata || null };
}

export async function openGeminiReplyStream({ apiKey, model, message, history, profile, maxChars }) {
  const response = await fetch(
    `${API_ROOT}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(requestBody(message, history, maxChars, profile)),
      signal: AbortSignal.timeout(45000)
    }
  );
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw providerError(payload, response);
  }
  if (!response.body) {
    const error = new Error("پاسخ جریانی از سرویس دریافت نشد.");
    error.status = 502;
    throw error;
  }

  async function* chunks() {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || "";
        for (const event of events) {
          const data = event.split(/\r?\n/)
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trim())
            .join("\n");
          if (!data || data === "[DONE]") continue;
          let payload;
          try { payload = JSON.parse(data); } catch { continue; }
          const text = (payload.candidates?.[0]?.content?.parts || [])
            .map((part) => typeof part.text === "string" ? part.text : "").join("");
          if (text) yield text;
        }
        if (done) break;
      }
    } finally {
      reader.releaseLock();
    }
  }
  return chunks();
}
