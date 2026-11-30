'use strict';

/**
 * Chat backend for the Sakhi Assistant.
 *
 * The assistant is AI-only - there is no local keyword knowledge base. Pick a
 * provider with LLM_PROVIDER (default 'pollinations', which needs no key):
 *
 *   pollinations  free shared AI, no key needed (rate-limited per IP)
 *   openai        needs LLM_API_KEY
 *   groq          needs LLM_API_KEY
 *   openrouter    needs LLM_API_KEY
 *   anthropic     needs LLM_API_KEY
 *   gemini        needs LLM_API_KEY
 *   off           no AI call at all (the assistant will report it is unavailable)
 *
 * If the configured provider is unreachable, rate-limited or slow, and it is
 * not 'off', the server retries once on Pollinations before admitting defeat.
 * The endpoint says so plainly rather than inventing an answer.
 *
 * PRIVACY: with any external provider the user's question leaves this server and
 * goes to that provider. Set LLM_PROVIDER=off to disable the assistant entirely.
 */

const PROVIDER = String(process.env.LLM_PROVIDER || 'pollinations').toLowerCase();
const FALLBACK_PROVIDER = 'pollinations';
const KEY = process.env.LLM_API_KEY || '';
const MODEL = process.env.LLM_MODEL || '';
const TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 12000);

const SYSTEM_PROMPT =
  'You are Sakhi Assistant, a calm, practical safety assistant for women in India. ' +
  'Give short, concrete, actionable steps. Never blame the user. Mention the relevant ' +
  'Indian helpline or law when useful (112 emergency, 181 women helpline, 1091, 1930 cyber). ' +
  'You are not a lawyer or a doctor: for serious matters, advise contacting the police, ' +
  'a lawyer, or a doctor. Keep answers under 120 words.';

/* ---------- provider registry ---------- */
const PROVIDERS = {
  openai: {
    models: () => (MODEL ? [MODEL] : ['gpt-4o-mini']),
    request: (model, system, user) => ({
      url: 'https://api.openai.com/v1/chat/completions',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
      body: {
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: 0.3,
        max_tokens: 400
      }
    }),
    parse: (d) => d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content
  },

  groq: {
    models: () => (MODEL ? [MODEL] : ['openai/gpt-oss-20b', 'openai/gpt-oss-120b']),
    request: (model, system, user) => ({
      url: 'https://api.groq.com/openai/v1/chat/completions',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
      body: {
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: 0.3,
        max_tokens: 400
      }
    }),
    parse: (d) => d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content
  },

  openrouter: {
    models: () => (MODEL ? [MODEL] : ['meta-llama/llama-3.1-8b-instruct:free']),
    request: (model, system, user) => ({
      url: 'https://openrouter.ai/api/v1/chat/completions',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + KEY,
        'HTTP-Referer': 'https://github.com/balajitharun-cloud/sakhi-shield',
        'X-Title': 'Sakhi Shield'
      },
      body: {
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: 0.3,
        max_tokens: 400
      }
    }),
    parse: (d) => d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content
  },

  anthropic: {
    models: () => (MODEL ? [MODEL] : ['claude-3-5-haiku-latest']),
    request: (model, system, user) => ({
      url: 'https://api.anthropic.com/v1/messages',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': KEY,
        'anthropic-version': '2023-06-01'
      },
      body: { model, system, max_tokens: 400, messages: [{ role: 'user', content: user }] }
    }),
    parse: (d) => d && d.content && d.content[0] && d.content[0].text
  },

  gemini: {
    models: () => (MODEL ? [MODEL] : ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-2.0-flash']),
    request: (model, system, user) => ({
      // New AI Studio 'Auth keys' (AQ.) are only accepted via the header,
      // so never pass the key as a query parameter.
      url: 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 400 }
      }
    }),
    parse: (d) => d && d.candidates && d.candidates[0] && d.candidates[0].content &&
                   d.candidates[0].content.parts && d.candidates[0].content.parts[0].text
  },

  // The free, keyless Classic API (text.pollinations.ai). The anonymous tier
  // serves one model per IP at a low per-minute rate, so models are tried in
  // turn and a 402/429 just moves on to the next one.
  pollinations: {
    keyless: true,
    models: () => (MODEL ? [MODEL] : ['openai-fast', 'gpt-oss-20b']),
    request: (model, system, user) => ({
      url: 'https://text.pollinations.ai/openai',
      headers: { 'Content-Type': 'application/json' },
      body: {
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature: 0.3,
        max_tokens: 400
      }
    }),
    parse: (d) => d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content
  }
};

function providerReady(name) {
  const prov = String(name || PROVIDER);
  if (prov === 'off') return false;
  const p = PROVIDERS[prov];
  if (!p) return false;
  return p.keyless ? true : Boolean(KEY);
}

const llmConfigured = providerReady();

const UNAVAILABLE =
  'The assistant could not reach its AI service just now - the free shared service may be busy. ' +
  'Please try again in a moment.';

/* ---------- emergency triage ---------- */
// A fast, local classifier that runs BEFORE (and independent of) the LLM, so a
// scary situation gets one-tap actions even if the AI is slow or offline.
const EMERGENCY_RE = new RegExp(
  'being followed|following me|is behind|attacked|attacking|he hit|hitting me|' +
  'grabbed|grabbing|touching me|touched me|dragging|dragged|choking|choke|' +
  'knife|gun|weapon|rape|raping|molest|kidnap|abduct|broke into|breaking into|' +
  'outside my (house|door|room)|in my (house|room)|help me( right)? now|please help|' +
  'stalking me( now| right now)?|cornered|trapped|not letting me (go|leave)', 'i');
const ELEVATED_RE = new RegExp(
  'unsafe|scared|afraid|frightened|creepy|harass|harrass|stalker|stalking|' +
  'threaten|threats|abuse|abusive|blackmail|leaked|sexted|indecent|obscene|' +
  'uncomfortable|danger|followed', 'i');

const ACTIONS = {
  emergency: ['call112', 'sos', 'location', 'record', 'helplines'],
  elevated:  ['call112', 'location', 'helplines'],
  normal:    []
};

// Returns { urgency, actions } for a message. Pure and synchronous on purpose.
function triage(message) {
  const m = String(message || '');
  const urgency = EMERGENCY_RE.test(m) ? 'emergency'
    : ELEVATED_RE.test(m) ? 'elevated' : 'normal';
  return { urgency, actions: ACTIONS[urgency] };
}

/* ---------- AI call ---------- */
// One attempt with a single provider. Resolves with the reply text, or null
// when the provider is not configured, unreachable, rate-limited or slow.
async function askProvider(name, system, user, lang, opts) {
  const o = opts || {};
  if (!providerReady(name)) return null;
  const p = PROVIDERS[name];
  const langName = { en: 'English', hi: 'Hindi', kn: 'Kannada' }[lang] || 'English';
  const sys = system + ' Reply in ' + langName + '.';
  const maxTokens = o.maxTokens || 400;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), o.timeout || TIMEOUT_MS);
  try {
    // A provider may implement its own call(); otherwise use request + parse.
    if (typeof p.call === 'function') {
      return await p.call(sys, user, controller.signal);
    }
    // Providers retire model ids on a schedule, so try each in turn and only
    // give up when they all fail.
    let lastStatus = null;
    for (const model of p.models()) {
      const req = p.request(model, sys, user);
      if (req.body && req.body.max_tokens) req.body.max_tokens = maxTokens;
      if (req.body && req.body.maxOutputTokens) req.body.maxOutputTokens = maxTokens;
      const res = await fetch(req.url, {
        method: 'POST',
        headers: req.headers,
        body: JSON.stringify(req.body),
        signal: controller.signal
      });
      if (!res.ok) {
        lastStatus = res.status;
        console.error('[chat] ' + name + ' ' + model + ' HTTP ' + res.status);
        if (res.status === 404 || res.status === 402 || res.status === 429) continue; // try the next model
        return null;
      }
      const data = await res.json();
      const text = p.parse(data);
      if (text) return String(text).trim();
    }
    if (lastStatus) console.error('[chat] ' + name + ' exhausted its model list');
    return null;
  } catch (e) {
    console.error('[chat] ' + name + ' failed: ' + e.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Generic single-turn call used by the assistant and the other AI features.
// A keyed provider that is missing, unreachable or rate-limited gets one free
// retry on Pollinations, so the features keep working without any key at all.
async function ask(system, user, lang, opts) {
  const primary = await askProvider(PROVIDER, system, user, lang, opts);
  if (primary) return primary;
  if (PROVIDER !== FALLBACK_PROVIDER && PROVIDER !== 'off') {
    return askProvider(FALLBACK_PROVIDER, system, user, lang, opts);
  }
  return null;
}

async function answer(message, lang) {
  const ai = await ask(SYSTEM_PROMPT, message, lang);
  if (ai) return { reply: ai, source: 'ai', provider: PROVIDER };
  return { reply: UNAVAILABLE, source: 'unavailable', provider: PROVIDER };
}

module.exports = { answer, ask, triage, llmConfigured, provider: PROVIDER, PROVIDERS };
