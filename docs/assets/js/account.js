/* ============================================================
   Sakhi Shield - account page (account.html)
   Creates an account / signs in against the serverless API,
   and syncs trusted contacts to the database.
   ============================================================ */
(function () {
  'use strict';
  const SS = window.SS, $ = SS.$;
  const authCard = $('#authCard');
  const profileCard = $('#profileCard');
  const regForm = $('#regForm');
  const loginForm = $('#loginForm');
  const regMsg = $('#regMsg');
  const loginMsg = $('#loginMsg');
  const syncMsg = $('#syncMsg');

  const contactKey = (c) => ((c.name || '') + '|' + (c.phone || '') + '|' + (c.email || '')).toLowerCase().trim();

  function showProfile() {
    const u = SS.getUser();
    if (!u) {
      if (authCard) authCard.hidden = false;
      if (profileCard) profileCard.hidden = true;
      return;
    }
    if (authCard) authCard.hidden = true;
    if (profileCard) profileCard.hidden = false;
    const n = $('#pName'), e = $('#pEmail');
    if (n) n.textContent = u.name || '';
    if (e) e.textContent = u.email || '';
    refreshServerStatus();
  }

  async function refreshServerStatus() {
    const el = $('#serverStatus');
    if (!el) return;
    try {
      const h = await SS.apiAuto('/api/health', { timeout: 8000 });
      el.textContent = h && h.db
        ? 'Connected - accounts and contacts are saved in the database.'
        : 'The server is up, but no database is connected yet. Create a Vercel Postgres database for this project.';
    } catch (err) {
      el.textContent = 'No server reachable - contacts stay on this device. (' + (err && err.message ? err.message : 'offline') + ')';
    }
  }

  function setSession(token, user) {
    SS.setSession(token, user);
    showProfile();
  }

  async function syncNow() {
    if (!SS.getUser()) return 0;
    if (syncMsg) syncMsg.textContent = 'Syncing…';
    const r = await SS.apiAuto('/api/contacts', { timeout: 15000 });
    const server = (r && r.contacts ? r.contacts : []).map((c) => ({
      name: c.name || '',
      phone: c.phone || '',
      email: c.email || '',
      _id: c.id
    }));
    const local = SS.getContacts();
    const merged = local.slice();
    const have = new Set(merged.map(contactKey));
    server.forEach((c) => {
      if (c.name && !have.has(contactKey(c))) { merged.push(c); have.add(contactKey(c)); }
    });
    let pushed = 0;
    for (const c of merged) {
      if (c._id) continue;
      try {
        const resp = await SS.apiAuto('/api/contacts', {
          method: 'POST',
          body: { name: c.name, phone: c.phone || '', email: c.email || '' },
          timeout: 15000
        });
        if (resp && resp.contact) { c._id = resp.contact.id; pushed++; }
      } catch (e) { /* keep the local copy even if the upload fails */ }
    }
    SS.setContacts(merged);
    return pushed;
  }

  if (regForm) regForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (regMsg) regMsg.textContent = 'Creating your account…';
    try {
      const r = await SS.apiAuto('/api/auth/register', {
        method: 'POST',
        body: {
          name: $('#rName').value.trim(),
          email: $('#rEmail').value.trim(),
          password: $('#rPass').value
        },
        timeout: 20000
      });
      regForm.reset();
      if (regMsg) regMsg.textContent = '';
      setSession(r.token, r.user);
      SS.toast('Welcome, ' + ((r.user && r.user.name) || 'friend'), 'ok');
      try {
        const n = await syncNow();
        if (syncMsg) syncMsg.textContent = n ? ('Uploaded ' + n + ' contact(s) from this device.') : 'Contacts are in sync.';
      } catch (err) { /* contacts stay local */ }
    } catch (err) {
      if (regMsg) regMsg.textContent = (err && err.message) || 'Could not create the account.';
    }
  });

  if (loginForm) loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (loginMsg) loginMsg.textContent = 'Signing in…';
    try {
      const r = await SS.apiAuto('/api/auth/login', {
        method: 'POST',
        body: { email: $('#lEmail').value.trim(), password: $('#lPass').value },
        timeout: 20000
      });
      loginForm.reset();
      if (loginMsg) loginMsg.textContent = '';
      setSession(r.token, r.user);
      SS.toast('Signed in', 'ok');
      try {
        const n = await syncNow();
        if (syncMsg) syncMsg.textContent = n ? ('Uploaded ' + n + ' contact(s) from this device.') : 'Contacts are in sync.';
      } catch (err) { /* contacts stay local */ }
    } catch (err) {
      if (loginMsg) loginMsg.textContent = (err && err.message) || 'Could not sign in.';
    }
  });

  const syncBtn = $('#syncBtn');
  if (syncBtn) syncBtn.addEventListener('click', async () => {
    syncBtn.disabled = true;
    try {
      const n = await syncNow();
      if (syncMsg) syncMsg.textContent = 'Contacts are in sync.' + (n ? (' (' + n + ' uploaded)') : '');
      SS.toast('Contacts synced', 'ok');
    } catch (err) {
      if (syncMsg) syncMsg.textContent = (err && err.message) || 'Sync failed.';
    } finally {
      syncBtn.disabled = false;
    }
  });

  const logoutBtn = $('#logoutBtn');
  if (logoutBtn) logoutBtn.addEventListener('click', () => {
    setSession(null, null);
    if (syncMsg) syncMsg.textContent = '';
    SS.toast('Logged out');
  });

  showProfile();

  // A saved token may have expired: confirm it once, and sign out cleanly on 401.
  if (SS.getUser() && SS.getToken()) {
    SS.apiAuto('/api/auth/me', { timeout: 10000 }).then((r) => {
      if (r && r.user) SS.setSession(SS.getToken(), r.user);
    }).catch((e) => {
      if (e && e.status === 401) {
        setSession(null, null);
        SS.toast('Session expired - please sign in again', 'err');
      }
    });
  }
})();
