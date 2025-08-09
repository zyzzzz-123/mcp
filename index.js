import express from "express";
import fetch from "node-fetch";

const app = express();
app.use(express.json());

// health check
app.get("/", (_req, res) => res.json({ ok: true }));

// secure helper
function checkSecret(req) {
  const incoming = req.headers["x-secret-token"] || req.headers["x-secret"];
  return incoming && process.env.SECRET_TOKEN && incoming === process.env.SECRET_TOKEN;
}

/**
 * POST /news
 * body: { topic: string, max_results?: number }
 * headers: x-secret-token: <YOUR_SECRET_TOKEN>
 */
app.post("/news", async (req, res) => {
  try {
    if (!checkSecret(req)) return res.status(401).json({ error: "unauthorized" });

    const topic = (req.body?.topic || "").toString().trim();
    const max = Math.min(Math.max(Number(req.body?.max_results || 5), 1), 8);

    if (!topic) return res.status(400).json({ error: "topic required" });
    if (!process.env.TAVILY_API_KEY) return res.status(500).json({ error: "server missing TAVILY_API_KEY" });

    const r = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.TAVILY_API_KEY}`
      },
      body: JSON.stringify({
        query: topic,
        max_results: max,
        include_answer: false,
        search_depth: "basic"
      })
    });

    const data = await r.json();

    // normalize a compact payload for the assistant
    const results = (data.results || []).slice(0, max).map(x => ({
      title: x.title,
      url: x.url,
      source: x.source ?? new URL(x.url).hostname
    }));

    // keep it short; model will do the joking/styling per your prompt
    return res.json({
      topic,
      results
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "internal_error" });
  }
});

const port = process.env.PORT || 8080;
app.listen(port, () => console.log(`listening on ${port}`));
