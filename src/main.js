import "./styles.css";

const app = document.querySelector("#app");
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

const state = {
  mode: "chat",
  busy: false,
  profile: loadProfile(),
  messages: [
    { role: "assistant", text: "سلام! من AI AMIR هستم. پیام‌هایت را بنویس تا بعد از اتصال امن موتور هوش مصنوعی پاسخ بدهم." }
  ]
};

const modes = [
  { id: "chat", label: "گفت‌وگو", icon: "✦" },
  { id: "image", label: "ساخت تصویر", icon: "▧" },
  { id: "video", label: "ساخت ویدئو", icon: "▶" }
];

function render() {
  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <a class="brand" href="#" aria-label="AI AMIR">
          <span class="brand-mark">A</span>
          <span><strong>AI AMIR</strong><small>دستیار هوشمند فارسی</small></span>
        </a>
        <div class="status waiting" id="connection-status"><i></i><span>در حال بررسی اتصال…</span></div>
      </header>
      <main>
        <section class="hero">
          <div class="eyebrow"><span>✧</span> یک همراه برای فکرهای بزرگ</div>
          <h1>سلام، چه کاری <em>انجام بدیم؟</em></h1>
          <p>گفت‌وگو، ایده‌پردازی، کدنویسی و ابزارهای خلاقانه؛ همه در یک فضای فارسی.</p>
        </section>
        <nav class="mode-tabs" aria-label="نوع ابزار">
          ${modes.map((item) => `<button class="mode-tab ${state.mode === item.id ? "active" : ""}" data-mode="${item.id}"><span>${item.icon}</span>${item.label}</button>`).join("")}
        </nav>
        <section class="workspace">
          <div class="workspace-head">
            <div><span class="mini-label">AI AMIR STUDIO</span><h2>${state.mode === "chat" ? "گفت‌وگوی هوشمند" : state.mode === "image" ? "آزمایشگاه تصویر" : "استودیوی ویدئو"}</h2></div>
            <span class="quota">سهمیه: پس از اتصال سرویس</span>
          </div>
          ${state.mode === "chat" ? renderChat() : renderMedia()}
        </section>
        <section class="principles">
          <div><b>۱</b><span><strong>فارسی‌محور</strong><small>رابط و تجربهٔ کاملاً فارسی</small></span></div>
          <div><b>۲</b><span><strong>آمادهٔ اندروید</strong><small>یک کد برای وب و APK</small></span></div>
          <div><b>۳</b><span><strong>امن و ماژولار</strong><small>کلیدها فقط روی سرور</small></span></div>
        </section>
      </main>
      <footer>AI AMIR <span>•</span> ساخته‌شده برای یادگیری و خلاقیت</footer>
    </div>`;
  app.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => {
    state.mode = button.dataset.mode;
    render();
  }));
  app.querySelector("#profile-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    state.profile = {
      name: app.querySelector("#profile-name")?.value.trim().slice(0, 40) || "",
      tone: app.querySelector("#profile-tone")?.value || "friendly",
      detail: app.querySelector("#profile-detail")?.value || "balanced"
    };
    try { localStorage.setItem("ai-amir-profile-v1", JSON.stringify(state.profile)); } catch {}
    render();
    const note = app.querySelector("#profile-saved");
    if (note) note.textContent = "ترجیحات روی همین دستگاه ذخیره شد.";
  });
  if (state.mode === "chat") {
    app.querySelector("#chat-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      sendChat();
    });
    app.querySelector("#chat-input")?.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        app.querySelector("#chat-form")?.requestSubmit();
      }
    });
  } else {
    app.querySelector("#media-button")?.addEventListener("click", sendMedia);
  }
  checkApiStatus();
}

async function checkApiStatus() {
  const status = app.querySelector("#connection-status");
  if (!status) return;
  try {
    const response = await fetch(`${API_BASE}/api/health`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error("API unavailable");
    const health = await response.json();
    const chatReady = health.services?.chat === "configured";
    status.className = `status ${chatReady ? "ready" : "waiting"}`;
    status.querySelector("span").textContent = chatReady
      ? "اتصال هوش مصنوعی آماده است"
      : "سرور هست؛ کلید هوش مصنوعی تنظیم نشده";
  } catch {
    status.className = "status offline";
    status.querySelector("span").textContent = "سرور هنوز متصل نیست";
  }
}

function renderChat() {
  return `
    <details class="profile-panel">
      <summary>تنظیمات شخصی پاسخ‌گویی <span>ذخیره روی همین دستگاه</span></summary>
      <form id="profile-form" class="profile-form">
        <label>نام دلخواه <input id="profile-name" maxlength="40" value="${escapeHtml(state.profile.name)}" placeholder="مثلاً امیر"></label>
        <label>لحن پاسخ
          <select id="profile-tone">
            <option value="friendly" ${state.profile.tone === "friendly" ? "selected" : ""}>صمیمی و محترمانه</option>
            <option value="formal" ${state.profile.tone === "formal" ? "selected" : ""}>رسمی و حرفه‌ای</option>
            <option value="concise" ${state.profile.tone === "concise" ? "selected" : ""}>کوتاه و مستقیم</option>
          </select>
        </label>
        <label>میزان توضیح
          <select id="profile-detail">
            <option value="balanced" ${state.profile.detail === "balanced" ? "selected" : ""}>متناسب با سؤال</option>
            <option value="brief" ${state.profile.detail === "brief" ? "selected" : ""}>مختصر</option>
            <option value="detailed" ${state.profile.detail === "detailed" ? "selected" : ""}>مرحله‌به‌مرحله و کامل</option>
          </select>
        </label>
        <button class="profile-save" type="submit">ذخیرهٔ ترجیحات</button>
      </form>
      <p id="profile-saved" class="profile-note">این اطلاعات فقط در حافظهٔ محلی همین دستگاه می‌ماند.</p>
    </details>
    <div class="messages" id="messages">
      ${state.messages.map((message) => `<article class="message ${message.role}"><span class="avatar">${message.role === "assistant" ? "A" : "شما"}</span><p>${escapeHtml(message.text)}</p></article>`).join("")}
    </div>
    <form class="composer" id="chat-form">
      <textarea id="chat-input" name="message" rows="2" maxlength="12000" aria-label="متن پیام" autocomplete="off" placeholder="پیامت را اینجا بنویس..." ${state.busy ? "disabled" : ""}></textarea>
      <button id="send-button" class="send-button" type="submit" ${state.busy ? "disabled" : ""}>ارسال <span>↑</span></button>
    </form>
    <p class="hint">برای خط بعد Shift + Enter را بزن. رمزها و اطلاعات محرمانه را در چت وارد نکن.</p>`;
}

function renderMedia() {
  const isImage = state.mode === "image";
  return `
    <div class="media-empty">
      <div class="media-art">${isImage ? "✧" : "▶"}</div>
      <h3>${isImage ? "ایده‌ات را به تصویر تبدیل کن" : "برای ایده‌ات یک ویدئو بساز"}</h3>
      <p>${isImage ? "سبک، فضا، رنگ‌ها و جزئیات تصویر دلخواهت را توصیف کن." : "صحنه، حرکت دوربین، حال‌وهوا و مدت ویدئوی موردنظرت را شرح بده."}</p>
      <textarea id="media-prompt" rows="3" placeholder="${isImage ? "مثلاً: یک شهر شناور آینده‌نگر در آسمان..." : "مثلاً: نمای سینمایی از یک شهر آینده‌نگر هنگام طلوع..."}"></textarea>
      <button id="media-button" class="send-button media-action">ثبت ایده <span>✦</span></button>
      <small class="service-note">اتصال سرویس تولید رسانه هنوز انجام نشده است.</small>
    </div>`;
}

async function sendChat() {
  const input = app.querySelector("#chat-input");
  const messageText = input?.value.trim();
  if (!messageText || state.busy) return;

  state.messages.push({ role: "user", text: messageText });
  const assistantMessage = { role: "assistant", text: "" };
  state.messages.push(assistantMessage);
  state.busy = true;
  render();

  const messages = app.querySelector("#messages");
  const assistantBubble = messages?.lastElementChild?.querySelector("p");
  if (assistantBubble) assistantBubble.textContent = "در حال فکر کردن…";
  let receivedText = false;

  try {
    const response = await fetch(`${API_BASE}/api/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: messageText,
        profile: state.profile,
        history: state.messages.slice(0, -1).slice(-16).map(({ role, text }) => ({ role, text }))
      })
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || "اتصال به سرویس هوش مصنوعی برقرار نشد.");
    }
    if (!response.body) throw new Error("مرورگر این دستگاه پاسخ جریانی را پشتیبانی نمی‌کند.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() || "";
      for (const event of events) {
        if (event.startsWith("event: error")) {
          const dataLine = event.split(/\r?\n/).find((line) => line.startsWith("data:"));
          const detail = dataLine ? JSON.parse(dataLine.slice(5).trim()) : {};
          throw new Error(detail.message || "پاسخ قطع شد.");
        }
        const dataLine = event.split(/\r?\n/).find((line) => line.startsWith("data:"));
        if (!dataLine) continue;
        const data = JSON.parse(dataLine.slice(5).trim());
        if (typeof data.text === "string" && data.text) {
          if (!receivedText) {
            assistantMessage.text = "";
            receivedText = true;
          }
          assistantMessage.text += data.text;
          if (assistantBubble) {
            assistantBubble.textContent = assistantMessage.text;
            messages.scrollTop = messages.scrollHeight;
          }
        }
      }
      if (done) break;
    }
    if (!receivedText) assistantMessage.text = "پاسخی دریافت نشد؛ دوباره امتحان کن.";
  } catch (error) {
    assistantMessage.text = error.message || "فعلاً سرور در دسترس نیست؛ کمی بعد دوباره امتحان کن.";
  } finally {
    state.busy = false;
    render();
    const list = app.querySelector("#messages");
    if (list) list.scrollTop = list.scrollHeight;
  }
}

async function sendMedia() {
  const input = app.querySelector("#media-prompt");
  const prompt = input?.value.trim();
  if (!prompt) { input?.focus(); return; }
  const endpoint = state.mode === "image" ? "/api/media/image" : "/api/media/video";
  const button = app.querySelector("#media-button");
  button.disabled = true;
  button.textContent = "در حال بررسی...";
  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt })
    });
    const data = await response.json().catch(() => ({}));
    window.alert(data.message || "سرویس تولید رسانه هنوز متصل نشده است.");
  } catch {
    window.alert("ارتباط با سرور برقرار نشد.");
  } finally {
    button.disabled = false;
    button.innerHTML = 'ثبت ایده <span>✦</span>';
  }
}

function loadProfile() {
  const defaults = { name: "", tone: "friendly", detail: "balanced" };
  try {
    const saved = JSON.parse(localStorage.getItem("ai-amir-profile-v1") || "null");
    return {
      name: typeof saved?.name === "string" ? saved.name.slice(0, 40) : defaults.name,
      tone: ["friendly", "formal", "concise"].includes(saved?.tone) ? saved.tone : defaults.tone,
      detail: ["balanced", "brief", "detailed"].includes(saved?.detail) ? saved.detail : defaults.detail
    };
  } catch { return defaults; }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

render();
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
