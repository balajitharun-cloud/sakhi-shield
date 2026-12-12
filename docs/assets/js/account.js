/* ============================================================
   Sakhi Shield - account section (tools.html)

   Sign up / log in with Supabase, and a manual "Sync now" that
   merges trusted contacts with the cloud copy. Everything works
   without an account - this is a backup, not a requirement.
   ============================================================ */
(function () {
  'use strict';
  const SS = window.SS, $ = SS.$;
  if (!$('#accLogin')) return;

  const formWrap = $('#accountFormWrap'), inWrap = $('#accountSignedIn');
  const status = $('#accStatus'), syncStatus = $('#accSyncStatus');
  const emailIn = $('#accEmail'), passIn = $('#accPass');

  const say = (t) => { if (status) status.textContent = t; };
  const saySync = (t) => { if (syncStatus) syncStatus.textContent = t; };

  function paint() {
    const u = SS.sbUser ? SS.sbUser() : null;
    const ok = u && SS.cloudReady();
    if (formWrap) formWrap.hidden = !!ok;
    if (inWrap) inWrap.hidden = !ok;
    if (ok) {
      const show = $('#accEmailShow');
      if (show) show.textContent = u.email || '';
      saySync('');
    } else if (u && !SS.cloudReady()) {
      say('You are signed in on this device, but the cloud library could not load. Check your connection and refresh.');
    }
  }

  async function submit(mode) {
    const email = (emailIn && emailIn.value || '').trim();
    const pw = (passIn && passIn.value || '').trim();
    if (!email || !pw) { say('Enter your email and a password (at least 6 characters).'); return; }
    const btn = mode === 'signup' ? $('#accSignup') : $('#accLogin');
    if (btn) btn.disabled = true;
    say(mode === 'signup' ? 'Creating your account\u2026' : 'Signing in\u2026');
    try {
      const u = mode === 'signup' ? await SS.sbSignUp(email, pw) : await SS.sbSignIn(email, pw);
      if (u && !u.email_confirmed && mode === 'signup') {
        say('Account created. If email confirmation is on, check your inbox, then log in.');
      }
      paint();
      // First merge right after sign-in so cloud and device agree.
      if (SS.sbUser()) {
        saySync('Syncing\u2026');
        try {
          const r = await SS.cloudSyncContacts();
          if (r && !r.skipped) saySync('Synced: ' + r.pulled + ' from cloud, ' + r.pushed + ' backed up.');
          document.dispatchEvent(new CustomEvent('ss:cloud-synced'));
        } catch (e) { saySync('Sync failed: ' + (e && e.message ? e.message : 'unknown error')); }
      }
      SS.toast('Welcome, ' + ((u && u.email) || 'friend'), 'ok');
    } catch (e) {
      say(e && e.message ? e.message : 'Sign-in failed.');
    } finally {
      if (btn) btn.disabled = false;
      if (passIn) passIn.value = '';
    }
  }

  const loginBtn = $('#accLogin');
  if (loginBtn) loginBtn.addEventListener('click', () => submit('login'));
  const signupBtn = $('#accSignup');
  if (signupBtn) signupBtn.addEventListener('click', () => submit('signup'));
  if (passIn) passIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit('login'); });

  const outBtn = $('#accLogout');
  if (outBtn) outBtn.addEventListener('click', async () => {
    await SS.sbSignOut();
    paint();
    SS.toast('Logged out');
  });

  const syncBtn = $('#accSync');
  if (syncBtn) syncBtn.addEventListener('click', async () => {
    syncBtn.disabled = true;
    saySync('Syncing\u2026');
    try {
      const r = await SS.cloudSyncContacts();
      if (r && r.skipped) saySync('Cloud not available right now.');
      else saySync('Synced: ' + r.pulled + ' from cloud, ' + r.pushed + ' backed up.');
      document.dispatchEvent(new CustomEvent('ss:cloud-synced'));
    } catch (e) {
      saySync('Sync failed: ' + (e && e.message ? e.message : 'unknown error'));
    } finally {
      syncBtn.disabled = false;
    }
  });

  // The library loads from a CDN; give it a moment, then paint twice.
  paint();
  setTimeout(paint, 1200);
})();
