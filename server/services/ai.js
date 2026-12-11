// The ONLY file that talks to the Claude API. The key stays on the server, never in the browser.
require('dotenv').config({ quiet: true });
const mod = require('@anthropic-ai/sdk');
const Anthropic = mod.default || mod;
const { httpError } = require('./utils');

const MODEL = process.env.AI_MODEL || 'claude-sonnet-5-5';
const MOCK = ['1', 'true'].includes(String(process.env.AI_MOCK).toLowerCase());

let client = null;
function getClient() {
  if (!client) {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw httpError(500, 'ANTHROPIC_API_KEY is missing in .env (or set AI_MOCK=1 to test without AI)');
    }
    client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return client;
}

// Plain-text answer. `kind` + `mockData` are only used in mock mode.
async function askClaude({ system, userContent, maxTokens = 1500, kind, mockData }) {
  if (MOCK) return require('./mockAi')[kind](mockData || {});
  const api = getClient();
  try {
    const res = await api.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: userContent }],
    });
    return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  } catch (err) {
    console.error('[AI error]', err.status || '', err.message);
    throw httpError(503, 'AI service is busy or unavailable. Please try again.');
  }
}

// Pulls a JSON object/array out of the AI reply (handles ```json fences and extra words)
function extractJson(text) {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const starts = [cleaned.indexOf('{'), cleaned.indexOf('[')].filter((i) => i >= 0);
  if (!starts.length) throw new Error('No JSON found in AI reply');
  const start = Math.min(...starts);
  const end = Math.max(cleaned.lastIndexOf('}'), cleaned.lastIndexOf(']'));
  return JSON.parse(cleaned.slice(start, end + 1));
}

// JSON answer, with one automatic retry if the AI returns broken JSON
async function askClaudeJSON(opts) {
  if (MOCK) return require('./mockAi')[opts.kind](opts.mockData || {});
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const system =
      opts.system +
      (attempt === 1 ? '\n\nIMPORTANT: Your last reply was not valid JSON. Reply with ONLY the JSON object, nothing else.' : '');
    const text = await askClaude({ ...opts, system });
    try {
      return extractJson(text);
    } catch (e) {
      lastErr = e;
    }
  }
  throw httpError(502, 'AI returned an unreadable answer. Please try again. (' + lastErr.message + ')');
}

module.exports = { askClaude, askClaudeJSON, extractJson, MODEL, MOCK };
