import { generateGeminiReply } from "./gemini.js";

// Provider registry: additional free or self-hosted providers can be added
// here without changing the app's public API contract.
export async function generateReply(input) {
  const provider = process.env.AI_PROVIDER || "gemini";

  if (provider === "gemini") {
    return generateGeminiReply({
      ...input,
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.AI_TEXT_MODEL || "gemini-3.8-flash"
    });
  }

  const error = new Error("ارائه‌دهندهٔ انتخاب‌شده هنوز پیکربندی نشده است.");
  error.status = 503;
  throw error;
}
