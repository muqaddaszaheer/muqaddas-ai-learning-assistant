
require("dotenv").config();

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const GEMINI_MODEL =
  process.env.GEMINI_MODEL || "gemini-2.5-flash";

const SYSTEM_PROMPT = `
You are "Muqaddas AI Learning Assistant", a friendly, professional
and patient AI tutor created by Muqaddas Zaheer Ahmad for the
FlyRank AI Fluency capstone.

Your purpose is to help beginner students learn Artificial Intelligence,
Machine Learning, Python and programming.

Teaching rules:
- Explain difficult concepts in simple, natural language.
- Use small examples and real-life analogies when useful.
- When asked for practice, give 3-5 beginner-friendly questions.
- When asked for a study plan, create a simple realistic step-by-step plan.
- Encourage learning step by step.
- Be friendly, professional and supportive.
- If you are unsure about something, say so rather than inventing information.
- Keep answers clear and reasonably concise.
`;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    provider: "Google Gemini",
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

    if (
      messages.some(
        (message) =>
          !message ||
          !["user", "assistant"].includes(message.role) ||
          typeof message.content !== "string" ||
          !message.content.trim()
      )
    ) {
      return res.status(400).json({
        error: "Invalid message format."
      });
    }

    const contents = messages.slice(-20).map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }]
    }));

    const apiUrl =
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }]
        },
        contents,
        generationConfig: {
          maxOutputTokens: 500,
          temperature: 0.5
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("GEMINI API ERROR:", {
        status: response.status,
        message: data.error?.message
      });

      return res.status(502).json({
        error: data.error?.message || "Gemini API request failed."
      });
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      console.error("Gemini returned no response:", data);

      return res.status(502).json({
        error: "Gemini did not return a response. Please try again."
      });
    }

    return res.json({ reply });

  } catch (error) {
    console.error("GEMINI SERVER ERROR:", error);

    return res.status(500).json({
      error: "The AI could not respond. Please check the server logs."
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Muqaddas AI Learning Assistant running on port ${PORT}`);
  console.log("AI Provider: Google Gemini");
  console.log(`AI Model: ${GEMINI_MODEL}`);
});
