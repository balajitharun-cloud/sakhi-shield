/* ============================================================
   Sakhi Shield - cloud sync helpers (cloud.js)

   The account-facing cloud API on window.SS, backed by Firebase
   (window.SSFirebase, loaded as a module by the pages that need
   accounts). Kept as a classic script so it works everywhere and
   can be exercised without the Firebase SDK - when the module is
   missing (offline, blocked) every helper degrades gracefully and
   the site keeps working exactly as the offline-first design
   intends.
   ============================================================ */
(function () {
  'use strict';
  const SS = window.SS;
  if (!SS) return;

  // The Firebase bridge, or null while the module has not loaded yet.
  function FB() { return window.SSFirebase; }

  // The module loads right after this script; give it a moment so a
  // call made at page-setup time still lands once the bridge is up.
  async function whenBridge(timeoutMs) {
    const start = Date.now();
    while (!FB()) {
      if (Date.now() - start > (timeoutMs || 3000)) return null;
      await new Promise((r) => setTimeout(r, 150));
    }
    return FB();
  }

  SS.cloudReady = function () { return !!FB(); };

  /* ---------- cloud sync ----------
     Merge model: local lists are the source of truth while offline;
     signing in merges the two sides:
       - cloud rows missing locally are pulled down,
       - local rows missing in the cloud are pushed up.       */
  const contactKey = (c) =>
    String(c.name || '').trim().toLowerCase() + '|' + String(c.phone || '').trim();

  SS.cloudSyncContacts = async function () {
    const f = await whenBridge();
    if (!f || !f.user()) return { skipped: true };
    const local = SS.getContacts();
    const cloud = await f.loadContacts();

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
    for (const c of missing) {
      try { await f.saveContact({ name: c.name, phone: c.phone || '' }); }
      catch (e) { break; }
    }
    SS.setContacts(local);
    return { pulled: pulled, pushed: missing.length };
  };

  // Save a complaint sheet to the user's cloud account (and locally).
  SS.cloudSaveComplaint = async function (complaint) {
    const f = await whenBridge();
    if (!f || !f.user()) return { skipped: true };
    await f.saveComplaint(complaint);
    const list = SS.store.get('ss_complaints', []);
    list.push(Object.assign({ created_at: new Date().toISOString() }, complaint));
    SS.store.set('ss_complaints', list);
    return { saved: true };
  };

  SS.getSavedComplaints = function () { return SS.store.get('ss_complaints', []); };

  // Record an SOS alert in the cloud so it survives the device.
  SS.cloudAlert = async function (alert) {
    const f = await whenBridge();
    if (!f || !f.user()) return null;
    return f.cloudAlert(alert || {});
  };

  // Fire-and-forget sync used after local mutations; resolves quietly.
  SS.cloudSyncQuietly = function () {
    if (!SS.fbUser || !SS.fbUser()) return Promise.resolve(null);
    return SS.cloudSyncContacts().catch(() => null);
  };
})();
