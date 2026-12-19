
const MODEL = "gemini-3.5-flash";
const GEMINI_TIMEOUT_MS = 100000;
const MAX_RETRIES = 3;

// CORS configuration
function getCorsHeaders(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);

  const allowedOrigin = allowed.includes(origin) ? origin : "";

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

// JSON response helper
function json(data, status, cors) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...cors
    }
  });
}

// Gemini request with automatic retry
async function fetchWithRetry(url, options, maxRetries = MAX_RETRIES) {
  let lastResponse;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    lastResponse = await fetch(url, options);

    // Retry only temporary server errors
    if (![502, 503, 504].includes(lastResponse.status)) {
      return lastResponse;
    }

    if (attempt === maxRetries) {
      return lastResponse;
    }

    // Exponential backoff with jitter
    const delay = Math.min(1000 * (2 ** attempt), 8000);
    const jitter = Math.random() * 500;

    await new Promise(resolve =>
      setTimeout(resolve, delay + jitter)
    );
  }

  return lastResponse;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = getCorsHeaders(origin, env);
    const url = new URL(request.url);

    // Handle browser preflight
    if (request.method === "OPTIONS") {
      if (!cors["Access-Control-Allow-Origin"]) {
        return new Response("Origin not allowed.", {
          status: 403
        });
      }

      return new Response(null, {
        status: 204,
        headers: cors
      });
    }

    // Validate endpoint
    if (url.pathname !== "/api/chat") {
      return json({
        error: "Route not found. Use /api/chat."
      }, 404, cors);
    }

    if (request.method !== "POST") {
      return json({
        error: "Method not allowed."
      }, 405, cors);
    }

    // Validate origin
    if (!cors["Access-Control-Allow-Origin"]) {
      return json({
        error: "Website origin is not allowed. Check ALLOWED_ORIGINS."
      }, 403, cors);
    }

    // Check Cloudflare secret
    if (!env.GEMINI_API_KEY) {
      return json({
        error: "GEMINI_API_KEY secret is missing from Cloudflare."
      }, 500, cors);
    }

    // Parse request
    let body;

    try {
      body = await request.json();
    } catch {
      return json({
        error: "Request body must be valid JSON."
      }, 400, cors);
    }

    const contents = body?.contents;

    if (
      !Array.isArray(contents) ||
      contents.length < 1 ||
      contents.length > 20
    ) {
      return json({
        error: "Invalid chat history. Send between 1 and 20 messages."
      }, 400, cors);
    }

    // Validate conversation
    let totalChars = 0;

    for (const item of contents) {
      if (
        !["user", "model"].includes(item?.role) ||
        !Array.isArray(item?.parts) ||
        item.parts.length === 0
      ) {
        return json({
          error: "Invalid message format."
        }, 400, cors);
      }

      for (const part of item.parts) {
        if (typeof part?.text !== "string") {
          return json({
            error: "Each message part must contain text."
          }, 400, cors);
        }

        totalChars += part.text.length;
      }
    }

    if (totalChars > 30000) {
      return json({
        error: "Conversation is too long. Start a new chat."
      }, 413, cors);
    }

    // Prepare Gemini request
    const controller = new AbortController();

    const timeoutId = setTimeout(() => {
      controller.abort();
    }, GEMINI_TIMEOUT_MS);

    try {
      const apiUrl =
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

      const requestOptions = {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `You are StudyBuddy, a helpful AI study companion.

Explain concepts clearly and accurately.
Use simple language and practical examples.
Provide step-by-step academic explanations.
Adapt explanations to the student's level.
Help with quizzes, flashcards, coding and study plans.
Do not invent facts.`
            }]
          },

          contents,

          generationConfig: {
            maxOutputTokens: 2048,
            temperature: 0.7
          }
        }),

        signal: controller.signal
      };

      // Call Gemini with retry support
      const upstream = await fetchWithRetry(
        apiUrl,
        requestOptions
      );

      const result = await upstream.json().catch(() => ({}));

      // Handle Gemini errors
      if (!upstream.ok) {
        const message =
          result?.error?.message ||
          "Gemini rejected the request.";

        console.error(
          "Gemini API error:",
          upstream.status,
          message
        );

        return json({
          error: message,
          upstreamStatus: upstream.status,
          model: MODEL
        }, 502, cors);
      }

      // Extract AI response
      const answer = result?.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

      if (!answer) {
        const reason = result?.promptFeedback?.blockReason;

        return json({
          error: reason
            ? `Gemini blocked this prompt (${reason}). Try rephrasing it.`
            : "Gemini returned no text. Please try again."
        }, 502, cors);
      }

      // Successful response
      return json({
        answer,
        model: MODEL
      }, 200, cors);

    } catch (error) {
      const timedOut = error?.name === "AbortError";

      console.error(
        "Worker request failed:",
        error?.message || error
      );

      return json({
        error: timedOut
          ? "Gemini request timed out. Please try again."
          : "Could not connect to Gemini. Check Cloudflare logs."
      }, timedOut ? 504 : 502, cors);

    } finally {
      clearTimeout(timeoutId);
    }
  }
};
