const assert = require('node:assert/strict');
const http = require('node:http');
const { after, before, test } = require('node:test');

let server;
let llm;
let requests;

before(async () => {
  requests = [];
  server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
      requests.push({ url: req.url, headers: req.headers, body });
      res.setHeader('content-type', 'application/json');

      if (req.url.endsWith(':embedContent')) {
        res.end(JSON.stringify({ embedding: { values: [0.25, 0.5, 0.75] } }));
      } else {
        res.end(JSON.stringify({
          choices: [{ message: { content: '{"added":["new"],"removed":[],"toneShifts":[],"structural":[]}' } }],
          usage: { completion_tokens: 7 },
        }));
      }
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  const origin = `http://127.0.0.1:${server.address().port}`;
  process.env.LLM_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.CHAT_MODELS = 'gemini-test';
  process.env.EMBEDDING_MODEL = 'gemini-embedding-test';
  process.env.GEMINI_OPENAI_BASE_URL = `${origin}/v1beta/openai/`;
  process.env.GEMINI_API_BASE_URL = `${origin}/v1beta`;

  llm = require('../lib/llm');
});

after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

test('requires a Gemini API key without exposing it', async () => {
  const apiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await assert.rejects(
      llm.chat({ model: 'gemini-test', user: 'test' }),
      { message: 'GEMINI_API_KEY is not set. Add it to backend/.env and restart the server.', status: 503 }
    );
    assert.equal(llm.isLLMConfigured(), false);
  } finally {
    process.env.GEMINI_API_KEY = apiKey;
  }
});

test('uses Gemini-compatible chat and semantic embedding APIs', async () => {
  const completion = await llm.chat({
    model: 'gemini-test',
    system: 'Be concise.',
    user: 'Compare these responses.',
    json: true,
  });
  assert.equal(completion.tokens, 7);
  assert.match(completion.text, /"added"/);

  const vector = await llm.getEmbedding('A prompt response.');
  assert.deepEqual(vector, [0.25, 0.5, 0.75]);

  const chatRequest = requests.find(request => request.url.includes('/chat/completions'));
  assert.equal(chatRequest.headers.authorization, 'Bearer test-key');
  assert.equal(chatRequest.body.model, 'gemini-test');
  assert.equal(chatRequest.body.response_format.type, 'json_object');

  const embeddingRequest = requests.find(request => request.url.endsWith(':embedContent'));
  assert.equal(embeddingRequest.headers['x-goog-api-key'], 'test-key');
  assert.equal(embeddingRequest.body.model, 'models/gemini-embedding-test');
  assert.equal(embeddingRequest.body.content.parts[0].text, 'A prompt response.');
  assert.equal(embeddingRequest.body.taskType, 'SEMANTIC_SIMILARITY');
});

test('keeps cosine similarity within the dashboard score range', () => {
  assert.equal(llm.cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(llm.cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(llm.cosineSimilarity([1, 0], [-1, 0]), 0);
});
