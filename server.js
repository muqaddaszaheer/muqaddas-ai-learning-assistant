
require("dotenv").config();

const express = require("express");
const path = require("path");
const OpenAI = require("openai");

const app = express();
const PORT = process.env.PORT || 3000;

const HF_MODEL =
  process.env.HF_MODEL || "meta-llama/Llama-3.1-8B-Instruct";

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const SYSTEM_PROMPT = `
You are "Muqaddas AI Learning Assistant", a friendly, professional and patient AI tutor created by Muqaddas Zaheer Ahmad for the FlyRank AI Fluency capstone.

Your purpose is to help beginner students learn Artificial Intelligence, Machine Learning, Python and programming.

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

function getClient() {
  const token = process.env.HF_TOKEN;

  if (!token) {
    throw new Error("HF_TOKEN is missing. Add it in Vercel Environment Variables.");
  }

  return new OpenAI({
    baseURL: "https://router.huggingface.co/v1",
    apiKey: token,
    timeout: 30000,
    maxRetries: 2
  });
}

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    provider: "Hugging Face",
    model: HF_MODEL,
    hasApiKey: Boolean(process.env.HF_TOKEN)
  });
});

// AI chat
app.post("/api/chat", async (req, res) => {
  try {
    if (!process.env.HF_TOKEN) {
      return res.status(500).json({
        error: "Hugging Face token is missing. Add HF_TOKEN in Vercel."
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

    const client = getClient();

    const response = await client.chat.completions.create({
      model: HF_MODEL,
      messages: [
        {
          role: "system",
          content: SYSTEM_PROMPT
        },
        ...messages
      ],
      max_tokens: 500,
      temperature: 0.5
    });

    const reply =
      response.choices?.[0]?.message?.content?.trim();

    if (!reply) {
      return res.status(502).json({
        error: "The AI provider returned an empty response. Please try again."
      });
    }

    return res.json({ reply });

  } catch (error) {
    console.error("HUGGING FACE API ERROR:", {
      message: error.message,
      status: error.status,
      code: error.code,
      type: error.type
    });

    if (error.status === 401 || error.status === 403) {
      return res.status(error.status).json({
        error: "Hugging Face authentication failed. Check your HF_TOKEN and permissions."
      });
    }

    if (error.status === 429) {
      return res.status(429).json({
        error: "The AI service is busy or its usage limit has been reached. Please try again later."
      });
    }

    if (error.status === 404) {
      return res.status(502).json({
        error: "The selected model or API endpoint is unavailable. Check HF_MODEL."
      });
    }

    if (error.status === 503) {
      return res.status(503).json({
        error: "The AI model is currently unavailable. Please try again shortly."
      });
    }

    return res.status(500).json({
      error: "The AI could not respond. Please check the server logs."
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Muqaddas AI Learning Assistant running on port ${PORT}`);
  console.log(`AI Provider: Hugging Face`);
  console.log(`AI Model: ${HF_MODEL}`);
});
