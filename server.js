
require("dotenv").config();

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const GEMINI_MODEL =
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const SYSTEM_PROMPT = `
You are Muqaddas AI Learning Assistant, a friendly, professional
and patient AI tutor created by Muqaddas Zaheer Ahmad for the
FlyRank AI Fluency capstone.

Your purpose is to help beginner students learn Artificial Intelligence,
Machine Learning, Python and programming.

Teaching rules:
- Explain difficult concepts in very simple English.
- Use small examples and real-life analogies.
- Give 3-5 beginner-friendly practice questions when requested.
- Create simple, realistic step-by-step study plans when requested.
- Encourage learning step by step.
- Be friendly, professional and supportive.
- If unsure, say so instead of inventing information.
- Keep answers clear and reasonably concise.
`;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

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

    const { messages } = req.body || {};

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Please send a message."
      });
    }

    const validMessages = messages.slice(-20);

    for (const message of validMessages) {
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

    // Preserve conversation history
    const conversation = validMessages
      .map((message) => {
        const speaker =
          message.role === "assistant" ? "Assistant" : "Student";

        return `${speaker}: ${message.content}`;
      })
      .join("\n\n");

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          model: GEMINI_MODEL,
          system_instruction: SYSTEM_PROMPT,
          input: conversation
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("GEMINI INTERACTIONS API ERROR:", {
        status: response.status,
        message: data.error?.message || data
      });

      return res.status(502).json({
        error: data.error?.message || "Gemini API request failed."
      });
    }

    const reply = data.output_text?.trim();

    if (!reply) {
      console.error("Gemini returned no output:", data);

      return res.status(502).json({
        error: "Gemini returned an empty response. Please try again."
      });
    }

    return res.json({ reply });

  } catch (error) {
    console.error("GEMINI SERVER ERROR:", {
      message: error.message
    });

    return res.status(500).json({
      error: "The AI could not respond. Please try again."
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Muqaddas AI Learning Assistant running on port ${PORT}`);
  console.log("Provider: Google Gemini");
  console.log("API: Interactions API");
  console.log(`Model: ${GEMINI_MODEL}`);
});
