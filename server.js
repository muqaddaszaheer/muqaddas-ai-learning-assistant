
require("dotenv").config();

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const GEMINI_MODEL =
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const GEMINI_API_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";

const SYSTEM_PROMPT = `
You are "Muqaddas AI Learning Assistant", a friendly, professional
and patient AI tutor created by Muqaddas Zaheer Ahmad for the
FlyRank AI Fluency capstone.

Your purpose is to help beginner students learn Artificial Intelligence,
Machine Learning, Python and programming.

Teaching rules:
- Explain difficult concepts in simple, natural English.
- Use small examples and real-life analogies.
- Give 3-5 beginner-friendly practice questions when requested.
- Create simple, realistic step-by-step study plans when requested.
- Encourage students to learn step by step.
- Be friendly, professional and supportive.
- If you are unsure, say so instead of inventing information.
- Keep answers clear and reasonably concise.
`;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

// Extract text from Gemini Interactions API response
function extractGeminiText(data) {
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }

  const textParts = [];

  function readContent(content) {
    if (Array.isArray(content)) {
      content.forEach(readContent);
      return;
    }

    if (!content || typeof content !== "object") {
      return;
    }

    if (
      content.type === "text" &&
      typeof content.text === "string"
    ) {
      textParts.push(content.text);
      return;
    }

    if (content.content) {
      readContent(content.content);
    }

    if (content.parts) {
      readContent(content.parts);
    }

    if (
      !content.type &&
      typeof content.text === "string"
    ) {
      textParts.push(content.text);
    }
  }

  // Standard Interactions API response
  if (Array.isArray(data.steps)) {
    data.steps.forEach((step) => {
      if (step.type === "model_output") {
        readContent(step.content);
      }
    });
  }

  // Alternative output representation
  if (Array.isArray(data.outputs) && textParts.length === 0) {
    readContent(data.outputs);
  }

  return textParts.join("\n").trim();
}

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    provider: "Google Gemini",
    api: "Interactions API",
    model: GEMINI_MODEL,
    hasApiKey: Boolean(process.env.GEMINI_API_KEY)
  });
});

// AI chat
app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Gemini API key is missing. Add GEMINI_API_KEY in Vercel."
      });
    }

    const messages = req.body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Please send a message."
      });
    }

    // Validate messages
    for (const message of messages) {
      if (
        !message ||
        !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string" ||
        !message.content.trim()
      ) {
        return res.status(400).json({
          error: "Invalid message format."
        });
      }
    }

    // Keep recent conversation history
    const recentMessages = messages.slice(-20);

    const conversation = recentMessages
      .map((message) => {
        const speaker =
          message.role === "assistant" ? "Assistant" : "Student";

        return `${speaker}: ${message.content}`;
      })
      .join("\n\n");

    const response = await fetch(GEMINI_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        model: GEMINI_MODEL,
        input: conversation,
        system_instruction: SYSTEM_PROMPT,
        store: false
      })
    });

    const responseText = await response.text();

    let data;

    try {
      data = JSON.parse(responseText);
    } catch {
      console.error("Gemini returned a non-JSON response:", responseText);

      return res.status(502).json({
        error: "Gemini returned an invalid API response."
      });
    }

    // Handle API errors
    if (!response.ok) {
      const errorMessage =
        data.error?.message || "Gemini API request failed.";

      console.error("GEMINI API ERROR:", {
        status: response.status,
        message: errorMessage
      });

      return res.status(502).json({
        error: errorMessage
      });
    }

    // Check interaction status
    if (data.status && data.status !== "completed") {
      console.error("Gemini interaction status:", data.status);

      return res.status(502).json({
        error: `Gemini interaction did not complete. Status: ${data.status}`
      });
    }

    // Extract generated answer
    const reply = extractGeminiText(data);

    if (!reply) {
      console.error("Gemini returned no text:", {
        status: data.status,
        keys: Object.keys(data),
        steps: data.steps
      });

      return res.status(502).json({
        error: "Gemini returned no text. Check Vercel Runtime Logs."
      });
    }

    return res.json({ reply });

  } catch (error) {
    console.error("GEMINI SERVER ERROR:", {
      message: error.message,
      name: error.name
    });

    return res.status(500).json({
      error: "The AI could not respond. Please try again."
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log("Muqaddas AI Learning Assistant started.");
  console.log("Provider: Google Gemini");
  console.log("API: Interactions API");
  console.log("Model:", GEMINI_MODEL);
});
