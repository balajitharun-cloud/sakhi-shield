/* ============================================================
   Sakhi Shield - AI safety coach (safety.html)

   Asks the server's AI for a short, practical plan for the chosen
   situation. With no server connected (static hosting) it asks the
   free keyless AI straight from the browser instead. It degrades
   politely: if nothing can answer, the page says so instead of
   showing canned tips.
   ============================================================ */
(function () {
  'use strict';
  const SS = window.SS, $ = SS.$;

  const COACH_SYSTEM =
    'You are a practical personal-safety coach for women in India. Give 4 to 6 short, ' +
    'concrete tips for the situation described - things she can actually do before or ' +
    'during it, not advice about what to wear or how to behave. Mention a Sakhi Shield ' +
    'feature when it genuinely fits (SOS with live location, check-in timer, fake call, ' +
    'evidence recording, trusted contacts, 112). Number the tips. Keep the whole answer ' +
    'under 150 words. Never blame her.';

  const btn = $('#coachBtn'), out = $('#coachOut'), status = $('#coachStatus');
  if (!btn) return;

  btn.addEventListener('click', async () => {
    const situation = $('#coachSituation') ? $('#coachSituation').value : '';
    const note = $('#coachNote') ? $('#coachNote').value.trim() : '';
    const lang = SS.getLang();
    if (!situation) return;
    btn.disabled = true;
    if (status) status.textContent = 'Getting advice\u2026';
    const ask = async () => {
      try {
        const r = await SS.api('/api/ai/coach', {
          method: 'POST',
          body: { situation, note, lang },
          timeout: 30000
        });
        if (r && r.source === 'ai' && r.advice) return r.advice;
        if (r && r.error) throw new Error(r.error);
        throw new Error('unavailable');
      } catch (e) {
        const user = 'Situation: ' + situation + (note ? '\nExtra context: ' + note : '');
        const raw = await SS.aiAsk(
          COACH_SYSTEM + ' Reply in ' + ({ en: 'English', hi: 'Hindi', kn: 'Kannada' }[lang] || 'English') + '.',
          user, { timeout: 30000, maxTokens: 500 });
        return String(raw).trim().slice(0, 3000);
      }
    };
    try {
      const advice = await ask();
      if (out) { out.textContent = advice; out.hidden = false; }
      if (status) status.textContent = '';
    } catch (e) {
      if (status) status.textContent = e && e.message ? e.message : 'Could not reach the AI service.';
    } finally {
      btn.disabled = false;
    }
  });
})();
