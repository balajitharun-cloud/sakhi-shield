/* ============================================================
   Sakhi Shield - Supabase account & cloud sync (supabase.js)

   The Supabase library itself comes from a CDN script tag placed
   before this file on the pages that need it. Everything here is
   optional: when the library is missing (offline, blocked) or the
   user is not signed in, every helper degrades to a no-op and the
   site keeps working exactly as the offline-first design intends.

   SECURITY: the publishable key below is public by design - the
   database is protected by Row Level Security (each user can only
   read and write their own rows). Never put the service_role key
   in this file.
   ============================================================ */
(function () {
  'use strict';
  const SS = window.SS;
  if (!SS) return;

  const SB_URL = 'https://gdxrqpetajlyfbiwrgqp.supabase.co';
  const SB_KEY = 'sb_publishable_GISLq0pgiMhUGwFRX6VoYQ_FC1mpRjM';

  let client = null;

  // True only when the CDN library actually loaded.
  SS.cloudReady = function () {
    return !!(window.supabase && window.supabase.createClient);
  };

  function getClient() {
    if (!client && SS.cloudReady()) {
      try { client = window.supabase.createClient(SB_URL, SB_KEY); }
      catch (e) { client = null; }
    }
    return client;
  }

  // Current signed-in user (or null), bridged into the SS store so
  // every page can read it without touching the Supabase library.
  SS.sbUser = function () { return SS.store.get('ss_user', null); };

  function setUser(u) {
    SS.store.set('ss_user', u ? { id: u.id, email: u.email } : null);
    SS.store.set('ss_token', null); // the Node server token is unused on the cloud path
  }

  /* ---------- auth ---------- */

  SS.sbSignUp = async function (email, pw) {
    const sb = getClient();
    if (!sb) throw new Error('Could not reach the sign-up service. Check your connection.');
    const { data, error } = await sb.auth.signUp({ email: email, password: pw });
    if (error) throw error;
    if (data && data.user) setUser(data.user);
    return data && data.user;
  };

  SS.sbSignIn = async function (email, pw) {
    const sb = getClient();
    if (!sb) throw new Error('Could not reach the sign-in service. Check your connection.');
    const { data, error } = await sb.auth.signInWithPassword({ email: email, password: pw });
    if (error) throw error;
    if (data && data.user) setUser(data.user);
    return data && data.user;
  };

  // The session, if one is stored in the browser (email sign-in or a
  // finished OAuth round trip), for pages that need it right away.
  SS.sbSession = async function () {
    const sb = getClient();
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data && data.session && data.session.user ? data.session.user : null;
  };

  // Start the Google OAuth round trip. Returns the authorize URL; the
  // caller navigates to it. Supabase bounces back to redirectTo with the
  // session in the URL, where supabase-js picks it up automatically.
  SS.sbGoogleSignIn = async function (redirectTo) {
    const sb = getClient();
    if (!sb) throw new Error('Could not reach the sign-in service. Check your connection.');
    const options = redirectTo ? { redirectTo: redirectTo } : {};
    const { data, error } = await sb.auth.signInWithOAuth(
      Object.assign({ provider: 'google' }, options && { options: options }));
    if (error) throw error;
    return data && data.url;
  };

  SS.sbSignOut = async function () {
    const sb = getClient();
    if (sb) { try { await sb.auth.signOut(); } catch (e) { /* already out */ } }
    setUser(null);
  };

  // Restore an existing browser session (Supabase stores it in localStorage).
  async function restoreSession() {
    const sb = getClient();
    if (!sb) return;
    try {
      const { data } = await sb.auth.getSession();
      const u = data && data.session && data.session.user;
      if (u) setUser(u);
    } catch (e) { /* offline - stay signed out */ }
  }

  /* ---------- cloud sync ----------
     Merge model: local lists are the source of truth while offline;
     signing in merges the two sides:
       - cloud rows missing locally are pulled down,
       - local rows missing in the cloud are pushed up.       */

  const contactKey = (c) =>
    String(c.name || '').trim().toLowerCase() + '|' + String(c.phone || '').trim();

  SS.cloudSyncContacts = async function () {
    const sb = getClient();
    const u = SS.sbUser();
    if (!sb || !u) return { skipped: true };
    const local = SS.getContacts();
    const { data: rows, error } = await sb.from('contacts')
      .select('name,phone,email').eq('user_id', u.id);
    if (error) throw error;
    const cloud = rows || [];

    // pull: cloud-only contacts join the local list
    const have = new Set(local.map(contactKey));
    let pulled = 0;
    cloud.forEach((r) => {
      if (!have.has(contactKey(r))) {
        local.push({ name: r.name || 'Unnamed', phone: r.phone || '' });
        have.add(contactKey(r));
        pulled++;
      }
    });

    // push: local-only contacts join the cloud
    const cloudKeys = new Set(cloud.map(contactKey));
    const missing = local.filter((c) => !cloudKeys.has(contactKey(c)));
    if (missing.length) {
      const ins = missing.map((c) => ({
        user_id: u.id, name: c.name, phone: c.phone || null, email: null
      }));
      const { error: e2 } = await sb.from('contacts').insert(ins);
      if (e2) throw e2;
    }
    SS.setContacts(local);
    return { pulled: pulled, pushed: missing.length };
  };

  // Save a complaint sheet to the user's cloud account (and locally).
  SS.cloudSaveComplaint = async function (complaint) {
    const sb = getClient();
    const u = SS.sbUser();
    if (!sb || !u) return { skipped: true };
    const row = Object.assign({ user_id: u.id }, complaint);
    const { error } = await sb.from('complaints').insert(row);
    if (error) throw error;
    const list = SS.store.get('ss_complaints', []);
    list.push(Object.assign({ created_at: new Date().toISOString() }, complaint));
    SS.store.set('ss_complaints', list);
    return { saved: true };
  };

  SS.getSavedComplaints = function () { return SS.store.get('ss_complaints', []); };

  // Record an SOS alert in the cloud so it survives the device.
  SS.cloudAlert = async function (alert) {
    const sb = getClient();
    const u = SS.sbUser();
    if (!sb || !u) return null;
    const { data, error } = await sb.from('alerts')
      .insert(Object.assign({ user_id: u.id }, alert)).select('id').single();
    if (error) return null;
    return data && data.id;
  };

  // Fire-and-forget sync used after local mutations; resolves quietly.
  SS.cloudSyncQuietly = function () {
    if (!SS.sbUser()) return Promise.resolve(null);
    return SS.cloudSyncContacts().catch(() => null);
  };

  restoreSession();
})();
