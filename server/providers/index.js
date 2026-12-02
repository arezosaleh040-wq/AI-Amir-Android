import { generateGeminiReply, openGeminiReplyStream } from "./gemini.js";

function geminiOptions(input) {
  return {
    ...input,
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.AI_TEXT_MODEL || "gemini-3.8-flash"
  };
}

export async function generateReply(input) {
  const provider = process.env.AI_PROVIDER || "gemini";
  if (provider === "gemini") return generateGeminiReply(geminiOptions(input));
  const error = new Error("ارائه‌دهندهٔ انتخاب‌شده هنوز پیکربندی نشده است.");
  error.status = 503;
  throw error;
}

export async function openReplyStream(input) {
  const provider = process.env.AI_PROVIDER || "gemini";
  if (provider === "gemini") return openGeminiReplyStream(geminiOptions(input));
  const error = new Error("ارائه‌دهندهٔ انتخاب‌شده هنوز پیکربندی نشده است.");
  error.status = 503;
  throw error;
}
