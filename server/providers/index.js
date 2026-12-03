import { generateGeminiReply, openGeminiReplyStream } from "./gemini.js";

function geminiOptions(input, model = process.env.AI_TEXT_MODEL || "gemini-3.8-flash") {
  return {
    ...input,
    apiKey: process.env.GEMINI_API_KEY,
    model
  };
}

const fallbackModel = process.env.AI_FALLBACK_MODEL || "gemini-3.1-flash-lite";

async function withQuotaFallback(input, run) {
  const primaryModel = process.env.AI_TEXT_MODEL || "gemini-3.8-flash";
  try {
    return await run(geminiOptions(input, primaryModel));
  } catch (error) {
    if (Number(error?.status) !== 429 || !fallbackModel || fallbackModel === primaryModel) {
      throw error;
    }
    console.warn("Primary Gemini model reached quota; trying fallback model:", fallbackModel);
    try {
      return await run(geminiOptions(input, fallbackModel));
    } catch (fallbackError) {
      // Preserve a clear quota response if both models are rate-limited.
      if (Number(fallbackError?.status) === 429) throw fallbackError;
      // If the fallback model is unavailable, surface the original quota issue.
      throw error;
    }
  }
}

export async function generateReply(input) {
  const provider = process.env.AI_PROVIDER || "gemini";
  if (provider === "gemini") {
    return withQuotaFallback(input, generateGeminiReply);
  }
  const error = new Error("ارائه‌دهندهٔ انتخاب‌شده هنوز پیکربندی نشده است.");
  error.status = 503;
  throw error;
}

export async function openReplyStream(input) {
  const provider = process.env.AI_PROVIDER || "gemini";
  if (provider === "gemini") {
    return withQuotaFallback(input, openGeminiReplyStream);
  }
  const error = new Error("ارائه‌دهندهٔ انتخاب‌شده هنوز پیکربندی نشده است.");
  error.status = 503;
  throw error;
}
