/* ============================================================
   Sakhi Shield - F.I.R. builder (complaint.html)

   Fills an A4 F.I.R.-format sheet live from the form, produces a
   plain-text copy, and exports the sheet as a standalone A4 HTML
   file or via the browser's print / Save-as-PDF.
   ============================================================ */
(function () {
  'use strict';
  const SS = window.SS, $ = SS.$, el = SS.el;
  const sheet = $('#a4sheet');
  if (!sheet) return;

  /* ---------- fields -> sheet spans ---------- */
  const MAP = [
    ['#cName2', '#fName'], ['#cFather', '#fFather'], ['#cAge', '#fAge'],
    ['#cSex', '#fSex'], ['#cOccupation', '#fOccupation'], ['#cAddr', '#fAddr'],
    ['#cPhone2', '#fPhone'], ['#cDistrict', '#fDistrict'], ['#cStation', '#fStation'],
    ['#sheetRef', '#fRef'], ['#cWhen', '#fWhen'], ['#cPlace', '#fPlace'],
    ['#cDistance', '#fDistance'], ['#cOffence', '#fOffence'], ['#cAct', '#fAct'],
    ['#cDelay', '#fDelay'], ['#cPrev', '#fPrev'], ['#cPeople', '#fPeople'],
    ['#cAccusedAddr', '#fAccusedAddr'], ['#cWitness', '#fWitness'],
    ['#cProperty', '#fProperty'], ['#cInjury', '#fInjury'],
    ['#cDesc', '#fDesc'], ['#cAction', '#fAction']
  ];

  function v(sel) { const n = $(sel); return n ? String(n.value).trim() : ''; }

  function fmtWhen(raw) {
    if (!raw) return '';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return raw;
    return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  }

  function ref() {
    const d = new Date();
    const ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
    return 'SS-' + ymd + '-' + Math.floor(Math.random() * 9000 + 1000);
  }

  function put(sel, text, fallback) {
    const n = $(sel);
    if (!n) return;
    const val = text || '';
    n.textContent = val || fallback || '\u2014';
    n.classList.toggle('empty', !val && Boolean(fallback));
  }

  function sync() {
    MAP.forEach(([from, to]) => {
      let val = v(from);
      if (from === '#cWhen') val = fmtWhen(val);
      const fallbacks = {
        '#fPeople': 'Not known', '#fAccusedAddr': 'Not known', '#fWitness': 'None',
        '#fProperty': 'None', '#fInjury': 'None reported', '#fDelay': 'None',
        '#fPrev': 'No', '#fAction': 'Register an FIR', '#fDesc': 'To be written by the complainant.'
      };
      put(to, val, fallbacks[to]);
    });
    // hide the distance parenthesis when there is no distance
    const wrap = $('#fDistanceWrap');
    if (wrap) wrap.style.display = v('#cDistance') ? '' : 'none';

    const out = $('#reportOut');
    if (out) out.textContent = plainText();
    const hint = $('#complaintHint');
    if (hint) {
      hint.textContent = $('#cDeclare') && $('#cDeclare').checked
        ? 'Declaration signed. Print or save this and carry it to the police station.'
        : 'Tip: tick the declaration and sign the printed sheet before submitting it.';
    }
  }

  /* ---------- plain-text version ---------- */
  function plainText() {
    const g = (sel, fb) => v(sel) || fb || '____________________';
    const when = fmtWhen(v('#cWhen')) || '____________________';
    return [
      'FIRST INFORMATION REPORT (written complaint)',
      '(Under Section 173 BNSS, 2023 - formerly Section 154 Cr.P.C.)',
      '------------------------------------------------------------',
      'Complainant\'s reference : ' + g('#sheetRef', '\u2014'),
      'Date & time of report   : ' + (($('#fReported') || {}).textContent || ''),
      'District                : ' + g('#cDistrict'),
      'Police station          : ' + g('#cStation'),
      '',
      'A. PARTICULARS OF THE OCCURRENCE',
      '1. Act and sections      : ' + g('#cAct'),
      '2. Nature of offence     : ' + g('#cOffence'),
      '3. Date & time           : ' + when,
      '4. Place of occurrence   : ' + g('#cPlace') +
        (v('#cDistance') ? '  (approx. ' + v('#cDistance') + ' from the police station)' : ''),
      '5. Delay in reporting    : ' + g('#cDelay', 'None'),
      '6. Complaint made earlier: ' + g('#cPrev', 'No'),
      '',
      'B. COMPLAINANT',
      'Name                     : ' + g('#cName2'),
      'Father / husband         : ' + g('#cFather'),
      'Age / sex                : ' + g('#cAge', '\u2014') + ' / ' + g('#cSex', '\u2014'),
      'Occupation               : ' + g('#cOccupation'),
      'Address                  : ' + g('#cAddr'),
      'Contact number           : ' + g('#cPhone2'),
      '',
      'C. ACCUSED / SUSPECTS',
      'Name or description      : ' + g('#cPeople', 'Not known'),
      'Address, if known        : ' + g('#cAccusedAddr', 'Not known'),
      '',
      'D. WITNESSES, PROPERTY AND INJURY',
      'Witnesses                : ' + g('#cWitness', 'None'),
      'Property involved / lost : ' + g('#cProperty', 'None'),
      'Injury or damage         : ' + g('#cInjury', 'None reported'),
      '',
      'E. BRIEF FACTS OF THE CASE',
      g('#cDesc', '(not described)'),
      '',
      'F. ACTION REQUESTED',
      g('#cAction', 'Register an FIR'),
      '',
      '------------------------------------------------------------',
      'I declare that the information given above is true to the best of my',
      'knowledge and belief.',
      '',
      'Signature of complainant : ____________________',
      'Date                     : ____________________'
    ].join('\n');
  }

  /* ---------- standalone A4 export ---------- */
  const A4_CSS = [
    '@page{size:A4;margin:0}',
    'html,body{margin:0;padding:0;background:#e9e9e9}',
    'body{font-family:"Times New Roman",Georgia,serif;color:#111;font-size:10.5pt;line-height:1.45}',
    '.a4{width:210mm;min-height:297mm;background:#fff;margin:0 auto;padding:14mm 13mm;box-sizing:border-box}',
    '.a4 *{box-sizing:border-box}',
    '.a4__frame{border:2px solid #111;padding:8mm 7mm;min-height:267mm}',
    '.a4__head{text-align:center;border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:9px}',
    '.a4__crest{font-size:7.5pt;letter-spacing:.24em;color:#555}',
    '.a4__title{font-size:14.5pt;font-weight:700;letter-spacing:.07em;margin:5px 0 2px}',
    '.a4__sub{font-size:8.5pt;color:#333}',
    '.a4__sub2{font-size:8.5pt;font-style:italic;color:#555;margin-top:3px}',
    '.a4 table{width:100%;border-collapse:collapse;margin-bottom:6px}',
    '.a4 td,.a4 th{border:1px solid #111;padding:4px 6px;vertical-align:top;font-size:10pt}',
    '.a4 .lbl{width:34%;font-weight:700;background:#f6f6f6}',
    '.a4 .sec{background:#111;color:#fff;font-weight:700;letter-spacing:.09em;text-transform:uppercase;font-size:8.5pt;padding:4px 6px}',
    '.a4 .num{width:24px;text-align:center;font-weight:700;background:#f6f6f6}',
    '.a4 .val{white-space:pre-wrap;word-break:break-word}',
    '.a4 .box{min-height:56mm}',
    '.a4 .half{width:50%}',
    '.a4 .sig{display:flex;justify-content:space-between;gap:24px;margin-top:11mm}',
    '.a4 .sig div{flex:1;border-top:1px solid #111;padding-top:3px;font-size:9pt;text-align:center}',
    '.a4__office{border:1px dashed #666;padding:6px 8px;margin-top:5mm;font-size:8.5pt;color:#444}',
    '.a4__office .o{min-height:14mm}',
    '.a4__foot{margin-top:5mm;border-top:1px solid #111;padding-top:4px;font-size:7.5pt;color:#666}',
    '.a4 .empty{color:#999}',
    '@media print{body{background:#fff}.a4{margin:0}}'
  ].join('\n');

  function download(name, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const a = el('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ---------- wiring ---------- */
  $('#sheetRef').value = ref();
  const reported = $('#fReported');
  if (reported) reported.textContent = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  if ($('#cWhen')) $('#cWhen').value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  // live fill
  MAP.forEach(([from]) => {
    const n = $(from);
    if (!n) return;
    n.addEventListener('input', sync);
    n.addEventListener('change', sync);
  });
  const decl = $('#cDeclare');
  if (decl) decl.addEventListener('change', sync);

  const printBtn = $('#reportPrintBtn');
  if (printBtn) printBtn.addEventListener('click', () => {
    sync();
    SS.toast('Choose "Save as PDF" in the print dialog', 'ok');
    setTimeout(() => window.print(), 120);
  });

  const htmlBtn = $('#reportHtmlBtn');
  if (htmlBtn) htmlBtn.addEventListener('click', () => {
    sync();
    const title = 'FIR - ' + (v('#cName2') || 'complaint');
    const doc = '<!DOCTYPE html>\n<html lang="' + SS.getLang() + '">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
      '<title>' + SS.esc(title) + '</title>\n<style>\n' + A4_CSS + '\n</style>\n</head>\n<body>\n' +
      sheet.outerHTML + '\n</body>\n</html>\n';
    download('fir-complaint.html', doc, 'text/html;charset=utf-8');
    SS.toast('A4 sheet downloaded - open it and print to PDF', 'ok');
  });

  const copyBtn = $('#reportCopyBtn');
  if (copyBtn) copyBtn.addEventListener('click', () => SS.copyText(plainText(), 'Report copied as text'));

  // Save the complaint to the signed-in user's cloud account.
  const cloudBtn = $('#reportCloudBtn');
  if (cloudBtn) cloudBtn.addEventListener('click', async () => {
    if (!SS.sbUser || !SS.sbUser()) {
      SS.toast('Log in on the Tools page first - your data stays on this device', 'err');
      return;
    }
    sync();
    cloudBtn.disabled = true;
    try {
      const row = {
        ref: $('#sheetRef') ? $('#sheetRef').value : '',
        offence: v('#cOffence'), station: v('#cStation'), place: v('#cPlace'),
        happened_at: v('#cWhen'), people: v('#cPeople'), witnesses: v('#cWitness'),
        injury: v('#cInjury'), action: v('#cAction'), earlier: v('#cPrev'),
        description: v('#cDesc'), text: plainText(),
        declared: decl && decl.checked ? true : false
      };
      const r = await SS.cloudSaveComplaint(row);
      if (r && r.skipped) SS.toast('Cloud not available right now', 'err');
      else SS.toast('Complaint saved to your account', 'ok');
    } catch (e) {
      SS.toast(e && e.message ? e.message : 'Could not save to the cloud', 'err');
    } finally {
      cloudBtn.disabled = false;
    }
  });

  const clearBtn = $('#reportClearBtn');
  if (clearBtn) clearBtn.addEventListener('click', () => {
    // text inputs and textareas
    ['#cName2', '#cFather', '#cAge', '#cOccupation', '#cAddr', '#cPhone2', '#cDistrict',
     '#cStation', '#cWhen', '#cPlace', '#cDistance', '#cAct', '#cDelay', '#cPeople',
     '#cAccusedAddr', '#cWitness', '#cProperty', '#cInjury', '#cDesc']
      .forEach((s) => { const n = $(s); if (n) n.value = ''; });
    // dropdowns go back to their first option - these were being missed
    ['#cSex', '#cOffence', '#cAction', '#cPrev']
      .forEach((s) => { const n = $(s); if (n) n.selectedIndex = 0; });
    if (decl) decl.checked = false;
    $('#sheetRef').value = ref();
    sync();
    SS.toast('Form and sheet cleared', 'ok');
  });

  sync();

  /* ============================================================
     AI helpers - F.I.R. drafter and case summary

     They ask the server first (POST /api/ai/...). When there is no
     server connected (static hosting) they ask the free keyless AI
     straight from the browser, with the same prompts as the server.
     ============================================================ */
  const langName = () => ({ en: 'English', hi: 'Hindi', kn: 'Kannada' }[SS.getLang()] || 'English');

  const DRAFT_SYSTEM =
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

  const SUMMARY_SYSTEM =
    'You prepare a concise case summary that a woman can hand to the police, a lawyer or ' +
    'a support organisation in India. From the incident notes she gives you, produce: ' +
    '(1) a one-paragraph overview, (2) a chronological timeline as a numbered list using ' +
    'only the dates/times she gave (write "date not known" rather than guessing), and ' +
    '(3) a short "Points for the police" list of facts and patterns worth noting. ' +
    'Use ONLY her facts. Keep the whole answer under 350 words.';

  const clamp = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

  // Pull the first JSON object out of an AI reply that may be wrapped in
  // prose or code fences; tries each closing brace from the last one back,
  // so trailing text with a stray '}' cannot break the parse.
  function extractJson(s) {
    const start = s.indexOf('{');
    if (start < 0) return null;
    for (let end = s.lastIndexOf('}'); end > start; end = s.lastIndexOf('}', end - 1)) {
      try { return JSON.parse(s.slice(start, end + 1)); } catch (e) { /* try a shorter object */ }
    }
    return null;
  }

  async function callDraft(text, lang) {
    try {
      const r = await SS.api('/api/ai/draft', { method: 'POST', body: { text, lang }, timeout: 30000 });
      if (r && r.source === 'ai' && r.draft) return r;
      if (r && r.error) throw new Error(r.error);
      throw new Error('unavailable');
    } catch (e) {
      const raw = await SS.aiAsk(DRAFT_SYSTEM + ' Reply in ' + langName() + '.', text, { timeout: 30000, maxTokens: 900 });
      let j = extractJson(String(raw));
      if (!j) throw new Error('The AI reply was not usable - try again.');
      const draft = {
        offence: clamp(j.offence, 200), act: clamp(j.act, 200), when: clamp(j.when, 60),
        place: clamp(j.place, 200), people: clamp(j.people, 200),
        accusedAddress: clamp(j.accusedAddress, 200), witnesses: clamp(j.witnesses, 200),
        property: clamp(j.property, 200), injury: clamp(j.injury, 200),
        description: clamp(j.description, 4000), action: clamp(j.action, 200),
        delay: clamp(j.delay, 200), earlier: clamp(j.earlier, 20)
      };
      const missing = Array.isArray(j.missing)
        ? j.missing.filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim().slice(0, 160)).slice(0, 5)
        : [];
      return { source: 'ai', draft, missing };
    }
  }

  async function callSummary(entries, lang) {
    try {
      const r = await SS.api('/api/ai/case-summary', { method: 'POST', body: { entries, lang }, timeout: 30000 });
      if (r && r.source === 'ai' && r.summary) return r;
      if (r && r.error) throw new Error(r.error);
      throw new Error('unavailable');
    } catch (e) {
      const user = entries.map((s, i) => 'Incident ' + (i + 1) + ':\n' + s).join('\n\n');
      const raw = await SS.aiAsk(SUMMARY_SYSTEM + ' Reply in ' + langName() + '.', user, { timeout: 30000, maxTokens: 900 });
      return { source: 'ai', summary: String(raw).trim().slice(0, 6000) };
    }
  }

  function setSelect(sel, value) {
    const n = $(sel);
    if (!n || !value) return false;
    const want = value.toLowerCase().trim();
    for (const o of n.options) {
      const have = o.text.toLowerCase().trim();
      if (have === want) { n.value = o.value || o.text; return true; }
      if (o.text !== 'Other' && (have.indexOf(want) >= 0 || want.indexOf(have) >= 0)) {
        n.value = o.value || o.text; return true;
      }
    }
    const other = Array.from(n.options).find((o) => o.text === 'Other');
    if (other) { n.value = other.value || other.text; return true; }
    return false;
  }

  function fillWhen(raw) {
    if (!raw) return;
    const d = new Date(raw);
    if (isNaN(d.getTime())) return; // never invent a date - leave the field alone
    const pad = (x) => String(x).padStart(2, '0');
    $('#cWhen').value = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  const draftBtn = $('#aiDraftBtn'), draftText = $('#aiDraftText'), draftStatus = $('#aiDraftStatus');
  if (draftBtn) draftBtn.addEventListener('click', async () => {
    const text = (draftText ? draftText.value : '').trim();
    if (!text) { SS.toast('Write what happened first', 'err'); return; }
    draftBtn.disabled = true;
    if (draftStatus) draftStatus.textContent = 'Drafting\u2026';
    try {
      const r = await callDraft(text, SS.getLang());
      if (r.source === 'invalid') { SS.toast(r.error || 'Write what happened first', 'err'); return; }
      if (r.source !== 'ai' || !r.draft) {
        if (draftStatus) draftStatus.textContent = r.error || 'The AI service is not available right now.';
        return;
      }
      const d = r.draft;
      const sets = [
        ['#cPlace', d.place], ['#cPeople', d.people], ['#cAccusedAddr', d.accusedAddress],
        ['#cWitness', d.witnesses], ['#cProperty', d.property], ['#cInjury', d.injury],
        ['#cAct', d.act], ['#cDelay', d.delay], ['#cDesc', d.description]
      ];
      sets.forEach(([sel, val]) => { const n = $(sel); if (n && val) n.value = val; });
      fillWhen(d.when);
      setSelect('#cOffence', d.offence);
      setSelect('#cAction', d.action);
      if (d.earlier) setSelect('#cPrev', d.earlier);
      sync();
      const miss = r.missing || [];
      const wrap = $('#aiMissingWrap'), list = $('#aiMissing');
      if (wrap && list) {
        list.innerHTML = '';
        miss.forEach((q) => list.appendChild(el('li', { text: q })));
        wrap.hidden = !miss.length;
      }
      if (draftStatus) draftStatus.textContent = 'Form drafted. Read every field before you use it.';
      SS.toast('Form drafted - check every field', 'ok');
      const form = document.querySelector('.grid.grid--2.no-print');
      if (form) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      if (draftStatus) draftStatus.textContent = e && e.message ? e.message : 'Could not reach the AI service.';
    } finally {
      draftBtn.disabled = false;
    }
  });

  let lastSummary = '';
  const sumBtn = $('#caseSummaryBtn'), sumText = $('#caseEntries'),
        sumStatus = $('#caseStatus'), sumOut = $('#caseOut'), sumCopy = $('#caseCopyBtn');
  if (sumBtn) sumBtn.addEventListener('click', async () => {
    const entries = (sumText ? sumText.value : '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    if (!entries.length) { SS.toast('Paste at least one incident note', 'err'); return; }
    sumBtn.disabled = true;
    if (sumStatus) sumStatus.textContent = 'Building\u2026';
    try {
      const r = await callSummary(entries, SS.getLang());
      if (r.source === 'invalid') { SS.toast(r.error || 'Paste at least one incident note', 'err'); return; }
      if (r.source !== 'ai' || !r.summary) {
        if (sumStatus) sumStatus.textContent = r.error || 'The AI service is not available right now.';
        return;
      }
      lastSummary = r.summary;
      if (sumOut) { sumOut.textContent = r.summary; sumOut.hidden = false; }
      if (sumCopy) sumCopy.hidden = false;
      if (sumStatus) sumStatus.textContent = 'Check every line before you hand this in.';
    } catch (e) {
      if (sumStatus) sumStatus.textContent = e && e.message ? e.message : 'Could not reach the AI service.';
    } finally {
      sumBtn.disabled = false;
    }
  });
  if (sumCopy) sumCopy.addEventListener('click', () => SS.copyText(lastSummary, 'Summary copied'));
})();
