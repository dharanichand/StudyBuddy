const form = document.querySelector("#chatForm");
const input = document.querySelector("#userInput");
const messages = document.querySelector("#messages");
const suggestions = document.querySelector("#suggestions");
const clearBtn = document.querySelector("#clearBtn");

function addMessage(text, who = "bot") {
  const article = document.createElement("article");
  article.className = `message ${who}`;
  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = who === "bot" ? "✦" : "Y";
  const wrap = document.createElement("div");
  wrap.className = "bubble-wrap";
  const sender = document.createElement("span");
  sender.className = "sender";
  sender.textContent = who === "bot" ? "StudyBuddy" : "You";
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  wrap.append(sender, bubble);
  article.append(avatar, wrap);
  messages.append(article);
  messages.scrollTop = messages.scrollHeight;
}

const topics = {
  photosynthesis: "Photosynthesis is how green plants make their own food. Their leaves take in light energy from the Sun. Using water from the roots and carbon dioxide from the air, they make glucose (a sugar) and release oxygen.\n\nRemember: light + water + carbon dioxide → glucose + oxygen. Chlorophyll is the green pigment that absorbs light.",
  osI: "The OSI model describes network communication in 7 layers, from the physical connection up to the user-facing application:\n\n1. Physical — signals, cables and radio waves.\n2. Data Link — frames and local network delivery.\n3. Network — logical addressing and routing (for example, IP).\n4. Transport — end-to-end delivery (for example, TCP or UDP).\n5. Session — manages communication sessions.\n6. Presentation — data format, compression and encryption.\n7. Application — network services used by apps, such as HTTP and DNS.\n\nMemory tip: Please Do Not Throw Sausage Pizza Away (Physical to Application).",
  html: "HTML (HyperText Markup Language) gives a webpage its structure. Elements are written with tags. For example, <h1> is a main heading, <p> is a paragraph, and <a> creates a link. CSS controls appearance; JavaScript adds behaviour.",
  css: "CSS (Cascading Style Sheets) controls how HTML looks. A CSS rule has a selector and declarations. Example: p { color: blue; } selects paragraphs and makes their text blue. Learn selectors, the box model, Flexbox, Grid and responsive media queries.",
  javascript: "JavaScript adds behaviour to webpages. It can respond to clicks, update page content, validate forms and work with data. Start with variables (const/let), functions, conditions, loops, arrays, objects and DOM events."
};

function makeReply(raw) {
  const q = raw.toLowerCase();
  if (q.includes("photosynthesis")) return topics.photosynthesis;
  if (q.includes("osi") || q.includes("7 layer") || q.includes("seven layer")) return topics.osI;
  if (q.includes("html")) return topics.html;
  if (q.includes("css") || q.includes("tailwind")) return topics.css;
  if (q.includes("javascript") || q.includes(" js ")) return topics.javascript;

  if (q.includes("quiz") || q.includes("test me")) {
    const subject = raw.replace(/make a |create a |quick |5-question |quiz me on |quiz about |quiz/gi, "").trim() || "your topic";
    return `Quick quiz: ${subject}\n\n1. What is the main purpose of ${subject}?\n2. Name two important terms related to it.\n3. Explain one key idea in your own words.\n4. Give one real-world example.\n5. What is one common misunderstanding about it?\n\nReply with your answers (1–5), and I can give you feedback.`;
  }
  if (q.includes("flashcard")) {
    const subject = raw.replace(/create |make |some |flashcards |flashcard |about |for /gi, "").trim() || "your topic";
    return `Starter flashcards — ${subject}\n\nCARD 1\nFront: What is ${subject}?\nBack: Write a one-sentence definition in your own words.\n\nCARD 2\nFront: What are its key parts or features?\nBack: List the main parts and what each one does.\n\nCARD 3\nFront: Why is it useful?\nBack: Give one practical example.\n\nCARD 4\nFront: What is a common mistake or misconception?\nBack: Explain the correct idea.\n\nTip: Cover the answers and try to recall them before checking.`;
  }
  if (q.includes("study plan") || q.includes("timetable") || q.includes("schedule")) {
    return "Here is a simple 45-minute study session:\n\n• 0–5 min: Choose one clear learning goal and gather your materials.\n• 5–20 min: Study the topic and write short notes.\n• 20–30 min: Close your notes and recall the main ideas.\n• 30–40 min: Answer practice questions.\n• 40–45 min: Check mistakes and write down what to review next.\n\nTake a short break afterwards. Tell me your subject and deadline if you want a more focused plan.";
  }
  if (q.includes("explain") || q.includes("what is") || q.includes("meaning of")) {
    return "I can help break that down. Try asking with the exact topic, for example:\n\n• “Explain the water cycle in simple words.”\n• “Explain TCP vs UDP with an example.”\n• “Explain photosynthesis step by step.”\n\nThis lightweight version has a small built-in knowledge set, so it may not know every topic. You can still use the quiz, flashcard and study-plan tools for any subject.";
  }
  if (q.includes("hello") || q.includes("hi") || q.includes("hey")) {
    return "Hello! 👋 What subject are you studying? I can explain a few built-in topics, create practice questions, make flashcard prompts, or organise a study session.";
  }
  return "Good question. I'm the lightweight, offline version of StudyBuddy, so I don't have a full AI model or live internet knowledge built in.\n\nI can still help you study. Try:\n• “Explain HTML” / “Explain CSS” / “Explain JavaScript”\n• “Explain photosynthesis” or “Explain the OSI model”\n• “Make a quiz about [topic]”\n• “Create flashcards about [topic]”\n• “Make a study plan”\n\nFor other topics, paste a short section from your notes and ask me to turn it into revision questions.";
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  addMessage(text, "user");
  input.value = "";
  input.style.height = "auto";
  window.setTimeout(() => addMessage(makeReply(text)), 250);
});

input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
});
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

suggestions.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-text]");
  if (!button) return;
  input.value = button.dataset.text;
  input.focus();
});
document.querySelectorAll(".tool").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tool").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    input.value = button.dataset.prompt + " ";
    input.focus();
  });
});
clearBtn.addEventListener("click", () => {
  messages.replaceChildren();
  addMessage("New chat started! What would you like to study today?");
});
