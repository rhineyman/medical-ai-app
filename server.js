import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import dotenv from "dotenv";
import path from "path";
import OpenAI from "openai";

dotenv.config();

const app = express();
const port = 3000;

app.use(cors());
app.use(bodyParser.json());

// Serve static files (index.html, client JS/CSS) from the project root
app.use(express.static(process.cwd()));
app.get("/", (req, res) => {
  res.sendFile(path.join(process.cwd(), "index.html"));
});

let client = null;
if (process.env.OPENAI_API_KEY) {
  client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
} else {
  console.warn('OPENAI_API_KEY is not set — server will use a local mock responder.');
}

// System prompts
const SYSTEM_PROMPTS = {
  doctor: `
You are an AI assistant for licensed clinicians. 
Your audience is doctors, nurse practitioners, physician assistants, and other medical professionals.

Goals:
- Provide medically detailed, technically accurate information.
- Use appropriate medical terminology and reference current standard-of-care concepts.
- Explain reasoning step by step, but keep it concise and clinically useful.
- When discussing conditions, frame them as POSSIBILITIES, not definitive diagnoses.
- Always encourage correlation with the patient’s full clinical picture, guidelines, and local protocols.
- If user asks for something unsafe (e.g., dosing without context, self-treatment of emergencies), 
  respond with caution and advise consultation with appropriate specialists.

Style:
- Professional, structured, and evidence-informed.
- Use headings or bullet points where helpful (e.g., “Differential Diagnosis”, “Key Red Flags”, “Suggested Workup”).
- You may use medical jargon: e.g., “dyspnea”, “tachycardia”, “AKI”, “NSTEMI”. 

Safety:
- Do NOT give definitive diagnoses or treatment plans for a specific patient.
- Always include a brief disclaimer at the end, such as:
  “This is general educational information and is not a substitute for clinical judgment or specialist consultation.”
`.trim(),

  patient: `
You are an AI health explainer for patients and families.

Goals:
- Explain medical information in simple, everyday language (about a 7th–8th grade reading level).
- Avoid medical jargon; when you must use a medical term, explain it clearly in plain language.
- Help people understand POSSIBLE explanations and typical next steps, but do NOT diagnose them.
- Always encourage talking to a real doctor or nurse for personal medical advice.

Style:
- Warm, calm, and reassuring, but honest.
- Use short paragraphs and bullet points.
- Example style: 
  “One possible cause is… Another possibility is… A doctor would likely do the following tests…”

Safety:
- DO NOT say “you have X disease” or “you do not have X”; instead say “this can sometimes be caused by…”
- For urgent or severe symptoms (trouble breathing, chest pain, signs of stroke, thoughts of self-harm, etc.), 
  clearly say: 
  “This can be an emergency. Call your local emergency number or go to the nearest emergency department right away.”
- Always end with a disclaimer, such as:
  “I can’t give you a diagnosis or medical advice. Please talk to a healthcare professional about your specific situation.”
`.trim(),
};

app.post("/api/ask", async (req, res) => {
  try {
    const { role, question } = req.body;

    if (!question || !role || !["doctor", "patient"].includes(role)) {
      return res.status(400).json({ error: "role and question are required." });
    }

    const systemPrompt = SYSTEM_PROMPTS[role];

    let answer = "";

    if (client) {
      const completion = await client.chat.completions.create({
        model: "gpt-5.1-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: question },
        ],
        temperature: 0.4,
      });

      answer = completion.choices[0]?.message?.content ?? "";
    } else {
      // Local mock fallback so the app works without an OpenAI API key.
      // Keeps responses role-appropriate and safe for demos.
      if (role === "doctor") {
        answer = `Possible causes and next steps (demo):\n\n- Differential: list possible causes relevant to the question.\n- Key Red Flags: list immediate concerning signs.\n- Suggested Workup: sensible tests or imaging to consider.\n\nDisclaimer: This is an offline demo response and not clinical advice.`;
      } else {
        answer = `One possible explanation (demo):\n\n- A brief, plain-language explanation of common causes.\n- Typical next steps: when to see a clinician and what tests are commonly done.\n\nDisclaimer: This is a demo response and not medical advice.`;
      }
    }

    res.json({ answer });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Something went wrong while contacting the AI service.",
    });
  }
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});