const form = document.querySelector("#chatForm");
const input = document.querySelector("#userInput");
const messages = document.querySelector("#messages");
const sendBtn = document.querySelector("#sendBtn");
const status = document.querySelector("#connectionStatus");
const clearBtn = document.querySelector("#clearBtn");

// Cloudflare Worker URL (not the GitHub Pages URL).
const WORKER_URL = "https://studybuddy-api.dc1507.workers.dev";
let history = [];
let busy = false;

function updateStatus(label = "Cloudflare Worker") {
  status.textContent = `● Gemini · ${label}`;
  status.classList.add("connected");
}

function addMessage(text, role = "bot") {
  const article = document.createElement("article");
  article.className = `message ${role}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "bot" ? "✦" : "Y";

  const wrap = document.createElement("div");
  wrap.className = "bubble-wrap";

  const sender = document.createElement("span");
  sender.className = "sender";
  sender.textContent = role === "bot" ? "StudyBuddy" : "You";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;

  wrap.append(sender, bubble);
  article.append(avatar, wrap);
  messages.append(article);
  messages.scrollTop = messages.scrollHeight;
  return article;
}

async function askGemini(message) {
  const response = await fetch(`${WORKER_URL.replace(/\/$/, "")}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        ...history,
        { role: "user", parts: [{ text: message }] }
      ]
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.error || `Request failed (${response.status}).`;
    const upstream = data.upstreamStatus ? ` (Gemini status ${data.upstreamStatus})` : "";
    throw new Error(`${detail}${upstream}`);
  }

  if (!data.answer || typeof data.answer !== "string") {
    throw new Error("The Worker returned no answer. Check its Cloudflare logs.");
  }
  return data.answer.trim();
}

async function sendMessage(message) {
  if (busy || !message.trim()) return;
  busy = true;
  sendBtn.disabled = true;
  addMessage(message, "user");
  const loading = addMessage("Thinking…", "bot");
  input.value = "";
  input.style.height = "auto";

  try {
    const reply = await askGemini(message);
    loading.remove();
    addMessage(reply, "bot");
    history.push(
      { role: "user", parts: [{ text: message }] },
      { role: "model", parts: [{ text: reply }] }
    );
    history = history.slice(-20);
  } catch (error) {
    loading.remove();
    addMessage(`Error: ${error.message || "Could not connect to StudyBuddy."}`, "bot");
  } finally {
    busy = false;
    sendBtn.disabled = false;
    input.focus();
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(input.value.trim());
});

input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
});

input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

document.querySelector("#suggestions").addEventListener("click", event => {
  const button = event.target.closest("button[data-text]");
  if (button) {
    input.value = button.dataset.text;
    input.focus();
  }
});

document.querySelectorAll(".tool").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tool").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    input.value = button.dataset.prompt || "";
    input.focus();
  });
});

clearBtn.addEventListener("click", () => {
  history = [];
  messages.replaceChildren();
  addMessage("Fresh chat started! What would you like to learn today?", "bot");
  input.focus();
});

updateStatus();
