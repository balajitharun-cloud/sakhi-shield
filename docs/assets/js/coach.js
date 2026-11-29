/* ============================================================
   Sakhi Shield - AI safety coach (safety.html)

   Asks the server's AI for a short, practical plan for the chosen
   situation. Everything degrades politely: no server, no AI key -
   the page just says so instead of showing canned tips.
   ============================================================ */
(function () {
  'use strict';
  const SS = window.SS, $ = SS.$;

  const btn = $('#coachBtn'), out = $('#coachOut'), status = $('#coachStatus');
  if (!btn) return;

  btn.addEventListener('click', async () => {
    const situation = $('#coachSituation') ? $('#coachSituation').value : '';
    const note = $('#coachNote') ? $('#coachNote').value.trim() : '';
    if (!situation) return;
    btn.disabled = true;
    if (status) status.textContent = 'Getting advice\u2026';
    try {
      const r = await SS.api('/api/ai/coach', {
        method: 'POST',
        body: { situation, note, lang: SS.getLang() },
        timeout: 30000
      });
      if (r.source === 'invalid') { SS.toast(r.error || 'Pick a situation first', 'err'); return; }
      if (r.source !== 'ai' || !r.advice) {
        if (status) status.textContent = r.error || 'The AI service is not available right now.';
        return;
      }
      if (out) { out.textContent = r.advice; out.hidden = false; }
      if (status) status.textContent = '';
    } catch (e) {
      if (status) status.textContent = e && e.message ? e.message : 'Could not reach the AI service.';
    } finally {
      btn.disabled = false;
    }
  });
})();
