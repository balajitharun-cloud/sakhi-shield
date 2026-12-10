'use strict';

const db = require('../../_lib/db');
const a = require('../../_lib/auth');

module.exports = async (req, res) => {
  if (a.handleOptions(req, res)) return;
  if (req.method !== 'DELETE') return a.json(res, 405, { error: 'Method not allowed.' });
  const user = a.userFromRequest(req);
  if (!user) return a.json(res, 401, { error: 'Not authenticated. Provide a valid Bearer token.' });
  try {
    if (!db.isConfigured()) {
      return a.json(res, 503, { error: 'No database is connected to this project yet.' });
    }
    await db.ensureSchema();
    const id = Number(req.query.id);
    if (!Number.isInteger(id) || id <= 0) return a.json(res, 400, { error: 'A numeric contact id is required.' });
    const del = await db.pool.query('DELETE FROM contacts WHERE id = $1 AND user_id = $2', [id, user.id]);
    if (del.rowCount === 0) return a.json(res, 404, { error: 'Contact not found.' });
    return a.json(res, 200, { ok: true });
  } catch (e) {
    if (e && e.statusCode) return a.json(res, e.statusCode, { error: e.message });
    return a.json(res, 500, { error: 'Server error while deleting the contact.' });
  }
};
