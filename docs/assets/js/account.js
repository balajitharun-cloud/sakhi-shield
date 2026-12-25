/* ============================================================
   Sakhi Shield - account section (tools.html)

   Sign up / log in with Firebase (email or the Google button on
   the login page), and a manual "Sync now" that merges trusted
   contacts with the Firestore copy. Everything works without an
   account - this is a backup, not a requirement.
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

  const FB = () => window.SSFirebase;
  const user = () => (SS.fbUser ? SS.fbUser() : null);

  function paint() {
    const u = user();
    const ok = u && SS.cloudReady && SS.cloudReady();
    if (formWrap) formWrap.hidden = !!ok;
    if (inWrap) inWrap.hidden = !ok;
    if (ok) {
      const show = $('#accEmailShow');
      if (show) show.textContent = u.email || '';
      saySync('');
    }
  }

  async function submit(mode) {
    const email = (emailIn && emailIn.value || '').trim();
    const pw = (passIn && passIn.value || '').trim();
    if (!email || !pw) { say('Enter your email and a password (at least 6 characters).'); return; }
    const f = FB();
    if (!f || !f.loginWithEmail) { say('Could not reach the sign-in service. Check your connection.'); return; }
    const btn = mode === 'signup' ? $('#accSignup') : $('#accLogin');
    if (btn) btn.disabled = true;
    say(mode === 'signup' ? 'Creating your account\u2026' : 'Signing in\u2026');
    try {
      const u = mode === 'signup' ? await f.registerWithEmail('', email, pw)
                                  : await f.loginWithEmail(email, pw);
      SS.store.set('ss_fb_user', {
        id: u.uid, email: u.email || '', name: u.displayName || '', photo: u.photoURL || ''
      });
      paint();
      // First merge right after sign-in so cloud and device agree.
      saySync('Syncing\u2026');
      try {
        const r = await SS.cloudSyncContacts();
        if (r && !r.skipped) saySync('Synced: ' + r.pulled + ' from cloud, ' + r.pushed + ' backed up.');
        document.dispatchEvent(new CustomEvent('ss:cloud-synced'));
      } catch (e) { saySync('Sync failed: ' + (e && e.message ? e.message : 'unknown error')); }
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
    const f = FB();
    if (f && f.logout) { try { await f.logout(); } catch (e) { /* already out */ } }
    SS.store.set('ss_fb_user', null);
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

  // Login check: repaint whenever the auth state changes. The Firebase
  // module loads just after this script, so retry briefly until it is up.
  paint();
  let tries = 0;
  (function whenCloudReady() {
    const f = FB();
    if (f && f.watchUser) {
      try { f.watchUser(() => paint()); } catch (e) { /* keep the timed paint */ }
      paint();
    } else if (++tries < 20) {
      setTimeout(whenCloudReady, 300);
    }
  })();
})();
