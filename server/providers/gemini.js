const API_ROOT = "https://generativelanguage.googleapis.com/v1beta";

function normalizeHistory(message, history = [], maxChars = 12000) {
  const clean = Array.isArray(history)
    ? history
        .filter((item) =>
          item &&
          (item.role === "user" || item.role === "assistant") &&
          typeof item.text === "string" &&
          item.text.trim()
        )
        .slice(-16)
        .map((item) => ({
          role: item.role === "assistant" ? "model" : "user",
          parts: [{ text: item.text.slice(0, maxChars) }]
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

  const details = payload?.error?.details || [];
  const retryInfo = details.find((item) => item["@type"]?.includes("RetryInfo"));
  const delay = retryInfo?.retryDelay;
  if (typeof delay === "string") {
    const match = delay.match(/^(\d+(?:\.\d+)?)s$/);
    if (match) return Math.ceil(Number(match[1]));
  }
  return null;
}

export async function generateGeminiReply({
  apiKey,
  model,
  message,
  history,
  maxChars
}) {
  const contents = normalizeHistory(message, history, maxChars);
  const response = await fetch(
    `${API_ROOT}/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048
        }
      }),
      signal: AbortSignal.timeout(45000)
    }
  );

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      response.status === 429
        ? "سهمیهٔ فعلی سرویس هوش مصنوعی پر شده است."
        : "ارتباط با موتور هوش مصنوعی ناموفق بود."
    );
    error.status = response.status;
    error.retryAfterSeconds = retrySeconds(payload, response);
    error.providerStatus = payload?.error?.status || "UNKNOWN";
    throw error;
  }

  const reply = (payload.candidates?.[0]?.content?.parts || [])
    .map((part) => typeof part.text === "string" ? part.text : "")
    .join("")
    .trim();

  if (!reply) {
    const error = new Error("این بار پاسخی دریافت نشد؛ دوباره امتحان کن.");
    error.status = 502;
    throw error;
  }

  return {
    reply,
    model: payload.modelVersion || model,
    usage: payload.usageMetadata || null
  };
}
