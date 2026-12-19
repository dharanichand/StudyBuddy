
const MODEL = "gemini-3.5-flash";
const GEMINI_TIMEOUT = 20000;

function corsHeaders(origin, allowedOrigins) {
  const allowed = (allowedOrigins || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);

  const permittedOrigin = allowed.includes("*")
    ? "*"
    : allowed.includes(origin)
      ? origin
      : "";

  return {
    "Access-Control-Allow-Origin": permittedOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

function json(data, status, cors) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...cors
    }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    const cors = corsHeaders(
      origin,
      env.ALLOWED_ORIGINS
    );

    // Browser preflight
    if (request.method === "OPTIONS") {
      if (!cors["Access-Control-Allow-Origin"]) {
        return new Response(null, { status: 403 });
      }

      return new Response(null, {
        status: 204,
        headers: cors
      });
    }

    const url = new URL(request.url);

    if (url.pathname !== "/api/chat") {
      return json({ error: "Not found." }, 404, cors);
    }

    if (request.method !== "POST") {
      return json(
        { error: "Method not allowed." },
        405,
        cors
      );
    }

    if (!cors["Access-Control-Allow-Origin"]) {
      return json(
        { error: "Origin not allowed." },
        403,
        cors
      );
    }

    // Cloudflare secret
    if (!env.GEMINI_API_KEY) {
      return json(
        { error: "API key is not configured." },
        500,
        cors
      );
    }

    try {
      const body = await request.json();
      const contents = body?.contents;

      if (
        !Array.isArray(contents) ||
        contents.length < 1 ||
        contents.length > 20
      ) {
        return json(
          { error: "Invalid chat history." },
          400,
          cors
        );
      }

      let totalChars = 0;

      for (const item of contents) {
        if (
          !["user", "model"].includes(item?.role) ||
          !Array.isArray(item?.parts)
        ) {
          return json(
            { error: "Invalid message format." },
            400,
            cors
          );
        }

        for (const part of item.parts) {
          if (typeof part?.text !== "string") {
            return json(
              { error: "Invalid message content." },
              400,
              cors
            );
          }

          totalChars += part.text.length;
        }
      }

      if (totalChars > 30000) {
        return json(
          { error: "Conversation too long." },
          413,
          cors
        );
      }

      // Gemini request with timeout
      const controller = new AbortController();

      const timeout = setTimeout(
        () => controller.abort(),
        GEMINI_TIMEOUT
      );

      let upstream;

      try {
        upstream = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{
                  text: `
You are StudyBuddy, a helpful AI study companion.

Explain concepts clearly and accurately.
Use examples wherever useful.
Provide step-by-step solutions for academic problems.
Adapt explanations to the student's question.
Do not invent facts.
                  `
                }]
              },

              contents,

              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 2048
              }
            }),
            signal: controller.signal
          }
        );
      } finally {
        clearTimeout(timeout);
      }

      const result = await upstream.json().catch(() => ({}));

      if (!upstream.ok) {
        console.error(
          "Gemini API error:",
          upstream.status,
          result
        );

        return json(
          {
            error:
              result.error?.message ||
              "Gemini API request failed.",
            status: upstream.status
          },
          502,
          cors
        );
      }

      const answer = result.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

      if (!answer) {
        return json(
          { error: "Gemini returned no text." },
          502,
          cors
        );
      }

      return json({ answer }, 200, cors);

    } catch (error) {
      console.error("Worker error:", error);

      return json(
        {
          error: error.name === "AbortError"
            ? "Gemini request timed out. Please try again."
            : "Invalid request or temporary server error."
        },
        error.name === "AbortError" ? 504 : 400,
        cors
      );
    }
  }
};
