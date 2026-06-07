// ============================================================================
// server.js — backend minimale, autonomo, per Booking Alternatives.
// Gira da solo: non dipende da SummarizeIN.
//
//   GET  /health           -> { ok: true }            (controllo "sei vivo?")
//   POST /similar {query}  -> { ok:true, data:{ season, alternatives:[{name,why}] } }
//
// La chiave Groq si legge da .env (GROQ_API_KEY). Mai nel codice.
// ============================================================================

require("dotenv").config();
const express = require("express");

const app = express();
app.use(express.json());

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = process.env.GROQ_SMART_MODEL || "llama-3.3-70b-versatile"; // usa il tuo modello SMART

const SYSTEM = `Sei un esperto di viaggi italiano. Dato il nome di una destinazione che l'utente sta cercando su Booking, proponi 3 destinazioni ALTERNATIVE simili.

Rispondi SOLO con JSON valido in questa forma esatta, senza testo o markdown attorno:
{"season":"...","alternatives":[{"name":"...","why":"..."},{"name":"...","why":"..."},{"name":"...","why":"..."}]}

Regole:
- Le alternative devono essere simili per TIPO di viaggio (mare / montagna / citta d'arte / enogastronomia / lago / terme...), atmosfera e fascia di prezzo.
- "name": una destinazione reale e cercabile su Booking (citta o area geografica), DIVERSA da quella di input.
- "why": una sola frase sul perche e simile.
- "season": nota breve e SOFT sui periodi piu economici o tranquilli, SENZA numeri o percentuali inventate.
- Tutto in italiano.`;

app.get("/health", (_req, res) => res.json({ ok: true }));

app.post("/similar", async (req, res) => {
  const query = ((req.body && req.body.query) || "").toString().trim();
  if (!query) return res.status(400).json({ ok: false, error: "query mancante" });

  if (!process.env.GROQ_API_KEY) {
    return res.status(500).json({ ok: false, error: "GROQ_API_KEY non impostata nel file .env" });
  }

  try {
    const r = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.5,
        response_format: { type: "json_object" }, // se il modello non lo supporta, rimuovi questa riga
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `Destinazione cercata: ${query}` }
        ]
      })
    });

    if (!r.ok) {
      const t = await r.text();
      return res.status(502).json({ ok: false, error: `Groq HTTP ${r.status}: ${t.slice(0, 200)}` });
    }

    const j = await r.json();
    const raw = j.choices?.[0]?.message?.content || "";
    const data = JSON.parse(raw.replace(/```json|```/g, "").trim());

    if (!Array.isArray(data.alternatives) || !data.alternatives.length) {
      throw new Error("campo 'alternatives' assente o vuoto");
    }
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Backend attivo su http://localhost:${PORT}`));
