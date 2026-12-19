
const form = document.querySelector("#chatForm");
const input = document.querySelector("#userInput");
const messages = document.querySelector("#messages");
const sendBtn = document.querySelector("#sendBtn");
const status = document.querySelector("#connectionStatus");
const clearBtn = document.querySelector("#clearBtn");

// Your public Cloudflare Worker URL.
// Replace this after deploying your Worker.
const WORKER_URL = "https://studybuddy-api.studybuddy-dc26.workers.dev";

let history = [];
let busy = false;

function updateStatus(label = "Cloudflare protected") {
  status.innerHTML = `<i></i> Gemini ┬╖ ${label}`;
  status.classList.add("connected");
}

function addMessage(text, role = "bot", extraClass = "") {
  const article = document.createElement("article");
  article.className = `message ${role} ${extraClass}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "bot" ? "Γ£ª" : "Y";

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
  if (WORKER_URL.includes("YOUR-SUBDOMAIN")) {
    throw new Error(
      "Please configure your Cloudflare Worker URL in app.js."
    );
  }

  const response = await fetch(
    `${WORKER_URL.replace(/\/$/, "")}/api/chat`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [
          ...history,
          {
            role: "user",
            parts: [{ text: message }]
          }
        ]
      })
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || `Chat request failed (${response.status}).`
    );
  }

  const answer = data.answer?.trim();

  if (!answer) {
    throw new Error("Gemini returned no response.");
  }

  return answer;
}

async function sendMessage(message) {
  if (busy || !message.trim()) return;

  busy = true;
  sendBtn.disabled = true;

  addMessage(message, "user");

  const loading = addMessage("ThinkingΓÇª", "bot");

  input.value = "";
  input.style.height = "auto";

  try {
    const reply = await askGemini(message);

    loading.remove();
    addMessage(reply);

    history.push(
      {
        role: "user",
        parts: [{ text: message }]
      },
      {
        role: "model",
        parts: [{ text: reply }]
      }
    );

    history = history.slice(-20);

  } catch (error) {
    loading.remove();

    addMessage(
      error.message ||
      "Could not connect to StudyBuddy. Please try again."
    );

  } finally {
    busy = false;
    sendBtn.disabled = false;
    input.focus();
  }
}

// Send message
form.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(input.value.trim());
});

// Auto-resize input
input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height =
    `${Math.min(input.scrollHeight, 140)}px`;
});

// Enter to send
input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

// Suggested prompts
document.querySelector("#suggestions")
  .addEventListener("click", event => {
    const button = event.target.closest("button[data-text]");

    if (button) {
      input.value = button.dataset.text;
      input.focus();
    }
  });

// Tools
document.querySelectorAll(".tool").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tool")
      .forEach(item => item.classList.remove("active"));

    button.classList.add("active");
    input.value = button.dataset.prompt;
    input.focus();
  });
});

// Clear chat
clearBtn.addEventListener("click", () => {
  history = [];
  messages.replaceChildren();

  addMessage(
    "Fresh chat started! What would you like to learn today?"
  );

  input.focus();
});

updateStatus();
