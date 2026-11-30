'use strict';

/**
 * AI features that go beyond the chat assistant. All of them ride on the same
 * provider plumbing as chat.js (the LLM_* environment variables), so there is
 * one key and one place where the provider is configured.
 *
 *  - draftComplaint: turn an incident told in plain words into F.I.R. fields
 *  - coach: personalised safety advice for a situation
 *  - caseSummary: merge several incident notes into a police-ready timeline
 *
 * Every function resolves with { source: 'ai', ... } on success or
 * { source: 'unavailable' } when no provider is configured or reachable -
 * callers must show that plainly instead of inventing content.
 */

const chat = require('./chat');

const UNAVAILABLE = chat.UNAVAILABLE || 'The AI service is not available right now.';

function langName(lang) {
  return { en: 'English', hi: 'Hindi', kn: 'Kannada' }[lang] || 'English';
}

// Pull the first JSON object out of a model reply (models like to wrap things
// in ```json fences or add a sentence of apology). Tries each closing brace
// from the last one back, so trailing prose with a stray '}' cannot break it.
function extractJson(text) {
  const s = String(text || '');
  const start = s.indexOf('{');
  if (start < 0) return null;
  for (let end = s.lastIndexOf('}'); end > start; end = s.lastIndexOf('}', end - 1)) {
    try { return JSON.parse(s.slice(start, end + 1)); } catch (e) { /* try a shorter object */ }
  }
  return null;
}

function field(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

/* ---------- 1. F.I.R. drafter ---------- */
const DRAFT_FIELDS = [
  'offence', 'act', 'when', 'place', 'people', 'accusedAddress',
  'witnesses', 'property', 'injury', 'description', 'action', 'delay', 'earlier'
];

async function draftComplaint(text, lang) {
  const t = String(text || '').trim();
  if (!t) return { source: 'invalid', error: 'Describe what happened first.' };

  const system =
    'You help a woman in India turn what she saw and felt into the fields of a formal ' +
    'First Information Report complaint sheet. Use ONLY the facts she gave you - never ' +
    'invent names, times, places or details. Write the description as a calm first-person ' +
    'narrative in chronological order. Suggest the most likely nature of offence from: ' +
    'stalking/following, physical assault, sexual harassment, domestic violence, ' +
    'cyber harassment/online abuse, criminal intimidation/threats, eve-teasing/obscene behaviour, other. ' +
    'Do not guess BNS/IPC sections unless she names one; leave act empty otherwise. ' +
    'In "missing" list up to 5 short questions about important facts she did not provide. ' +
    'Answer with ONLY a JSON object with these keys: offence, act, when, place, people, ' +
    'accusedAddress, witnesses, property, injury, description, action, missing. ' +
    '"action" is one of: Register an FIR, Take legal action against the offender, ' +
    'Protection order, Mediation / counselling. "missing" is an array of strings. ' +
    'Leave a key "" (empty string) when the user did not say.';

  const out = await chat.ask(system, t, lang, { maxTokens: 900, timeout: 20000 });
  if (!out) return { source: 'unavailable', error: UNAVAILABLE };

  const j = extractJson(out);
  if (!j) return { source: 'unavailable', error: UNAVAILABLE };

  const draft = {};
  DRAFT_FIELDS.forEach((k) => { draft[k] = field(j[k], k === 'description' ? 4000 : 200); });
  const missing = Array.isArray(j.missing)
    ? j.missing.filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim().slice(0, 160)).slice(0, 5)
    : [];
  return { source: 'ai', draft, missing };
}

/* ---------- 2. Personalised safety coach ---------- */
async function coach(situation, note, lang) {
  const s = String(situation || '').trim().slice(0, 120);
  if (!s) return { source: 'invalid', error: 'Pick a situation first.' };
  const n = String(note || '').trim().slice(0, 500);

  const system =
    'You are a practical personal-safety coach for women in India. Give 4 to 6 short, ' +
    'concrete tips for the situation described - things she can actually do before or ' +
    'during it, not advice about what to wear or how to behave. Mention a Sakhi Shield ' +
    'feature when it genuinely fits (SOS with live location, check-in timer, fake call, ' +
    'evidence recording, trusted contacts, 112). Number the tips. Keep the whole answer ' +
    'under 150 words. Never blame her.';

  const user = 'Situation: ' + s + (n ? '\nExtra context: ' + n : '');
  const out = await chat.ask(system, user, lang, { maxTokens: 500 });
  if (!out) return { source: 'unavailable', error: UNAVAILABLE };
  return { source: 'ai', advice: String(out).trim().slice(0, 3000) };
}

/* ---------- 3. Case summary from incident notes ---------- */
const MAX_ENTRIES = 20;

async function caseSummary(entries, lang) {
  const list = (Array.isArray(entries) ? entries : [])
    .map((e) => String(e || '').trim().slice(0, 1500))
    .filter(Boolean)
    .slice(0, MAX_ENTRIES);
  if (!list.length) return { source: 'invalid', error: 'Add at least one incident note.' };

  const system =
    'You prepare a concise case summary that a woman can hand to the police, a lawyer or ' +
    'a support organisation in India. From the incident notes she gives you, produce: ' +
    '(1) a one-paragraph overview, (2) a chronological timeline as a numbered list using ' +
    'only the dates/times she gave (write "date not known" rather than guessing), and ' +
    '(3) a short "Points for the police" list of facts and patterns worth noting. ' +
    'Use ONLY her facts. Keep the whole answer under 350 words.';

  const user = list.map((e, i) => 'Incident ' + (i + 1) + ':\n' + e).join('\n\n');
  const out = await chat.ask(system, user, lang, { maxTokens: 900, timeout: 20000 });
  if (!out) return { source: 'unavailable', error: UNAVAILABLE };
  return { source: 'ai', summary: String(out).trim().slice(0, 6000) };
}

module.exports = { draftComplaint, coach, caseSummary };
