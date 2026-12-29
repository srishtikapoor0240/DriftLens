const OpenAI = require('openai');

const LLM_PROVIDER = process.env.LLM_PROVIDER || 'openai';
if (!['gemini', 'openai'].includes(LLM_PROVIDER)) {
  throw new Error('LLM_PROVIDER must be "gemini" or "openai".');
}

const GEMINI_OPENAI_BASE_URL = process.env.GEMINI_OPENAI_BASE_URL
  || 'https://generativelanguage.googleapis.com/v1beta/openai/';
const GEMINI_API_BASE_URL = process.env.GEMINI_API_BASE_URL
  || 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_CHAT_MODELS = LLM_PROVIDER === 'gemini'
  ? 'gemini-3.5-flash-lite'
  : 'gpt-4o-mini,gpt-4o,gpt-4-turbo,gpt-3.5-turbo';
const CHAT_MODELS = (process.env.CHAT_MODELS || DEFAULT_CHAT_MODELS)
  .split(',').map(m => m.trim()).filter(Boolean);
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL
  || (LLM_PROVIDER === 'gemini' ? 'gemini-embedding-001' : 'text-embedding-3-small');

// Created on first use so the server can still start (and serve saved data)
// when no API key is configured.
let client = null;
function getApiKey() {
  return LLM_PROVIDER === 'gemini'
    ? process.env.GEMINI_API_KEY
    : process.env.OPENAI_API_KEY;
}

function requireApiKey() {
  const apiKey = getApiKey();
  if (!apiKey) {
    const keyName = LLM_PROVIDER === 'gemini' ? 'GEMINI_API_KEY' : 'OPENAI_API_KEY';
    const err = new Error(`${keyName} is not set. Add it to backend/.env and restart the server.`);
    err.status = 503;
    throw err;
  }
  return apiKey;
}

function isLLMConfigured() {
  return Boolean(getApiKey());
}

function getClient() {
  const apiKey = requireApiKey();
  if (!client) {
    client = new OpenAI({
      apiKey,
      ...(LLM_PROVIDER === 'gemini' && {
        baseURL: GEMINI_OPENAI_BASE_URL,
      }),
    });
  }
  return client;
}

// Returns the model to use, or throws a 400 for models this backend can't call
function resolveModel(model) {
  if (!model) return CHAT_MODELS[0];
  if (!CHAT_MODELS.includes(model)) {
    const err = new Error(`Unsupported model "${model}". Available: ${CHAT_MODELS.join(', ')}`);
    err.status = 400;
    throw err;
  }
  return model;
}

async function chat({ model, system, user, maxTokens = 500, temperature, json = false }) {
  const messages = [];
  if (system) messages.push({ role: 'system', content: system });
  messages.push({ role: 'user', content: user });

  const res = await getClient().chat.completions.create({
    model,
    messages,
    max_tokens: maxTokens,
    ...(temperature !== undefined && { temperature }),
    ...(json && { response_format: { type: 'json_object' } }),
  });
  return {
    text:   res.choices[0]?.message?.content ?? '',
    tokens: res.usage?.completion_tokens ?? 0,
  };
}

async function getEmbedding(text) {
  if (LLM_PROVIDER === 'gemini') {
    const apiKey = requireApiKey();
    const response = await fetch(
      `${GEMINI_API_BASE_URL}/models/${encodeURIComponent(EMBEDDING_MODEL)}:embedContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          model: `models/${EMBEDDING_MODEL}`,
          content: { parts: [{ text: (text || ' ').slice(0, 8000) }] },
          taskType: 'SEMANTIC_SIMILARITY',
        }),
        signal: AbortSignal.timeout(60_000),
      }
    );
    if (!response.ok) {
      const err = new Error(`Gemini embeddings request failed (HTTP ${response.status}).`);
      err.status = 502;
      throw err;
    }
    const data = await response.json();
    const values = data.embedding?.values;
    if (!Array.isArray(values) || !values.length || values.some(value => !Number.isFinite(value))) {
      const err = new Error('Gemini embeddings response did not contain a valid vector.');
      err.status = 502;
      throw err;
    }
    return values;
  }

  const res = await getClient().embeddings.create({
    model: EMBEDDING_MODEL,
    input: (text || ' ').slice(0, 8000)  // max input length
  });
  return res.data[0].embedding;
}

function cosineSimilarity(a, b) {
  const dot  = a.reduce((sum, ai, i) => sum + ai * b[i], 0);
  const magA = Math.sqrt(a.reduce((s, x) => s + x * x, 0));
  const magB = Math.sqrt(b.reduce((s, x) => s + x * x, 0));
  return magA && magB ? Math.max(0, Math.min(1, dot / (magA * magB))) : 0;
}

module.exports = {
  LLM_PROVIDER,
  CHAT_MODELS,
  EMBEDDING_MODEL,
  isLLMConfigured,
  resolveModel,
  chat,
  getEmbedding,
  cosineSimilarity,
};
