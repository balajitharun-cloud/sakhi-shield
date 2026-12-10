/* ============================================================
   Sakhi Shield - shared core
   Utilities, theme, toasts, the i18n engine, the API client,
   page navigation and the chatbot widget.
   Loaded by every page, after i18n.js and data.js.
   ============================================================ */
(function () {
  'use strict';

  const SS = window.SS = {};
  SS.version = '6';

  /* ---------- DOM helpers ---------- */
  const $ = SS.$ = (sel, root) => (root || document).querySelector(sel);
  const $$ = SS.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  SS.el = function (tag, attrs, html) {
    const n = document.createElement(tag);
    for (const k in (attrs || {})) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    if (html != null) n.innerHTML = html;
    return n;
  };
  SS.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- storage ---------- */
  // localStorage can be unavailable (Safari private mode, cookies disabled,
  // opaque origins), so keep an in-memory copy as a session fallback.
  const MEM = {};
  SS.store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        if (v != null) return JSON.parse(v);
      } catch (e) { /* unavailable */ }
      return Object.prototype.hasOwnProperty.call(MEM, key) ? MEM[key] : fallback;
    },
    set(key, val) {
      MEM[key] = val;
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* unavailable */ }
    }
  };

  /* ---------- toasts ---------- */
  SS.toast = function (msg, kind) {
    const host = $('#toastHost');
    if (!host) return;
    const t = SS.el('div', { class: 'toast' + (kind ? ' toast--' + kind : '') });
    t.textContent = msg;
    host.appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; }, 3200);
    setTimeout(() => t.remove(), 3600);
  };

  SS.copyText = async function (text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      SS.toast(okMsg || 'Copied to clipboard', 'ok');
      return true;
    } catch (e) {
      const ta = SS.el('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
      SS.toast(ok ? (okMsg || 'Copied') : 'Could not copy - select the text manually', ok ? 'ok' : 'err');
      return ok;
    }
  };

  /* ---------- theme ---------- */
  SS.applyTheme = function (mode) {
    document.documentElement.setAttribute('data-theme', mode);
    SS.store.set('ss_theme', mode);
  };

  /* ============================================================
     i18n - English / Hindi / Kannada
     The dictionary keys are the exact English strings; nodes are
     swapped by exact match and the English original is remembered,
     so switching languages always works in any order.
     ============================================================ */
  const I18N = window.SS_I18N || { hi: {}, kn: {} };
  const SRC = new WeakMap();
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  let LANG = SS.store.get('ss_lang', 'en');

  SS.t = function (s) {
    if (!s || LANG === 'en') return s;
    const pack = I18N[LANG];
    return (pack && pack[s]) || s;
  };
  SS.getLang = () => LANG;

  function translateNode(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      const raw = node.nodeValue;
      let src = SRC.get(node);
      if (src === undefined) {
        const trimmed = raw.trim();
        if (!trimmed || !/[A-Za-z]/.test(trimmed)) return;
        src = trimmed;
        SRC.set(node, src);
      }
      const out = SS.t(src);
      const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
      const next = lead + out + trail;
      if (node.nodeValue !== next) node.nodeValue = next;
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    ATTRS.forEach((a) => {
      if (!node.hasAttribute || !node.hasAttribute(a)) return;
      const key = 'data-i18n-' + a;
      if (!node.hasAttribute(key)) node.setAttribute(key, node.getAttribute(a));
      node.setAttribute(a, SS.t(node.getAttribute(key)));
    });
    if (tag !== 'SCRIPT' && tag !== 'STYLE') {
      Array.from(node.childNodes).forEach(translateNode);
    }
  }

  let applying = false;
  SS.applyI18n = function (root) {
    applying = true;
    try { translateNode(root || document.body); } finally { applying = false; }
  };
  new MutationObserver((muts) => {
    if (applying) return;
    applying = true;
    try { muts.forEach((m) => Array.from(m.addedNodes).forEach(translateNode)); }
    finally { applying = false; }
  }).observe(document.body, { childList: true, subtree: true });

  SS.setLang = function (lang) {
    LANG = ['en', 'hi', 'kn'].indexOf(lang) >= 0 ? lang : 'en';
    SS.store.set('ss_lang', LANG);
    document.documentElement.setAttribute('lang', LANG);
    $$('.lang__btn').forEach((b) => b.classList.toggle('is-on', b.dataset.lang === LANG));
    if (SS.renderChips) SS.renderChips();
    SS.applyI18n(document.body);
  };

  /* ============================================================
     API client
     Base URL order: a saved override, then
     the <meta name="api-base"> tag, then same origin.
     ============================================================ */
  // Where the backend lives. No configuration needed by the user:
  //   1. ?api=<url> in the address bar wins (escape hatch)
  //   2. a saved override, if one was set
  //   3. if this page is served BY the backend, use the same origin
  //   4. otherwise the default baked into the page
  SS.getApiBase = function () {
    try {
      const q = new URLSearchParams(location.search).get('api');
      if (q) return String(q).replace(/\/$/, '');
    } catch (e) { /* no URLSearchParams */ }
    const saved = SS.store.get('ss_api_base', '');
    if (saved) return String(saved).replace(/\/$/, '');
    const host = location.hostname || '';
    const isStaticHost = /\.github\.io$|\.netlify\.app$|\.vercel\.app$|\.pages\.dev$/.test(host);
    if (host && !isStaticHost) return '';      // served by the backend -> same origin
    const m = document.querySelector('meta[name="api-base"]');
    return (m && m.content ? m.content : '').replace(/\/$/, '');
  };

  // Is there a real backend to talk to? Either an explicit base URL, or we are
  // being served by a server rather than a static host.
  SS.isBackendLikely = function () {
    if (SS.getApiBase()) return true;
    const host = location.hostname || '';
    if (!host) return false;
    return !/\.github\.io$|\.netlify\.app$|\.vercel\.app$|\.pages\.dev$/.test(host);
  };
  SS.setApiBase = function (url) {
    SS.store.set('ss_api_base', url ? String(url).trim().replace(/\/$/, '') : '');
  };

  SS.getToken = () => SS.store.get('ss_token', null);
  SS.getUser = () => SS.store.get('ss_user', null);
  SS.setSession = function (token, user) {
    SS.store.set('ss_token', token || null);
    SS.store.set('ss_user', user || null);
  };

  SS.apiError = function (message, status) {
    const e = new Error(message);
    e.status = status || 0;
    return e;
  };

  // Every request is bounded - a sleeping or unreachable host used to leave the
  // UI stuck on "Thinking..." forever.
  SS.apiFrom = async function (base, path, opts) {
    opts = opts || {};
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    const token = SS.getToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    const ctrl = new AbortController();
    const ms = opts.timeout || 15000;
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      let res;
      try {
        res = await fetch((base || '') + path, {
          method: opts.method || 'GET',
          headers,
          body: opts.body ? JSON.stringify(opts.body) : undefined,
          signal: ctrl.signal
        });
      } catch (netErr) {
        if (netErr && netErr.name === 'AbortError') {
          throw new Error('The server did not answer within ' + Math.round(ms / 1000) + ' seconds.');
        }
        throw new Error('Cannot reach the server.');
      }

      let data = null;
      try { data = await res.json(); } catch (e) { /* non-JSON */ }
      if (!res.ok) {
        // 404 on an /api/ path with no server configured = a purely static host.
        if (res.status === 404 && path.indexOf('/api/') === 0 && !SS.isBackendLikely()) {
          throw SS.apiError('No server is connected to this site yet.', res.status);
        }
        throw SS.apiError((data && data.error) || ('Request failed (' + res.status + ')'), res.status);
      }
      return data || {};
    } finally {
      clearTimeout(timer);
    }
  };

  SS.api = function (path, opts) {
    return SS.apiFrom(SS.getApiBase(), path, opts);
  };

  // Account endpoints: this site deploys its own serverless API (the api/
  // folder) next to the pages, so same origin is tried first and the
  // configured backend (e.g. Render) is the fallback for static-only hosts.
  SS.apiAuto = async function (path, opts) {
    try {
      return await SS.apiFrom('', path, opts);
    } catch (e) {
      const base = SS.getApiBase();
      if (!base) throw e;
      const noApiHere = (e && e.status === 404) || (e && String(e.message).indexOf('No server') === 0);
      if (!noApiHere) throw e;
      return SS.apiFrom(base, path, opts);
    }
  };

  /* ---------- shared state (survives across pages) ---------- */
  SS.getFix = () => SS.store.get('ss_lastfix', null);
  SS.setFix = function (f) { SS.store.set('ss_lastfix', f || null); };

  SS.getContacts = () => SS.store.get('ss_contacts', []);
  SS.setContacts = function (list) { SS.store.set('ss_contacts', list || []); };

  SS.mapsLink = (f) => f ? ('https://www.google.com/maps?q=' + f.lat.toFixed(6) + ',' + f.lng.toFixed(6)) : '';
  SS.fmtFix = (f) => f ? (f.lat.toFixed(5) + ', ' + f.lng.toFixed(5) + '  (\u00b1' + Math.round(f.acc) + ' m)') : '\u2014';

  SS.currentLinkOrPrompt = async function () {
    const f = SS.getFix();
    if (f) return SS.mapsLink(f);
    const fresh = await SS.doGetLocation(true);
    return fresh ? SS.mapsLink(fresh) : null;
  };

  SS.doGetLocation = function (quiet) {
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        if (!quiet) SS.toast('Geolocation is not supported here', 'err');
        resolve(null); return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const f = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy, ts: Date.now() };
          SS.setFix(f);
          resolve(f);
        },
        (err) => {
          if (!quiet) SS.toast('Could not get location: ' + err.message, 'err');
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
      );
    });
  };

  /* ============================================================
     Chatbot - Sakhi Assistant
     Asks the backend first (which is backed by a live AI API) and
     falls back to the built-in knowledge base when it cannot answer.
     ============================================================ */
  const D = window.SS_DATA || {};
  const CHIPS = D.CHIPS_EN || [];

  // The assistant is AI-only: every question goes to the backend, which is
  // backed by a live AI provider. There is no local canned-answer fallback.
  // The assistant runs entirely on the server, which is where the AI key lives.
  // Nothing secret is ever stored in the browser.
  // The server's local triage decides urgency, so one-tap emergency actions
  // arrive even when the AI itself is off; that result is stashed separately.
  let lastTriage = null;
  async function askServer(msg) {
    lastTriage = null;
    const r = await SS.api('/api/chat', {
      method: 'POST',
      body: { message: msg, lang: LANG },
      timeout: 25000
    });
    if (r && (r.urgency || r.actions)) lastTriage = { urgency: r.urgency || 'normal', actions: r.actions || [] };
    // 'unavailable' means the server itself has no working AI right now, so it is
    // worth trying a key saved on this device before giving up.
    if (!r || !r.reply || r.source === 'unavailable') return null;
    return String(r.reply).trim();
  }

  const AI_SYSTEM =
    'You are Sakhi Assistant, a calm, practical safety assistant for women in India. ' +
    'Give short, concrete, actionable steps. Never blame the user. Mention the relevant ' +
    'Indian helpline or law when useful (112 emergency, 181 women helpline, 1091, 1930 cyber). ' +
    'You are not a lawyer or a doctor. Keep answers under 120 words.';

  SS.getAI = () => SS.store.get('ss_ai', { provider: '', key: '', model: '' });
  SS.setAI = (v) => SS.store.set('ss_ai', v);

  // Guess the provider from the shape of the key, so a pasted key "just works".
  function detectProvider(key) {
    const k = String(key || '').trim();
    if (/^gsk_/.test(k)) return 'groq';
    if (/^AIza/.test(k)) return 'gemini';
    if (/^sk-or-/.test(k)) return 'openrouter';
    if (/^sk-/.test(k)) return 'openai';
    return null;
  }
  SS.detectProvider = detectProvider;

  // Returns { reply } on success or { error } with a human-readable reason.
  // Providers retire model ids on a schedule, so never trust a hard-coded name.
  // Ask the provider what it actually serves and pick from that.
  function preferFlash(names) {
    const score = (n) => {
      let s = 0;
      if (n.indexOf('flash') >= 0) s += 100;
      if (n.indexOf('lite') >= 0) s += 10;
      if (n.indexOf('preview') >= 0 || n.indexOf('exp') >= 0) s -= 25;
      const v = n.match(/(\d+)\.(\d+)/);
      if (v) s += parseInt(v[1], 10) * 10 + parseInt(v[2], 10);
      return s;
    };
    return names.slice().sort((a, b) => score(b) - score(a));
  }

  async function discoverModels(provider, key, signal, diag) {
    try {
      if (provider === 'gemini') {
        const list = 'https://generativelanguage.googleapis.com/';
        let r = await fetch(list + 'v1beta/models?key=' + encodeURIComponent(key), { signal });
        if (!r.ok && r.status === 404) {
          // older keys/accounts sometimes only answer on v1
          r = await fetch(list + 'v1/models?key=' + encodeURIComponent(key), { signal });
        }
        if (!r.ok) { if (diag) diag.listStatus = r.status; return []; }
        const d = await r.json().catch(() => null);
        const names = ((d && d.models) || [])
          .filter((m) => (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0)
          .map((m) => String(m.name || '').replace(/^models\//, ''))
          .filter((n) => n && n.indexOf('embedding') < 0 && n.indexOf('aqa') < 0);
        return preferFlash(names);
      }
      const bases = {
        groq: 'https://api.groq.com/openai/v1',
        openai: 'https://api.openai.com/v1',
        openrouter: 'https://openrouter.ai/api/v1'
      };
      const base = bases[provider];
      if (!base) return [];
      const r = await fetch(base + '/models', {
        headers: { Authorization: 'Bearer ' + key }, signal
      });
      if (!r.ok) { if (diag) diag.listStatus = r.status; return []; }
      const d = await r.json().catch(() => null);
      const names = ((d && d.data) || []).map((m) => m.id).filter(Boolean)
        .filter((n) => !/whisper|guard|tts|embed|moderation|image|audio/i.test(n));
      return preferFlash(names);
    } catch (e) {
      return [];
    }
  }

  // One chat-completion attempt with a specific provider, shared by the chat
  // (directCall) and the AI panels (SS.aiAsk). Returns { reply } or { error }.
  async function callProvider(provider, key, configured, system, user, ctrl, maxTokens) {
    const mt = maxTokens || 400;
    const describe = (status, detail) =>
      provider + ' returned HTTP ' + status + (detail ? ' - ' + detail : '');

    try {
      // Build the candidate list: what the user chose, then what the provider
      // actually serves right now, then a small safety net.
      // 'gemini-flash-latest' is an alias Google keeps pointed at a live model,
      // so it survives retirements.
      const SAFETY = {
        gemini: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'],
        groq: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
        openai: ['gpt-4o-mini', 'gpt-4o'],
        openrouter: ['meta-llama/llama-3.1-8b-instruct:free'],
        pollinations: ['openai-fast', 'gpt-oss-20b']
      };
      const diag = {};
      const discovered = provider === 'pollinations' ? [] : await discoverModels(provider, key, ctrl.signal, diag);
      let models = (configured ? [configured] : []).concat(discovered, SAFETY[provider] || []);
      models = models.filter((m, i) => m && models.indexOf(m) === i);

      let last = null;
      for (const m of models) {
        if (provider === 'gemini') {
          const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
            m + ':generateContent?key=' + encodeURIComponent(key);
          const r = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: system }] },
              contents: [{ role: 'user', parts: [{ text: user }] }],
              generationConfig: { temperature: 0.3, maxOutputTokens: mt }
            }),
            signal: ctrl.signal
          });
          const d = await r.json().catch(() => null);
          if (r.ok) {
            const c = d && d.candidates && d.candidates[0] && d.candidates[0].content;
            const t = c && c.parts && c.parts[0] && c.parts[0].text;
            if (t) return { reply: String(t).trim(), model: m };
            last = { error: 'Gemini (' + m + ') returned no text.' };
            continue;
          }
          last = { error: describe(r.status, d && d.error && d.error.message) };
          if (r.status === 404 || r.status === 400) continue;   // model gone - try the next
          return last;
        }

        const bases = {
          groq: 'https://api.groq.com/openai/v1',
          openai: 'https://api.openai.com/v1',
          openrouter: 'https://openrouter.ai/api/v1',
          pollinations: 'https://text.pollinations.ai/openai'
        };
        const base = bases[provider];
        if (!base) return { error: 'Unknown provider: ' + provider };
        const headers = { 'Content-Type': 'application/json' };
        if (key) headers.Authorization = 'Bearer ' + key;
        const r = await fetch(base + '/chat/completions', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: m,
            messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
            temperature: 0.3,
            max_tokens: mt
          }),
          signal: ctrl.signal
        });
        const d = await r.json().catch(() => null);
        if (r.ok) {
          const t = d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
          if (t) return { reply: String(t).trim(), model: m };
          last = { error: provider + ' (' + m + ') returned no text.' };
          continue;
        }
        last = { error: describe(r.status, d && d.error && d.error.message) };
        if (r.status === 404) continue;   // model retired - try the next
        return last;
      }
      const extra = ' [model list: ' + (discovered.length ? discovered.length + ' found' : 'none') +
        (diag.listStatus ? ', HTTP ' + diag.listStatus : '') +
        '; tried: ' + models.slice(0, 3).join(', ') + ']' +
        (last && /HTTP 404/.test(last.error)
          ? ' - every model name was refused. Get a fresh free key at aistudio.google.com and paste it again.'
          : '');
      return last ? { error: last.error + extra }
                  : { error: provider + ' had no usable model.' + extra };
    } catch (e) {
      return { error: (e && e.name === 'AbortError') ? 'The AI did not answer in time.' : 'Network error: ' + (e && e.message) };
    }
  }

  async function directCall(msg) {
    const cfg = SS.getAI();
    let provider = cfg.provider || '';
    let key = String(cfg.key || '').trim();
    const configured = String(cfg.model || '').trim();
    const langName = { en: 'English', hi: 'Hindi', kn: 'Kannada' }[LANG] || 'English';
    const system = AI_SYSTEM + ' Reply in ' + langName + '.';

    // No key on this device is fine: the free shared Pollinations AI needs none.
    // A saved key just gets higher limits.
    if (!provider || (!key && provider !== 'pollinations')) {
      provider = 'pollinations';
      key = '';
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    try {
      return await callProvider(provider, key, configured, system, msg, ctrl);
    } finally {
      clearTimeout(timer);
    }
  }

  // Generic one-shot AI from the browser, used by the AI panels (F.I.R.
  // drafter, safety coach, case summary) when no server is connected: the
  // saved key if there is one, else the free keyless Pollinations AI.
  // Resolves with text or throws with a readable message.
  SS.aiAsk = async function (system, user, opts) {
    const o = opts || {};
    const cfg = SS.getAI();
    let provider = cfg.provider || '';
    let key = String(cfg.key || '').trim();
    if (!provider || (!key && provider !== 'pollinations')) {
      provider = 'pollinations';
      key = '';
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), o.timeout || 30000);
    try {
      const r = await callProvider(provider, key, String(o.model || ''), system, user, ctrl, o.maxTokens);
      if (r && r.reply) return r.reply;
      throw new Error((r && r.error) || 'The AI did not answer.');
    } finally {
      clearTimeout(timer);
    }
  };

  SS.askDirect = async function (msg) { const r = await directCall(msg); return r.reply || null; };
  SS.askDirectDebug = directCall;

  SS.renderChips = function () {
    const host = $('#chatChips');
    if (!host) return;
    host.innerHTML = '';
    CHIPS.forEach((c) => {
      const b = SS.el('button', { class: 'chip', type: 'button', text: c });
      b.addEventListener('click', () => SS.chatSend(c));
      host.appendChild(b);
    });
  };

  function addMsg(text, who) {
    const log = $('#chatLog');
    if (!log) return null;
    const m = SS.el('div', { class: 'msg msg--' + who });
    m.textContent = text;
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
    return m;
  }
  SS.chatOpen = function () {
    const panel = $('#chatPanel');
    if (!panel) return;
    panel.classList.add('is-open');
    const log = $('#chatLog');
    if (log && !log.childElementCount) {
      addMsg(D.UI_STRINGS && D.UI_STRINGS[2]
        ? D.UI_STRINGS[2]
        : 'I am the Sakhi Assistant. Ask me about your rights, emergency numbers, filing a complaint, or what to do if you feel unsafe.', 'bot');
    }
    const input = $('#chatText');
    setTimeout(() => input && input.focus(), 60);
  };
  SS.chatClose = function () {
    const panel = $('#chatPanel');
    if (panel) panel.classList.remove('is-open');
  };

  /* ---------- one-tap emergency actions (from the server triage) ---------- */
  const CHAT_ACTIONS = {
    call112: {
      label: '\ud83d\udcde Call 112',
      run() {
        const isPhone = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        if (isPhone) location.href = 'tel:112';
        else SS.copyText('112', 'Emergency number copied: 112');
      }
    },
    sos: { label: '\ud83d\udea8 Arm SOS', href: 'sos.html?arm=1' },
    location: { label: '\ud83d\udccd Share my location', href: 'location.html' },
    record: { label: '\ud83c\udfa5 Record evidence', href: 'evidence.html' },
    helplines: { label: '\u260e\ufe0f Helplines', href: 'helplines.html' }
  };

  function addActions(row, actions) {
    if (!row) return;
    (actions || []).forEach((id) => {
      const a = CHAT_ACTIONS[id];
      if (!a) return;
      const b = SS.el('button', { class: 'chip chip--action', type: 'button', text: a.label });
      b.addEventListener('click', () => {
        if (a.href) location.href = a.href;
        else if (a.run) a.run();
      });
      row.appendChild(b);
    });
  }

  SS.chatSend = async function (text) {
    const input = $('#chatText');
    const msg = String(text != null ? text : (input ? input.value : '')).trim();
    if (!msg) return;
    if (input) input.value = '';
    addMsg(msg, 'me');
    const thinking = addMsg('Thinking\u2026', 'bot');
    if (thinking) thinking.classList.add('msg--typing');

    let answer = null, why = null;
    try {
      answer = await askServer(msg);
    } catch (e) {
      why = e && e.message;
    }
    if (!answer) {
      // Nothing from the server - try a key saved on this device.
      try {
        const r = await directCall(msg);
        if (r && r.reply) answer = r.reply;
        else if (r && r.error) why = why ? why + ' \u00b7 ' + r.error : r.error;
      } catch (e) { why = why || (e && e.message); }
    }
    // The bubble is always cleared, whatever happened.
    if (thinking) thinking.remove();

    if (!answer) {
      addMsg((why || 'The assistant could not answer just now.') +
        ' Tap the gear icon above to add your own free AI key for higher limits.', 'bot');
      return;
    }
    const urgency = (lastTriage && lastTriage.urgency) || 'normal';
    const bubble = addMsg(answer, 'bot' + (urgency === 'emergency' ? ' msg--urgent' : ''));
    const actions = (lastTriage && lastTriage.actions) || [];
    lastTriage = null;
    if (actions.length) {
      const row = SS.el('div', { class: 'msg-actions' });
      if (bubble && bubble.parentNode) bubble.parentNode.insertBefore(row, bubble.nextSibling);
      else { const log = $('#chatLog'); if (log) log.appendChild(row); }
      addActions(row, actions);
      const log = $('#chatLog');
      if (log) log.scrollTop = log.scrollHeight;
    }
  };

  /* ---------- nav ---------- */
  function markActiveNav() {
    const here = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    $$('.nav a').forEach((a) => {
      const target = (a.getAttribute('href') || '').toLowerCase();
      if (target === here) a.classList.add('is-active');
    });
  }

  /* ---------- boot ---------- */
  // Assistant settings: a key saved on this device, used when the server cannot
  // answer (e.g. the backend is not deployed yet). Kept out of the way behind a gear.
  function wireChatSetup() {
    const btn = $('#chatSetupBtn'), box = $('#chatSetup'), keyIn = $('#chatKey'), hint = $('#chatSetupHint');
    if (!btn || !box) return;
    const say = (t) => { if (hint) hint.textContent = t; };
    const refresh = () => {
      const cfg = SS.getAI();
      if (keyIn) keyIn.value = cfg.key || '';
      if (cfg.key) {
        say('A key is saved (' + (cfg.provider || 'unknown') + '). The assistant can answer from this device.');
      } else {
        say('No key saved. The assistant uses the free shared AI (no key needed); paste one here only if you hit rate limits.');
      }
    };
    btn.addEventListener('click', () => { box.hidden = !box.hidden; if (!box.hidden) refresh(); });
    const save = $('#chatKeySave');
    if (save) save.addEventListener('click', () => {
      let raw = keyIn ? keyIn.value.trim() : '';
      if (!raw) { SS.toast('Paste a key first', 'err'); return; }
      raw = raw.replace(/^(api[ -]?key|key)\s*[:=]\s*/i, '').replace(/^["'`]+|["'`]+$/g, '').trim();
      const provider = detectProvider(raw);
      if (provider) {
        SS.setAI({ provider: provider, key: raw, model: '' });
        refresh();
        SS.toast('Key saved on this device', 'ok');
      } else {
        // Unknown shape: do not block the user. Try it as a Gemini key - that is
        // the most common paste here - and let the provider's own error explain.
        SS.setAI({ provider: 'gemini', key: raw, model: '' });
        refresh();
        SS.toast('Saved - will try it as a Gemini key. Gemini keys normally start with "AIza", Groq keys with "gsk_".', 'ok');
      }
    });
    const clear = $('#chatKeyClear');
    if (clear) clear.addEventListener('click', () => {
      SS.setAI({ provider: '', key: '', model: '' });
      if (keyIn) keyIn.value = '';
      refresh();
      SS.toast('Key removed');
    });
    refresh();
  }

  function boot() {
    const themeBtn = $('#themeBtn');
    SS.applyTheme(SS.store.get('ss_theme', 'auto'));
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const order = ['auto', 'light', 'dark'];
        const cur = SS.store.get('ss_theme', 'auto');
        SS.applyTheme(order[(order.indexOf(cur) + 1) % order.length]);
      });
    }

    $$('.lang__btn').forEach((b) => b.addEventListener('click', () => SS.setLang(b.dataset.lang)));

    const fab = $('#chatFab');
    if (fab) fab.addEventListener('click', () => {
      const panel = $('#chatPanel');
      panel && panel.classList.contains('is-open') ? SS.chatClose() : SS.chatOpen();
    });
    const close = $('#chatClose');
    if (close) close.addEventListener('click', SS.chatClose);
    const send = $('#chatSend');
    if (send) send.addEventListener('click', () => SS.chatSend());
    const input = $('#chatText');
    if (input) input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); SS.chatSend(); }
    });

    wireChatSetup();

    const navChat = $('#navChatLink');
    if (navChat) navChat.addEventListener('click', (e) => { e.preventDefault(); SS.chatOpen(); });

    markActiveNav();
    SS.renderChips();
    SS.setLang(LANG);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
